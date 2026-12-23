// Os bots do pôquer. Cada um estima a chance de ganhar a mão simulando as cartas que não vê e
// decide pelo pote: paga quando a chance cobre o preço, aposta quando está na frente, desiste
// quando não compensa. Por cima disso vem o jeito de cada um:
//
//  - Fácil: joga mãos demais, paga quase tudo para ver a próxima carta e quase não blefa.
//  - Médio: escolhe bem as mãos de entrada, aposta quando está forte e blefa de vez em quando
//    (continua apostando no flop depois de aumentar, aposta com projeto de flush ou sequência).
//    Desconfia de quem aposta, mas não guarda o jeito de cada um.
//  - Difícil: lê a mesa. Quem aumentou antes do flop tem mão melhor; quem aposta duas vezes,
//    mais ainda. Ele lembra, durante a partida, quem joga muitas mãos, quem desiste fácil e
//    quem já foi pego blefando, e ajusta: blefa mais contra quem desiste, paga mais quem blefa.
//    Às vezes passa com mão muito forte para o outro apostar (jogar lento).
//
// Ganância e malícia: cada bot tem o seu temperamento (mais solto ou mais cauteloso, mais
// agressivo ou mais calmo, apostas maiores ou menores). O blefe é raro e na hora certa: com
// poucos na mão, quando ninguém mostrou força e, de preferência, contra quem costuma desistir.
// Depois de ganhar sem mostrar, às vezes mostram as cartas, para provar ou para zombar.
'use strict';
const PoquerBots = (() => {
  const PK = typeof Poquer !== 'undefined' ? Poquer : require('./motor.js');
  const { forca, naipeDe, pontuar, categoria } = PK;

  // ---------- As 169 mãos iniciais ----------
  // Chance de ganhar (em milésimos) de cada mão inicial até o river, contra 1 e contra 3 mãos
  // quaisquer (simulação de 40.000 e 20.000 mesas por mão). Grade 13 × 13: linha e coluna do
  // Ás ao 2; acima da diagonal, as de mesmo naipe; abaixo, as de naipes diferentes.
  const EQ1 = [853,669,662,653,647,630,621,608,596,604,586,580,574,654,822,634,625,621,599,582,574,566,562,545,543,532,643,612,800,599,593,578,561,541,537,527,519,512,496,633,607,580,772,577,554,541,523,504,501,492,480,474,629,594,575,550,746,540,521,508,488,467,465,457,447,606,579,554,533,513,718,512,491,470,455,435,434,428,595,559,539,515,494,481,694,479,467,443,428,411,399,588,547,516,498,476,466,449,664,453,437,418,400,385,576,541,514,479,462,447,433,427,636,432,409,392,376,575,539,500,474,442,428,413,407,402,607,417,396,379,566,526,489,466,439,409,396,386,383,382,571,386,368,556,515,483,454,427,399,372,369,359,364,353,537,357,547,499,470,446,419,395,367,342,340,341,333,321,503];
  const EQ3 = [634,414,397,388,369,344,337,326,313,319,313,301,290,387,583,382,372,356,330,306,303,291,282,279,265,260,368,349,537,362,341,319,295,275,273,267,255,246,246,353,332,333,490,342,314,288,269,253,248,238,233,236,340,329,311,304,450,311,291,270,245,233,225,225,217,308,294,280,275,272,408,283,268,247,235,216,210,200,305,269,260,259,251,249,378,270,242,233,216,202,193,289,260,238,232,226,228,237,339,248,231,221,205,182,276,256,234,212,213,218,218,210,316,235,223,202,187,274,245,223,207,191,188,194,195,203,285,232,211,194,273,231,217,197,194,172,173,174,183,190,262,203,187,263,226,207,192,184,162,160,162,164,170,167,242,178,258,221,199,189,171,163,152,141,149,152,148,139,222];
  function classe(c1, c2) {
    const a = forca(c1), b = forca(c2), hi = Math.max(a, b), lo = Math.min(a, b);
    const ri = 14 - hi, rj = 14 - lo;
    if (hi === lo) return ri * 13 + ri;
    return naipeDe(c1) === naipeDe(c2) ? ri * 13 + rj : rj * 13 + ri;
  }
  // força de entrada: metade contra uma mão, metade contra três (as de mesmo naipe e as
  // sequenciais crescem com mais gente na mão)
  const FORCA_PRE = EQ1.map((e, i) => 0.5 * (e - 321) / (853 - 321) + 0.5 * (EQ3[i] - 139) / (634 - 139));
  // percentil: que fração das 1.326 combinações é mais forte (0 = par de Ases, 1 = 7-2)
  const PCT = new Float64Array(169);
  {
    const combos = i => (Math.floor(i / 13) === i % 13 ? 6 : i % 13 > Math.floor(i / 13) ? 4 : 12);
    const ordem = FORCA_PRE.map((f, i) => i).sort((a, b) => FORCA_PRE[b] - FORCA_PRE[a]);
    let acum = 0;
    for (const i of ordem) { PCT[i] = (acum + combos(i) / 2) / 1326; acum += combos(i); }
  }
  const pctDe = (c1, c2) => PCT[classe(c1, c2)];

  // Preço do pote: quanto falta pagar sobre o pote que dá para ganhar. Quem tem menos fichas que
  // a aposta só disputa a parte que cobre (o resto volta para quem apostou).
  function precoDoPote(v, paga) {
    if (!paga) return 0;
    const meu = v.investido[v.eu] + paga;
    const pote = v.investido.reduce((s, x, k) => s + (k === v.eu ? meu : Math.min(x, meu)), 0);
    return paga / pote;
  }

  // ---------- Força da mão depois do flop (0 a 1), para ler o que o outro pode ter ----------
  const TMP = [0, 0, 0, 0, 0, 0, 0];
  function analisar(h1, h2, mesa) {
    const n = mesa.length;
    TMP[0] = h1; TMP[1] = h2;
    for (let i = 0; i < n; i++) TMP[2 + i] = mesa[i];
    const sc = pontuar(TMP, n + 2), cat = sc >> 20;
    const sm = pontuar(mesa, n), catM = sm >> 20;
    const r1 = forca(h1), r2 = forca(h2);
    let maxM = 0;
    for (const c of mesa) maxM = Math.max(maxM, forca(c));
    let s;
    if (cat >= 4) {
      s = catM >= cat && (sc >> 16) === (sm >> 16) ? 0.4 : 0.9 + 0.012 * (cat - 4);
      if (cat === 5 && catM < 5) { // flush: o Ás ou o Rei do naipe valem mais
        const alto = Math.max(r1, r2);
        s = 0.86 + (alto >= 13 ? 0.06 : 0);
      }
    } else if (cat === 3) s = catM === 3 ? 0.42 : r1 === r2 ? 0.88 : 0.79;
    else if (cat === 2) {
      if (catM === 2) s = 0.3;
      else if (catM === 1) s = r1 === r2 && r1 > maxM ? 0.6 : (r1 === maxM || r2 === maxM) ? 0.52 : 0.4;
      else s = 0.74;
    } else if (cat === 1) {
      if (catM === 1) s = 0.14 + (Math.max(r1, r2) >= 13 ? 0.04 : 0);
      else {
        const pr = (sc >> 16) & 15;
        if (r1 === r2) s = pr > maxM ? 0.6 + 0.012 * (pr - 9) : 0.3;
        else if (pr === maxM) s = 0.5 + 0.07 * ((pr === r1 ? r2 : r1) / 14);
        else s = 0.32 + 0.06 * (pr / Math.max(maxM, 2));
      }
    } else s = 0.06 + (Math.max(r1, r2) >= 13 ? 0.04 : 0);
    // projetos (com carta para vir): flush e sequência
    let fd = false, seq = 0;
    if (n < 5 && cat < 4) {
      const nn = [0, 0, 0, 0];
      for (let i = 0; i < n + 2; i++) nn[TMP[i] & 3]++;
      for (let q = 0; q < 4; q++) if (nn[q] === 4 && (naipeDe(h1) === q || naipeDe(h2) === q)) fd = true;
      let m = 0, mm = 0;
      for (let i = 0; i < n + 2; i++) m |= 1 << forca(TMP[i]);
      for (let i = 0; i < n; i++) mm |= 1 << forca(mesa[i]);
      for (let r = 2; r <= 14; r++) {
        if (m & (1 << r)) continue;
        if (temSeq(m | (1 << r)) && !temSeq(mm | (1 << r))) seq++;
      }
      if (fd) s += 0.2;
      if (seq >= 2) s += 0.15; else if (seq === 1) s += 0.06;
      s = Math.min(s, 0.95);
    }
    return { s, cat, fd, seq, projeto: fd || seq >= 2 };
  }
  function temSeq(m) {
    if (m & (1 << 14)) m |= 2;
    for (let h = 14; h >= 5; h--) if (((m >> (h - 4)) & 31) === 31) return true;
    return false;
  }

  // ---------- Perfis ----------
  const PERFIS = {
    facil: { nome: 'Fácil', amostras: 160, ruido: 0.07, ranges: 0, leitura: 0, abre: 0.4, limpa: 0.65, margem: -0.07, valor: 0.42, aumenta: 0.3, blefe: 0.03, cbet: 0.22, semi: 0.12, lento: 0.05, medo: 0, erro: 0.07, tresBet: 0.025, pushFold: false, curioso: 0.5 },
    medio: { nome: 'Médio', amostras: 380, ruido: 0.025, ranges: 0.5, leitura: 0, abre: 0.23, limpa: 0.12, margem: 0.02, valor: 0.3, aumenta: 0.55, blefe: 0.07, cbet: 0.5, semi: 0.35, lento: 0.1, medo: 0.03, erro: 0.015, tresBet: 0.045, pushFold: true, curioso: 0 },
    dificil: { nome: 'Difícil', amostras: 650, ruido: 0, ranges: 1, leitura: 1, abre: 0.22, limpa: 0.03, margem: -0.01, valor: 0.28, aumenta: 0.7, blefe: 0.11, cbet: 0.62, semi: 0.5, lento: 0.13, medo: 0.01, erro: 0, tresBet: 0.06, pushFold: true, curioso: 0 },
  };

  // Temperamento: solto (joga mais mãos), agressivo (aposta e blefa mais), ganância (apostas maiores).
  function sortearTemperamento(rand = Math.random) {
    const f = (a, b) => +(a + (b - a) * rand()).toFixed(2);
    return { solto: f(0.8, 1.25), agressivo: f(0.75, 1.3), ganancia: f(0.85, 1.2) };
  }
  function estilo(t) {
    if (!t) return '';
    const a = t.solto >= 1.1 ? 'solto' : t.solto <= 0.9 ? 'cauteloso' : '';
    const b = t.agressivo >= 1.12 ? 'agressivo' : t.agressivo <= 0.88 ? 'calmo' : '';
    return [a, b].filter(Boolean).join(' e ') || 'equilibrado';
  }

  // ---------- Leitura: o que cada um já mostrou na partida ----------
  function memoriaNova(n) { return Array.from({ length: n }, () => ({ maos: 0, vpip: 0, pfr: 0, enfrentou: 0, desistiu: 0, agrShow: 0, fracos: 0, apostas: 0, pagas: 0 })); }
  const bayes = (x, n, base, peso) => (x + base * peso) / (n + peso);

  function criar(nivel = 'medio', rand = Math.random, temperamento = null) {
    const perfil = PERFIS[nivel] || PERFIS.medio;
    const tp = temperamento || { solto: 1, agressivo: 1, ganancia: 1 };
    let memo = null;
    let blefouNestaMao = false, ultimoMotivo = null, apostouForte = false, blefeAtivo = false;

    const garantir = n => { if (!memo || memo.length !== n) memo = memoriaNova(n); };
    // taxas de cada adversário, misturando o que se espera de qualquer um com o que ele já fez
    function taxas(j) {
      const m = memo && memo[j], L = perfil.leitura;
      const base = { vpip: 0.38, pfr: 0.17, desiste: 0.45, blefe: 0.18, agr: 0.45 };
      if (!m || !L) return base;
      const mix = (k, v) => base[k] * (1 - L) + v * L;
      return {
        vpip: mix('vpip', bayes(m.vpip, m.maos, base.vpip, 8)),
        pfr: mix('pfr', bayes(m.pfr, m.maos, base.pfr, 8)),
        desiste: mix('desiste', bayes(m.desistiu, m.enfrentou, base.desiste, 6)),
        blefe: mix('blefe', bayes(m.fracos, m.agrShow, base.blefe, 4)),
        agr: mix('agr', bayes(m.apostas, m.apostas + m.pagas, base.agr, 6)),
      };
    }

    // O que o adversário j fez nesta mão: aumentos antes do flop (e em que altura), pagas, e as
    // apostas e pagas depois do flop.
    function acoesDe(v, j) {
      let nivelAum = 0, pagouPre = false, aumentos = 0, agr = 0, pagou = 0, passou = 0, ultimoAgressor = null, cbet = false;
      for (const e of v.eventos) {
        if (e.rua === 'preflop' && e.tipo === 'aumenta') { aumentos++; ultimoAgressor = e.j; }
        if (e.j !== j) continue;
        if (e.rua === 'preflop') {
          if (e.tipo === 'aumenta') nivelAum = aumentos;
          else if (e.tipo === 'paga') pagouPre = true;
        } else if (e.tipo === 'aposta' || e.tipo === 'aumenta') {
          agr++;
          // a aposta de continuação: quem aumentou antes do flop aposta no flop com quase tudo
          if (e.rua === 'flop' && e.tipo === 'aposta' && ultimoAgressor === j) cbet = true;
        } else if (e.tipo === 'paga') pagou++;
        else if (e.tipo === 'mesa') passou++;
      }
      return { nivelAum, pagouPre, agr, pagou, passou, cbet };
    }

    // Peso de cada mão possível do adversário j (1 = combina com o que ele fez, 0 = não combina).
    function pesoDe(v, j) {
      const R = perfil.ranges;
      if (!R) return null;
      const a = acoesDe(v, j), tx = taxas(j), bb = v.blinds[1];
      const curto = (v.fichas[j] + v.investido[j]) / bb <= 15;
      let topo = 1, corte = 1;
      if (a.nivelAum >= 3) topo = 0.035;
      else if (a.nivelAum === 2) topo = curto ? 0.25 : 0.075;
      else if (a.nivelAum === 1) topo = curto ? 0.35 : Math.max(0.08, tx.pfr * 1.05);
      else if (a.pagouPre) {
        const houveAumento = v.eventos.some(e => e.rua === 'preflop' && e.tipo === 'aumenta');
        topo = houveAumento ? Math.max(0.14, tx.vpip * 0.6) : Math.max(0.25, tx.vpip);
        corte = R >= 1 ? 0.45 : 1; // quem só paga raramente tem par de Ases ou de Reis (teria aumentado)
      }
      topo = topo + (1 - topo) * (1 - R) * 0.6;
      const piso = 0.015 + tx.blefe * 0.08;
      const pos = v.mesa.length >= 3;
      const cache = new Map();
      return (c1, c2) => {
        const k = c1 < c2 ? c1 * 52 + c2 : c2 * 52 + c1;
        let w = cache.get(k);
        if (w !== undefined) return w;
        const p = pctDe(c1, c2);
        w = p <= topo ? 1 : Math.max(piso, 1 - (p - topo) / 0.14);
        if (p < 0.012 && corte < 1) w *= corte;
        if (pos && (a.agr || a.pagou || a.passou >= 2)) {
          // o médio lê só metade: desconfia, mas nem tanto
          const s = analisar(c1, c2, v.mesa).s;
          let wp = 1;
          if (a.agr) {
            // quem quase nunca aposta e de repente aposta, tem mão
            const need = 0.36 + 0.12 * (a.agr - 1) + Math.max(0, 0.45 - tx.agr) * 0.4 * perfil.leitura;
            // a aposta de continuação diz pouco (só o difícil sabe disso)
            const piso = a.cbet && a.agr === 1 ? tx.blefe + (0.55 - tx.blefe) * perfil.leitura : tx.blefe;
            wp = piso + (1 - piso) * Math.min(1, Math.max(0, 1 + (s - need) / 0.2));
          } else if (a.pagou) {
            const need = 0.22 + 0.07 * (a.pagou - 1);
            wp = 0.2 + 0.8 * Math.min(1, Math.max(0, 1 + (s - need) / 0.16));
          } else if (s > 0.8) wp = 0.55; // passou e passou: mão muito forte é menos provável
          w *= 1 - R * (1 - wp);
        }
        cache.set(k, w);
        return w;
      };
    }

    // Chance de ganhar a mão (de 0 a 1) contra quem ainda está nela.
    function chance(v, amostras = perfil.amostras) {
      const eu = v.eu, mine = v.cartas, mesa = v.mesa;
      const ops = [];
      v.estado.forEach((e, k) => { if (k !== eu && (e === 'ativo' || e === 'allin')) ops.push(k); });
      if (!ops.length) return 1;
      const conhecido = new Uint8Array(52);
      for (const c of mine) conhecido[c] = 1;
      for (const c of mesa) conhecido[c] = 1;
      const fixas = ops.map(k => v.abertas[k]);
      fixas.forEach(f => f && f.forEach(c => { conhecido[c] = 1; }));
      const livres = [];
      for (let c = 0; c < 52; c++) if (!conhecido[c]) livres.push(c);
      const L = livres.length;
      const pesos = ops.map((k, q) => (fixas[q] ? null : pesoDe(v, k)));
      const usado = new Uint8Array(52);
      const h = new Array(7), o = new Array(7);
      h[0] = mine[0]; h[1] = mine[1];
      const faltam = 5 - mesa.length;
      const tira = () => { for (let t = 0; t < 60; t++) { const c = livres[Math.floor(rand() * L)]; if (!usado[c]) { usado[c] = 1; return c; } } for (const c of livres) if (!usado[c]) { usado[c] = 1; return c; } return -1; };
      let pts = 0;
      const mOps = ops.map(() => [0, 0]);
      for (let s = 0; s < amostras; s++) {
        usado.fill(0);
        for (let q = 0; q < ops.length; q++) {
          if (fixas[q]) { mOps[q][0] = fixas[q][0]; mOps[q][1] = fixas[q][1]; continue; }
          const w = pesos[q];
          let a = -1, b = -1;
          for (let t = 0; t < 14; t++) {
            a = tira(); b = tira();
            if (!w || t === 13 || rand() < w(a, b)) break;
            usado[a] = 0; usado[b] = 0;
          }
          mOps[q][0] = a; mOps[q][1] = b;
        }
        const mesaS = mesa.slice();
        for (let k = 0; k < faltam; k++) mesaS.push(tira());
        for (let i = 0; i < 5; i++) { h[2 + i] = mesaS[i]; o[2 + i] = mesaS[i]; }
        const meu = pontuar(h, 7);
        let melhor = 0, empates = 0;
        for (let q = 0; q < ops.length; q++) {
          o[0] = mOps[q][0]; o[1] = mOps[q][1];
          const sc = pontuar(o, 7);
          if (sc > melhor) { melhor = sc; empates = 1; } else if (sc === melhor) empates++;
        }
        pts += meu > melhor ? 1 : meu === melhor ? 1 / (empates + 1) : 0;
      }
      return pts / amostras;
    }

    // ---------- Contexto da decisão ----------
    function contexto(v) {
      const eu = v.eu, n = v.n, o = v.opcoes, bb = v.blinds[1];
      const ops = [], podem = [];
      v.estado.forEach((e, k) => { if (k !== eu && (e === 'ativo' || e === 'allin')) { ops.push(k); if (e === 'ativo') podem.push(k); } });
      const pilha = v.fichas[eu] + v.apostas[eu];
      const maiorOutro = Math.max(0, ...ops.map(k => v.fichas[k] + v.apostas[k]));
      const efetiva = Math.min(pilha, maiorOutro);
      const pote = v.pote;
      const potOdds = precoDoPote(v, o.paga);
      const ordPre = k => (k - v.bb - 1 + n) % n;
      const ordPos = k => (k - v.dealer - 1 + n) % n;
      const depois = v.rua === 'preflop'
        ? ops.filter(k => v.estado[k] === 'ativo' && ordPre(k) > ordPre(eu)).length
        : podem.filter(k => ordPos(k) > ordPos(eu)).length;
      const pre = v.eventos.filter(e => e.rua === 'preflop');
      const aumentosPre = pre.filter(e => e.tipo === 'aumenta').length;
      const limpers = aumentosPre ? 0 : pre.filter(e => e.tipo === 'paga').length;
      const agressorPre = [...pre].reverse().find(e => e.tipo === 'aumenta');
      const daRua = v.eventos.filter(e => e.rua === v.rua);
      const apostaramNaRua = daRua.some(e => e.tipo === 'aposta' || e.tipo === 'aumenta');
      const unidade = bb >= 400 ? 100 : bb >= 100 ? 25 : bb >= 40 ? 10 : 5;
      return { eu, n, o, bb, ops, podem, pilha, efetiva, pote, potOdds, depois, aumentosPre, limpers, agressorPre, apostaramNaRua, unidade, stackBB: efetiva / bb, torneio: v.estrutura === 'torneio' };
    }

    const arred = (x, cx) => Math.round(x / cx.unidade) * cx.unidade;
    // aposta (ou aumento) até `alvo`, ajustada ao mínimo e ao máximo; perto do all-in, vai tudo
    function aumentar(cx, alvo, motivo) {
      const o = cx.o;
      if (!o.podeAumentar) return o.deve > 0 ? { acao: 'paga', motivo: 'paga' } : { acao: 'mesa', motivo: 'mesa' };
      let para = Math.max(o.min, Math.min(o.max, arred(alvo, cx)));
      if (para >= o.max * 0.72) para = o.max;
      return { acao: 'aumenta', para, motivo };
    }
    const tamanhoAposta = (cx, frac) => cx.o.deve + (cx.pote + cx.o.deve) * frac;

    // ---------- A decisão ----------
    function decidirPre(v, cx, e) {
      const o = cx.o, pct = pctDe(v.cartas[0], v.cartas[1]);
      const curto = perfil.pushFold && cx.torneio && cx.stackBB <= 12;
      if (curto) {
        if (cx.aumentosPre === 0) {
          const faixa = Math.min(0.85, (0.9 / (cx.depois + 0.6)) * Math.sqrt(12 / Math.max(cx.stackBB, 3))) * tp.solto;
          if (pct <= faixa) return aumentar(cx, o.max, 'empurra');
          return o.deve === 0 ? { acao: 'mesa' } : { acao: 'desiste' };
        }
        const precisa = cx.potOdds + perfil.margem + perfil.medo;
        if (e >= precisa) return o.podeAumentar ? aumentar(cx, o.max, 'empurra') : { acao: 'paga', motivo: 'paga' };
        return o.deve === 0 ? { acao: 'mesa' } : { acao: 'desiste' };
      }
      if (cx.aumentosPre === 0) {
        const posMult = [1.6, 1.75, 1.45, 1.15, 0.95, 0.82][Math.min(cx.depois, 5)];
        const abre = perfil.abre * tp.solto * posMult * Math.pow(0.86, cx.limpers);
        if (pct <= abre && (perfil.limpa < 0.5 || pct <= abre * 0.4 || rand() < 0.25)) {
          const alvo = cx.bb * (2.4 + 0.5 * rand() + cx.limpers) * (cx.depois <= 1 ? 1.15 : 1);
          return aumentar(cx, alvo, pct > abre * 0.55 && cx.depois <= 2 ? 'roubo' : 'valor');
        }
        if (o.deve === 0) return { acao: 'mesa' };
        if (pct <= abre * (perfil.limpa >= 0.5 ? 1.5 : 1.9) && rand() < perfil.limpa) return { acao: 'paga', motivo: 'limpa' };
        if (o.deve <= cx.bb / 2 && pct <= abre * 2.2 && rand() < 0.45) return { acao: 'paga', motivo: 'completa' };
        return { acao: 'desiste' };
      }
      // alguém já aumentou
      const tres = perfil.tresBet * tp.solto * (cx.aumentosPre === 1 ? 1 : 0.45);
      if (pct <= tres && o.podeAumentar) return aumentar(cx, v.maior * 3 + (cx.pote - v.maior) * 0.5, 'valor');
      if (cx.aumentosPre === 1 && cx.ops.length <= 2 && o.podeAumentar && pct > 0.08 && pct < 0.3 && rand() < perfil.blefe * 0.45 * tp.agressivo)
        return aumentar(cx, v.maior * 3, 'blefe');
      const implicitas = cx.stackBB > 40 && (pctDe(v.cartas[0], v.cartas[1]) < 0.5) && (forca(v.cartas[0]) === forca(v.cartas[1]) || naipeDe(v.cartas[0]) === naipeDe(v.cartas[1])) ? 0.05 : 0;
      const tudo = o.paga >= v.fichas[v.eu] && cx.torneio ? perfil.medo : 0;
      const precisa = cx.potOdds + perfil.margem + tudo - implicitas;
      if (e >= precisa) return { acao: 'paga', motivo: 'paga' };
      if (perfil.curioso && o.deve <= cx.bb * 3 && rand() < perfil.curioso * 0.5) return { acao: 'paga', motivo: 'curioso' };
      return o.deve === 0 ? { acao: 'mesa' } : { acao: 'desiste' };
    }

    function decidirPos(v, cx, e) {
      const o = cx.o, eu = v.eu;
      const a = analisar(v.cartas[0], v.cartas[1], v.mesa);
      const nOps = cx.ops.length, f = 1 / (nOps + 1);
      // contra quem paga tudo, aposta com mão um pouco mais fraca (e blefa menos: fatorDesiste)
      const pagaTudo = perfil.leitura * Math.max(0, 0.45 - (cx.ops.length ? cx.ops.reduce((s, k) => s + taxas(k).desiste, 0) / cx.ops.length : 0.45));
      const limValor = f + (1 - f) * Math.max(0.16, perfil.valor - pagaTudo * 0.5);
      const limMonstro = f + (1 - f) * 0.62;
      const fuiAgressor = cx.agressorPre && cx.agressorPre.j === eu;
      const ultimo = cx.depois === 0;
      const rio = v.rua === 'river';
      // quem está na mão desiste fácil?
      const desiste = cx.ops.length ? cx.ops.reduce((s, k) => s + taxas(k).desiste, 0) / cx.ops.length : 0.45;
      const fatorDesiste = Math.max(0.4, Math.min(1.8, desiste / 0.45));
      const ganancia = tp.ganancia;
      if (o.deve === 0) {
        if (e >= limMonstro && !rio && rand() < perfil.lento) return { acao: 'mesa', motivo: 'lento' };
        if (e >= limValor) {
          const frac = (0.45 + 0.35 * (e - limValor) / Math.max(0.05, 1 - limValor)) * ganancia;
          return aumentar(cx, tamanhoAposta(cx, frac), 'valor');
        }
        if (fuiAgressor && v.rua === 'flop' && nOps <= 2 && rand() < perfil.cbet * tp.agressivo * (nOps === 1 ? 1 : 0.55) * Math.sqrt(fatorDesiste))
          return aumentar(cx, tamanhoAposta(cx, 0.33 + 0.2 * rand()), e > 0.4 ? 'valor' : 'cbet');
        if (a.projeto && !rio && nOps <= 2 && rand() < perfil.semi * tp.agressivo)
          return aumentar(cx, tamanhoAposta(cx, 0.5 + 0.2 * rand()), 'semi');
        const blefaAgora = nOps === 1 || (nOps === 2 && rand() < 0.3);
        if (blefaAgora && !blefouNestaMao && (ultimo || !cx.apostaramNaRua) && e < 0.32 &&
          rand() < perfil.blefe * tp.agressivo * fatorDesiste * (rio ? 1.35 : 1) * (ultimo ? 1.25 : 0.8)) {
          blefouNestaMao = true;
          return aumentar(cx, tamanhoAposta(cx, 0.5 + 0.28 * rand()), 'blefe');
        }
        return { acao: 'mesa' };
      }
      // alguém apostou
      const tudo = o.paga >= v.fichas[eu] && cx.torneio ? perfil.medo : 0;
      const implicitas = a.projeto && !rio && cx.stackBB > 25 ? 0.04 : 0;
      const precisa = cx.potOdds + perfil.margem + tudo - implicitas;
      if (e >= limMonstro && o.podeAumentar) {
        if (!rio && rand() < perfil.lento * 0.6) return { acao: 'paga', motivo: 'lento' };
        return aumentar(cx, v.maior + (cx.pote + o.deve) * (0.6 + 0.25 * rand()) * ganancia, 'valor');
      }
      if (e >= limValor + 0.12 && o.podeAumentar && rand() < perfil.aumenta * tp.agressivo * 0.6)
        return aumentar(cx, v.maior + (cx.pote + o.deve) * (0.55 + 0.2 * rand()) * ganancia, 'valor');
      if (e >= precisa) return { acao: 'paga', motivo: 'paga' };
      if (a.projeto && v.rua === 'flop' && nOps === 1 && o.podeAumentar && rand() < perfil.semi * 0.35 * tp.agressivo)
        return aumentar(cx, v.maior * 2.8, 'semi');
      if (nOps === 1 && !rio && !blefouNestaMao && o.podeAumentar && o.deve < cx.pote * 0.4 && rand() < perfil.blefe * 0.35 * tp.agressivo * fatorDesiste) {
        blefouNestaMao = true;
        return aumentar(cx, v.maior * 3, 'blefe');
      }
      if (perfil.curioso && a.s >= 0.3 && o.deve <= cx.pote * 0.6 && rand() < perfil.curioso) return { acao: 'paga', motivo: 'curioso' };
      return { acao: 'desiste' };
    }

    function decidir(v) {
      const o = v.opcoes;
      if (!o) return null;
      const cx = contexto(v);
      let e = chance(v);
      if (perfil.ruido) e = Math.min(1, Math.max(0, e + (rand() * 2 - 1) * perfil.ruido));
      let d = v.rua === 'preflop' ? decidirPre(v, cx, e) : decidirPos(v, cx, e);
      // o fácil às vezes se atrapalha
      if (perfil.erro && rand() < perfil.erro) {
        if (o.deve > 0 && d.acao === 'desiste') d = { acao: 'paga', motivo: 'curioso' };
        else if (o.deve > 0 && d.acao === 'paga' && e < 0.5) d = { acao: 'desiste' };
      }
      // sempre um lance que vale
      if (d.acao === 'aumenta' && !o.podeAumentar) d = { acao: o.deve > 0 ? 'paga' : 'mesa', motivo: d.motivo };
      if (d.acao === 'desiste' && o.deve === 0) d = { acao: 'mesa' };
      if (d.acao === 'paga' && o.deve === 0) d = { acao: 'mesa' };
      if (d.acao === 'mesa' && o.deve > 0) d = { acao: 'desiste' };
      if (d.acao === 'aumenta') d.para = Math.max(o.min, Math.min(o.max, d.para));
      d.chance = e;
      ultimoMotivo = d.motivo || null;
      if (d.acao === 'aumenta') { blefeAtivo = d.motivo === 'blefe' || d.motivo === 'cbet' || d.motivo === 'semi' || d.motivo === 'roubo'; apostouForte = d.motivo === 'valor'; }
      return d;
    }

    // Depois de levar o pote sem mostrar: mostra as cartas? (para zombar do blefe ou provar a mão)
    function mostra(v) {
      if (!v.cartas) return false;
      const p = perfil === PERFIS.facil ? 0.22 : perfil === PERFIS.medio ? 0.16 : 0.12;
      if (blefeAtivo) return rand() < p * 1.6 * tp.agressivo;
      if (apostouForte) return rand() < p * 0.6;
      return false;
    }
    const foiBlefe = () => blefeAtivo;

    // Aprende com o que ficou à vista na mão que acabou.
    function aprender(v) {
      garantir(v.n);
      const porRua = {};
      const agressivo = {};
      for (const e of v.eventos) {
        const r = (porRua[e.rua] = porRua[e.rua] || { maior: 0, ap: {} });
        const m = memo[e.j];
        if (!m) continue;
        const antes = r.ap[e.j] || 0;
        if (e.tipo !== 'blind' && e.tipo !== 'mostrou') {
          if (e.rua !== 'preflop' && r.maior > antes) { m.enfrentou++; if (e.tipo === 'desiste') m.desistiu++; }
          if (e.rua === 'preflop') {
            if (e.tipo === 'paga' || e.tipo === 'aumenta') m._vpip = true;
            if (e.tipo === 'aumenta') m._pfr = true;
          } else {
            if (e.tipo === 'aposta' || e.tipo === 'aumenta') { m.apostas++; agressivo[e.j] = true; }
            if (e.tipo === 'paga') m.pagas++;
          }
        }
        if (e.total !== undefined) r.ap[e.j] = e.total;
        else if (e.tipo === 'blind') r.ap[e.j] = e.valor;
        r.maior = Math.max(r.maior, r.ap[e.j] || 0);
      }
      v.estado.forEach((e, k) => {
        const m = memo[k];
        if (e === 'fora' || !m) return;
        m.maos++;
        if (m._vpip) m.vpip++;
        if (m._pfr) m.pfr++;
        delete m._vpip; delete m._pfr;
        // apostou depois do flop e a mão apareceu: era forte ou era blefe?
        const c = v.abertas[k];
        if (k !== v.eu && agressivo[k] && c && v.mesa.length >= 3) {
          m.agrShow++;
          if (analisar(c[0], c[1], v.mesa).s < 0.3) m.fracos++;
        }
      });
    }

    // Leitura que dá para mostrar na tela (para a parte de ensino).
    function leitura(j) {
      const m = memo && memo[j];
      if (!m) return null;
      return { maos: m.maos, vpip: m.maos ? m.vpip / m.maos : null, pfr: m.maos ? m.pfr / m.maos : null, desiste: m.enfrentou ? m.desistiu / m.enfrentou : null, enfrentou: m.enfrentou, blefes: m.fracos, mostrou: m.agrShow, agr: m.apostas + m.pagas ? m.apostas / (m.apostas + m.pagas) : null };
    }

    function novaMao() { blefouNestaMao = false; ultimoMotivo = null; apostouForte = false; blefeAtivo = false; }

    return { nivel, perfil, temperamento: tp, decidir, chance, mostra, foiBlefe, aprender, leitura, novaMao, motivo: () => ultimoMotivo, pesoDe, analisar: (v) => analisar(v.cartas[0], v.cartas[1], v.mesa) };
  }

  // ---------- Conselho para quem está aprendendo ----------
  // Sem sorteio: o lance "de livro" para a situação, com os números que explicam o porquê.
  function conselho(v, bot) {
    const o = v.opcoes;
    if (!o) return null;
    const e = bot.chance(v, 700);
    const n = v.n, eu = v.eu, bb = v.blinds[1];
    const ops = v.estado.map((s, k) => k).filter(k => k !== eu && (v.estado[k] === 'ativo' || v.estado[k] === 'allin'));
    const pote = v.pote, potOdds = precoDoPote(v, o.paga);
    const f = 1 / (ops.length + 1);
    const limValor = f + (1 - f) * 0.3, limMonstro = f + (1 - f) * 0.62;
    const base = { chance: e, potOdds, pote, paga: o.paga, adversarios: ops.length, justa: f };
    const tam = frac => {
      const u = bb >= 400 ? 100 : bb >= 100 ? 25 : bb >= 40 ? 10 : 5;
      let para = Math.round((o.deve + (pote + o.deve) * frac + v.apostas[eu]) / u) * u;
      return Math.max(o.min, Math.min(o.max, para));
    };
    if (v.rua === 'preflop') {
      const pct = pctDe(v.cartas[0], v.cartas[1]);
      const ordPre = k => (k - v.bb - 1 + n) % n;
      const depois = ops.filter(k => v.estado[k] === 'ativo' && ordPre(k) > ordPre(eu)).length;
      const aumentos = v.eventos.filter(x => x.rua === 'preflop' && x.tipo === 'aumenta').length;
      const pilhaBB = (v.fichas[eu] + v.apostas[eu]) / bb;
      const curto = v.estrutura === 'torneio' && pilhaBB <= 12;
      base.pct = pct; base.depois = depois; base.aumentos = aumentos; base.curto = curto;
      if (curto && aumentos === 0) {
        const faixa = Math.min(0.85, (0.9 / (depois + 0.6)) * Math.sqrt(12 / Math.max(pilhaBB, 3)));
        base.faixa = faixa;
        if (pct <= faixa && o.podeAumentar) return { ...base, acao: 'aumenta', para: o.max, motivo: 'empurra' };
        return { ...base, acao: o.deve ? 'desiste' : 'mesa', motivo: 'fraca' };
      }
      if (aumentos === 0) {
        const abre = 0.22 * [1.6, 1.75, 1.45, 1.15, 0.95, 0.82][Math.min(depois, 5)];
        base.faixa = abre;
        if (pct <= abre && o.podeAumentar) return { ...base, acao: 'aumenta', para: Math.max(o.min, Math.min(o.max, Math.round(bb * 2.5 / 5) * 5)), motivo: 'abre' };
        return { ...base, acao: o.deve ? 'desiste' : 'mesa', motivo: o.deve ? 'fraca' : 'gratis' };
      }
      if (pct <= 0.05 && o.podeAumentar) return { ...base, acao: 'aumenta', para: Math.max(o.min, Math.min(o.max, v.maior * 3)), motivo: 'premium' };
      if (e >= potOdds + 0.02) return { ...base, acao: 'paga', motivo: 'preco' };
      return { ...base, acao: o.deve ? 'desiste' : 'mesa', motivo: 'caro' };
    }
    const a = bot.analisar(v);
    base.projeto = a.projeto; base.fd = a.fd; base.seq = a.seq;
    if (o.deve === 0) {
      if (e >= limValor && o.podeAumentar) return { ...base, acao: 'aumenta', para: tam(e >= limMonstro ? 0.7 : 0.55), motivo: e >= limMonstro ? 'monstro' : 'valor' };
      if (a.projeto && v.rua !== 'river' && o.podeAumentar) return { ...base, acao: 'mesa', motivo: 'projeto', alternativa: tam(0.55) };
      return { ...base, acao: 'mesa', motivo: 'gratis' };
    }
    if (e >= limMonstro && o.podeAumentar) return { ...base, acao: 'aumenta', para: Math.max(o.min, Math.min(o.max, tam(0.7) + v.maior)), motivo: 'monstro' };
    if (e >= potOdds + 0.02) return { ...base, acao: 'paga', motivo: 'preco' };
    return { ...base, acao: 'desiste', motivo: 'caro' };
  }

  return { PERFIS, criar, conselho, sortearTemperamento, estilo, pctDe, classe, FORCA_PRE, analisar, precoDoPote };
})();
if (typeof module !== 'undefined') module.exports = PoquerBots;
