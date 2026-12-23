// Pôquer Texas Hold'em sem limite: o baralho, a força das mãos e a partida inteira (torneio ou
// mesa livre), como uma máquina de estados que dá para salvar (JSON) e retomar. Não desenha nada:
// a tela fica no app.js e os bots em bots.js.
//
// Cartas com a mesma numeração do baralho da Caxeta: c = (valor - 1) * 4 + naipe, valores 1 (Ás)
// a 13 (Rei), naipes ♠ ♥ ♣ ♦ (0 a 3). No pôquer o Ás é a carta mais alta (vale 14) e também a
// mais baixa na sequência A-2-3-4-5.
'use strict';
const Poquer = (() => {
  const NAIPES = ['♠', '♥', '♣', '♦'];
  const NOMES_NAIPES = ['espadas', 'copas', 'paus', 'ouros'];
  const VALORES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const valorDe = c => (c >> 2) + 1;
  const naipeDe = c => c & 3;
  const forca = c => (c >> 2 === 0 ? 14 : (c >> 2) + 1); // 2..14
  const carta = (valor, naipe) => (valor - 1) * 4 + naipe;
  const nomeCarta = c => VALORES[valorDe(c) - 1] + NAIPES[naipeDe(c)];
  function deTexto(t) {
    const naipe = NAIPES.indexOf(t.slice(-1)), valor = VALORES.indexOf(t.slice(0, -1)) + 1;
    if (naipe < 0 || valor < 1) throw new Error('carta inválida: ' + t);
    return carta(valor, naipe);
  }
  const cartas = txt => txt.trim().split(/\s+/).map(deTexto);

  // ---------- As mãos, da mais fraca para a mais forte ----------
  // `chance`: em quantas mãos de cada 100 que vão até o river o jogador termina com ela
  // (as 7 cartas, as 2 dele e as 5 da mesa).
  const CATEGORIAS = [
    { nome: 'Carta alta', explica: 'Nenhum jogo formado. Vale a carta mais alta; empatou, a segunda, e assim por diante.', exemplo: 'A♠ J♦ 8♣ 5♥ 3♠', chance: 17.4 },
    { nome: 'Par', explica: 'Duas cartas do mesmo valor.', exemplo: 'K♠ K♥ 9♣ 6♦ 2♠', chance: 43.8 },
    { nome: 'Dois pares', explica: 'Dois pares de valores diferentes.', exemplo: 'J♣ J♦ 4♠ 4♥ A♣', chance: 23.5 },
    { nome: 'Trinca', explica: 'Três cartas do mesmo valor.', exemplo: '7♠ 7♥ 7♦ K♣ 2♥', chance: 4.83 },
    { nome: 'Sequência', explica: 'Cinco valores seguidos, de qualquer naipe. O Ás entra em cima (10-J-Q-K-A) ou embaixo (A-2-3-4-5).', exemplo: '5♦ 6♣ 7♥ 8♠ 9♦', chance: 4.62 },
    { nome: 'Flush', explica: 'Cinco cartas do mesmo naipe, em qualquer ordem.', exemplo: 'A♥ 10♥ 7♥ 4♥ 2♥', chance: 3.03 },
    { nome: 'Full house', explica: 'Uma trinca e um par juntos.', exemplo: 'Q♠ Q♥ Q♦ 5♣ 5♠', chance: 2.6 },
    { nome: 'Quadra', explica: 'Quatro cartas do mesmo valor.', exemplo: '9♠ 9♥ 9♣ 9♦ K♠', chance: 0.168 },
    { nome: 'Straight flush', explica: 'Sequência com as cinco cartas do mesmo naipe.', exemplo: '5♣ 6♣ 7♣ 8♣ 9♣', chance: 0.0279 },
    { nome: 'Royal flush', explica: 'A sequência mais alta (10 até o Ás), toda do mesmo naipe. É a mão mais forte do pôquer.', exemplo: '10♠ J♠ Q♠ K♠ A♠', chance: 0.0032 },
  ];

  // Pontuação de 5 a 7 cartas: um número que já compara duas mãos (maior ganha, igual empata).
  // categoria << 20, e depois os valores que desempatam, 4 bits cada, do mais importante ao menos.
  const CONT = new Int8Array(15), NMASC = new Int32Array(4), NCONT = new Int8Array(4);
  function topoSeq(m) {
    if (m & (1 << 14)) m |= 2; // o Ás também vale 1
    for (let h = 14; h >= 5; h--) if (((m >> (h - 4)) & 31) === 31) return h;
    return 0;
  }
  function cincoMaiores(m, quantos = 5) {
    let s = 0, k = 0;
    for (let r = 14; r >= 2 && k < quantos; r--) if (m & (1 << r)) { s |= r << (16 - 4 * k); k++; }
    return s;
  }
  // as `quantos` cartas mais altas que sobram, fora os valores a e b
  function chutes(a, b, quantos, desloc) {
    let s = 0, k = 0;
    for (let r = 14; r >= 2 && k < quantos; r--) if (CONT[r] && r !== a && r !== b) { s |= r << (desloc - 4 * k); k++; }
    return s;
  }
  function pontuar(cs, n = cs.length) {
    CONT.fill(0); NMASC.fill(0); NCONT.fill(0);
    let masc = 0;
    for (let i = 0; i < n; i++) {
      const c = cs[i], r = c >> 2 === 0 ? 14 : (c >> 2) + 1, s = c & 3;
      CONT[r]++; NMASC[s] |= 1 << r; NCONT[s]++; masc |= 1 << r;
    }
    let fl = -1;
    for (let s = 0; s < 4; s++) if (NCONT[s] >= 5) fl = s;
    if (fl >= 0) { const h = topoSeq(NMASC[fl]); if (h) return (8 << 20) | (h << 16); }
    let q = 0, t1 = 0, t2 = 0, p1 = 0, p2 = 0;
    for (let r = 14; r >= 2; r--) {
      const k = CONT[r];
      if (k === 4) q = r;
      else if (k === 3) { if (!t1) t1 = r; else if (!t2) t2 = r; }
      else if (k === 2) { if (!p1) p1 = r; else if (!p2) p2 = r; }
    }
    if (q) return (7 << 20) | (q << 16) | chutes(q, 0, 1, 12);
    if (t1 && (t2 || p1)) return (6 << 20) | (t1 << 16) | (Math.max(t2, p1) << 12);
    if (fl >= 0) return (5 << 20) | cincoMaiores(NMASC[fl]);
    const h = topoSeq(masc);
    if (h) return (4 << 20) | (h << 16);
    if (t1) return (3 << 20) | (t1 << 16) | chutes(t1, 0, 2, 12);
    if (p1 && p2) return (2 << 20) | (p1 << 16) | (p2 << 12) | chutes(p1, p2, 1, 8);
    if (p1) return (1 << 20) | (p1 << 16) | chutes(p1, 0, 3, 12);
    return cincoMaiores(masc);
  }
  // 0..9 (o royal flush é o straight flush que vai até o Ás)
  const categoria = s => { const c = s >> 20; return c === 8 && ((s >> 16) & 15) === 14 ? 9 : c; };
  const valoresDe = s => [16, 12, 8, 4, 0].map(d => (s >> d) & 15);

  const SING = { 14: 'Ás', 13: 'Rei', 12: 'Dama', 11: 'Valete' };
  const PLUR = { 14: 'Ases', 13: 'Reis', 12: 'Damas', 11: 'Valetes' };
  const sing = r => SING[r] || String(r);
  const plur = r => PLUR[r] || String(r);
  const ate = r => (r === 12 ? 'a ' : 'o ') + sing(r);

  // "Par de Reis", "Sequência até o 9", "Flush de copas"...
  function descrever(s, cinco = null) {
    const cat = categoria(s), [a, b] = valoresDe(s);
    const naipe = cinco && cinco.length ? NOMES_NAIPES[naipeDe(cinco[0])] : null;
    switch (cat) {
      case 0: return `Carta alta: ${sing(a)}`;
      case 1: return `Par de ${plur(a)}`;
      case 2: return `Dois pares: ${plur(a)} e ${plur(b)}`;
      case 3: return `Trinca de ${plur(a)}`;
      case 4: return `Sequência até ${ate(a)}`;
      case 5: return naipe ? `Flush de ${naipe}` : 'Flush';
      case 6: return `Full house: trinca de ${plur(a)} e par de ${plur(b)}`;
      case 7: return `Quadra de ${plur(a)}`;
      case 8: return `Straight flush até ${ate(a)}`;
      default: return naipe ? `Royal flush de ${naipe}` : 'Royal flush';
    }
  }

  // A melhor mão de 5 que dá para montar (com menos de 5 cartas, o que já tem: par ou carta alta).
  // `principais`: as cartas que formam o jogo (o par, a trinca...); o resto da mão só desempata.
  function melhorMao(cs) {
    if (!cs || !cs.length) return null;
    let melhor = -1, cinco = null;
    if (cs.length <= 5) { melhor = pontuar(cs); cinco = cs.slice(); }
    else {
      const n = cs.length, sel = [0, 0, 0, 0, 0];
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) for (let e = d + 1; e < n; e++) {
        sel[0] = cs[a]; sel[1] = cs[b]; sel[2] = cs[c]; sel[3] = cs[d]; sel[4] = cs[e];
        const s = pontuar(sel, 5);
        if (s > melhor) { melhor = s; cinco = sel.slice(); }
      }
    }
    const cat = categoria(melhor);
    cinco.sort((x, y) => forca(y) - forca(x) || x - y);
    // na sequência que começa no Ás (A-2-3-4-5), o Ás vai para o fim
    if ((cat === 4 || cat === 8) && ((melhor >> 16) & 15) === 5) cinco.push(cinco.shift());
    let principais;
    if (cat === 4 || cat === 5 || cat >= 8) principais = cinco.slice();
    else if (cat === 0) principais = cinco.slice(0, 1);
    else {
      const qtd = {};
      cinco.forEach(c => { qtd[forca(c)] = (qtd[forca(c)] || 0) + 1; });
      principais = cinco.filter(c => qtd[forca(c)] >= 2);
    }
    if (cat !== 0 && cat !== 4 && cat !== 5 && cat < 8) {
      // o jogo primeiro, depois as cartas que desempatam
      const vezes = {};
      principais.forEach(c => { vezes[forca(c)] = (vezes[forca(c)] || 0) + 1; });
      cinco = [...principais.sort((x, y) => vezes[forca(y)] - vezes[forca(x)] || forca(y) - forca(x) || x - y), ...cinco.filter(c => !principais.includes(c))];
    }
    return { score: melhor, cat, nome: CATEGORIAS[cat].nome, descricao: descrever(melhor, cinco), cinco, principais };
  }

  // Por que uma mão ganhou da outra, em português simples.
  function porQueGanhou(sa, sb) {
    const ca = categoria(sa), cb = categoria(sb);
    if (ca !== cb) return `${CATEGORIAS[ca].nome} ganha de ${CATEGORIAS[cb].nome.toLowerCase()}.`;
    const va = valoresDe(sa), vb = valoresDe(sb);
    const k = va.findIndex((x, i) => x !== vb[i]);
    if (k < 0) return 'As duas mãos valem o mesmo: o pote é dividido.';
    const nomeCat = CATEGORIAS[ca].nome.toLowerCase();
    if (ca === 4 || ca >= 8) return `Os dois tinham ${nomeCat}; ganha a mais alta: até ${ate(va[0])} contra até ${ate(vb[0])}.`;
    if (ca === 0 || ca === 5) {
      if (k === 0) return `Os dois tinham ${nomeCat}; ganha a carta mais alta: ${sing(va[0])} contra ${sing(vb[0])}.`;
      return `Os dois tinham ${nomeCat} e ${k === 1 ? 'a carta mais alta empatou' : `as ${k} cartas mais altas empataram`}; desempatou a seguinte: ${sing(va[k])} contra ${sing(vb[k])}.`;
    }
    if (k === 0 && ca === 6) return `Os dois tinham full house; ganha a trinca mais alta: ${plur(va[0])} contra ${plur(vb[0])}.`;
    if (k === 0 && ca === 2) return `Os dois tinham dois pares; ganha quem tem o par mais alto: ${plur(va[0])} contra ${plur(vb[0])}.`;
    if (k === 0) return `Os dois tinham ${nomeCat}; o de ${plur(va[0])} é maior que o de ${plur(vb[0])}.`;
    // dois pares e full house: a segunda parte do jogo também conta antes do kicker
    if (k === 1 && ca === 6) return `Os dois tinham full house com trinca de ${plur(va[0])}; desempatou o par: ${plur(va[1])} contra ${plur(vb[1])}.`;
    if (k === 1 && ca === 2) return `Os dois tinham dois pares com ${plur(va[0])}; desempatou o segundo par: ${plur(va[1])} contra ${plur(vb[1])}.`;
    return `Os dois tinham ${descrever(sa).replace(/^./, x => x.toLowerCase())}; desempatou a carta de fora (o kicker): ${sing(va[k])} contra ${sing(vb[k])}.`;
  }

  // ---------- Para quem está aprendendo ----------
  // Chance de terminar (até o river) com cada tipo de mão, contando só as cartas que ainda não
  // apareceram. Com duas cartas ou menos para vir, conta todas as combinações; antes do flop, sorteia.
  function chancesDeFechar(minhas, mesa, rand = Math.random, amostras = 5000) {
    const usadas = new Set([...minhas, ...mesa]);
    const resto = [];
    for (let c = 0; c < 52; c++) if (!usadas.has(c)) resto.push(c);
    const faltam = 5 - mesa.length, cont = Array(10).fill(0);
    const h = [...minhas, ...mesa];
    const base = h.length;
    if (faltam === 0) { cont[categoria(pontuar(h))] = 1; return cont; }
    let total = 0;
    if (faltam === 1) {
      for (const a of resto) { h[base] = a; cont[categoria(pontuar(h, base + 1))]++; total++; }
    } else if (faltam === 2) {
      for (let i = 0; i < resto.length; i++) for (let j = i + 1; j < resto.length; j++) {
        h[base] = resto[i]; h[base + 1] = resto[j]; cont[categoria(pontuar(h, base + 2))]++; total++;
      }
    } else {
      const r = resto.slice();
      for (let s = 0; s < amostras; s++) {
        for (let k = 0; k < faltam; k++) { const j = k + Math.floor(rand() * (r.length - k)); [r[k], r[j]] = [r[j], r[k]]; h[base + k] = r[k]; }
        cont[categoria(pontuar(h, base + faltam))]++; total++;
      }
    }
    return cont.map(x => x / total);
  }

  // Outs: as cartas que, saindo na próxima rua, melhoram o tipo da sua mão (com as suas cartas
  // ajudando: se a carta só melhora a mesa, melhora para todo mundo e não conta).
  function outs(minhas, mesa) {
    if (mesa.length < 3 || mesa.length >= 5) return null;
    const usadas = new Set([...minhas, ...mesa]);
    const atual = categoria(pontuar([...minhas, ...mesa]));
    const lista = [];
    for (let c = 0; c < 52; c++) {
      if (usadas.has(c)) continue;
      const nova = categoria(pontuar([...minhas, ...mesa, c]));
      const soMesa = categoria(pontuar([...mesa, c]));
      if (nova > atual && nova > soMesa) lista.push({ c, cat: nova });
    }
    return { atual, cartas: lista };
  }

  // ---------- A partida ----------
  const ESTRUTURAS = {
    torneio: { nome: 'Torneio', resumo: 'Todos começam com 1.500 fichas e os blinds sobem. Quem fica sem fichas sai; ganha quem ficar com tudo.', fichas: 1500 },
    livre: { nome: 'Mesa livre', resumo: 'Blinds fixos de 10/20 e 2.000 fichas. Quem quebra compra de novo: jogue quanto quiser.', fichas: 2000 },
  };
  const NIVEIS = [[10, 20], [15, 30], [20, 40], [30, 60], [40, 80], [50, 100], [75, 150], [100, 200], [150, 300], [200, 400], [300, 600], [400, 800], [600, 1200], [800, 1600], [1000, 2000], [1500, 3000], [2000, 4000], [3000, 6000]];
  const RITMOS = { calmo: { nome: 'Devagar', maos: 15 }, normal: { nome: 'Normal', maos: 10 }, rapido: { nome: 'Rápido', maos: 6 } };
  const RUAS = ['preflop', 'flop', 'turn', 'river'];
  const NOME_RUA = { preflop: 'Pré-flop', flop: 'Flop', turn: 'Turn', river: 'River' };

  function embaralhar(rand) {
    const b = Array.from({ length: 52 }, (_, i) => i);
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
  }

  function criar({ jogadores, estrutura = 'torneio', ritmo = 'normal' }, rand = Math.random) {
    const E = ESTRUTURAS[estrutura] ? estrutura : 'torneio';
    const n = jogadores.length;
    return {
      versao: 1, estrutura: E, ritmo: RITMOS[ritmo] ? ritmo : 'normal', n, fichasIniciais: ESTRUTURAS[E].fichas,
      jogadores: jogadores.map(j => ({ ...j, fichas: ESTRUTURAS[E].fichas, fora: false, compras: 1, lugar: null })),
      dealer: Math.floor(rand() * n), nivel: 0, maosNivel: 0, numero: 0, mao: null, campeao: null, saiu: [],
    };
  }

  const blindsDe = P => (P.estrutura === 'livre' ? NIVEIS[0] : NIVEIS[Math.min(P.nivel, NIVEIS.length - 1)]);
  // quantas mãos faltam para os blinds subirem (no torneio)
  const faltamParaSubir = P => (P.estrutura === 'livre' || P.nivel >= NIVEIS.length - 1 ? null : RITMOS[P.ritmo].maos - P.maosNivel);
  const proximoBlind = P => NIVEIS[Math.min(P.nivel + 1, NIVEIS.length - 1)];
  const naMao = P => P.jogadores.map((j, k) => k).filter(k => !P.jogadores[k].fora && P.jogadores[k].fichas > 0);
  function proximo(lista, depoisDe, n) {
    for (let d = 1; d <= n; d++) { const k = (depoisDe + d) % n; if (lista.includes(k)) return k; }
    return lista[0];
  }

  function por(P, k, v) {
    const m = P.mao, j = P.jogadores[k];
    v = Math.max(0, Math.min(v, j.fichas));
    j.fichas -= v; m.apostas[k] += v; m.investido[k] += v;
    if (j.fichas === 0 && m.estado[k] === 'ativo') m.estado[k] = 'allin';
    return v;
  }

  function novaMao(P, rand = Math.random) {
    if (P.estrutura === 'livre') P.jogadores.forEach(j => { if (!j.humano && j.fichas === 0) { j.fichas = P.fichasIniciais; j.compras++; } });
    const vivos = naMao(P);
    if (vivos.length < 2) return null;
    if (P.numero > 0 || !vivos.includes(P.dealer)) P.dealer = proximo(vivos, P.dealer, P.n);
    P.numero++;
    let subiu = false;
    if (P.estrutura === 'torneio') {
      P.maosNivel++;
      if (P.maosNivel > RITMOS[P.ritmo].maos && P.nivel < NIVEIS.length - 1) { P.nivel++; P.maosNivel = 1; subiu = true; }
    }
    const [pb, gb] = blindsDe(P);
    const dois = vivos.length === 2;
    const sb = dois ? P.dealer : proximo(vivos, P.dealer, P.n);
    const bb = proximo(vivos, sb, P.n);
    const baralho = embaralhar(rand);
    const cartasM = Array(P.n).fill(null);
    const entrega = [];
    const primeiro = proximo(vivos, P.dealer, P.n);
    const ordem = [];
    for (let d = 0, k = primeiro; d < vivos.length; d++, k = proximo(vivos, k, P.n)) ordem.push(k);
    for (let volta = 0; volta < 2; volta++) for (const k of ordem) { (cartasM[k] = cartasM[k] || []).push(baralho.pop()); entrega.push(k); }
    P.mao = {
      numero: P.numero, pb, gb, sb, bb, dealer: P.dealer, subiu,
      cartas: cartasM, mesa: [], queimadas: [], baralho, entrega,
      rua: 'preflop', fase: 'apostas', vez: null,
      apostas: Array(P.n).fill(0), investido: Array(P.n).fill(0),
      estado: P.jogadores.map((j, k) => (vivos.includes(k) ? 'ativo' : 'fora')),
      agiu: Array(P.n).fill(false), aberto: Array(P.n).fill(true),
      maior: 0, minAumento: gb, aberta: false, mostradas: {},
      inicio: P.jogadores.map(j => j.fichas),
      eventos: [], resultado: null,
    };
    const m = P.mao;
    m.eventos.push({ tipo: 'blind', j: sb, rua: 'preflop', valor: por(P, sb, pb), qual: 'sb' });
    m.eventos.push({ tipo: 'blind', j: bb, rua: 'preflop', valor: por(P, bb, gb), qual: 'bb' });
    m.maior = gb;
    verificar(P, bb);
    return m;
  }

  // O que o jogador da vez pode fazer.
  function opcoes(P, i) {
    const m = P.mao, f = P.jogadores[i].fichas, deve = Math.max(0, m.maior - m.apostas[i]);
    const outros = m.estado.some((e, k) => k !== i && e === 'ativo');
    const max = m.apostas[i] + f;
    const podeAumentar = m.aberto[i] && f > deve && outros;
    const min = Math.min(m.maior + m.minAumento, max);
    return { deve, paga: Math.min(deve, f), podeMesa: deve === 0, podeAumentar, min, max, aposta: m.maior === 0, tudo: max };
  }

  // acao: 'desiste', 'mesa' (passar sem apostar), 'paga' (igualar) ou 'aumenta' (apostar até `para`,
  // contando o que já pôs nesta rodada). Devolve o lance feito, ou false se não vale.
  function agir(P, i, acao, para = 0) {
    const m = P.mao;
    if (!m || m.fase !== 'apostas' || m.vez !== i) return false;
    const o = opcoes(P, i);
    let ev;
    if (acao === 'desiste') {
      if (o.deve === 0) return false;
      m.estado[i] = 'desistiu';
      ev = { tipo: 'desiste' };
    } else if (acao === 'mesa') {
      if (o.deve > 0) return false;
      ev = { tipo: 'mesa' };
    } else if (acao === 'paga') {
      if (o.deve === 0) return false;
      ev = { tipo: 'paga', valor: por(P, i, o.deve) };
    } else if (acao === 'aumenta') {
      if (!o.podeAumentar) return false;
      const alvo = Math.max(o.min, Math.min(o.max, Math.round(para) || 0));
      const antes = m.maior;
      por(P, i, alvo - m.apostas[i]);
      const subida = alvo - antes;
      if (subida >= m.minAumento) {
        m.minAumento = subida;
        m.estado.forEach((e, k) => { if (k !== i) { m.agiu[k] = false; m.aberto[k] = true; } });
      } else {
        // all-in menor que um aumento inteiro: os outros respondem, mas quem já agiu não aumenta de novo
        m.estado.forEach((e, k) => { if (k !== i) m.agiu[k] = false; });
      }
      m.maior = Math.max(m.maior, alvo);
      ev = { tipo: antes === 0 ? 'aposta' : 'aumenta', valor: alvo };
    } else return false;
    m.agiu[i] = true; m.aberto[i] = false;
    ev.j = i; ev.rua = m.rua; ev.total = m.apostas[i];
    if (m.estado[i] === 'allin') ev.tudo = true;
    m.eventos.push(ev);
    verificar(P, i);
    return ev;
  }

  // Passa a vez, fecha a rodada de apostas ou termina a mão (todos desistiram menos um).
  function verificar(P, depoisDe) {
    const m = P.mao, n = P.n;
    const vivos = [], podem = [];
    m.estado.forEach((e, k) => { if (e === 'ativo' || e === 'allin') vivos.push(k); if (e === 'ativo') podem.push(k); });
    if (vivos.length === 1) return semShowdown(P, vivos[0]);
    const precisa = k => m.estado[k] === 'ativo' && (!m.agiu[k] || m.apostas[k] < m.maior);
    let algum = podem.some(precisa);
    if (podem.length === 1 && m.apostas[podem[0]] >= m.maior) algum = false; // sozinho, sem nada para pagar
    if (algum) {
      for (let d = 1; d <= n; d++) { const k = (depoisDe + d) % n; if (precisa(k)) { m.vez = k; m.fase = 'apostas'; return; } }
    }
    m.vez = null; m.fase = 'entre';
    if (podem.length <= 1) m.aberta = true; // ninguém mais aposta: as cartas vão para a mesa
  }

  // Entre uma rodada de apostas e outra: recolhe as apostas e abre a próxima carta (ou vai ao showdown).
  function seguir(P) {
    const m = P.mao;
    if (!m || m.fase !== 'entre') return false;
    m.apostas.fill(0); m.maior = 0; m.minAumento = m.gb; m.agiu.fill(false); m.aberto.fill(true);
    if (m.rua === 'river') { showdown(P); return true; }
    const prox = RUAS[RUAS.indexOf(m.rua) + 1];
    m.queimadas.push(m.baralho.pop());
    for (let k = prox === 'flop' ? 3 : 1; k > 0; k--) m.mesa.push(m.baralho.pop());
    m.rua = prox;
    const podem = m.estado.filter(e => e === 'ativo').length;
    if (podem >= 2) verificar(P, m.dealer);
    else { m.vez = null; m.fase = 'entre'; m.aberta = true; }
    return true;
  }

  // Potes: o principal e os paralelos (de quem foi all-in com menos fichas).
  function calcularPotes(m) {
    const vivos = m.estado.map((e, k) => k).filter(k => m.estado[k] === 'ativo' || m.estado[k] === 'allin');
    const niveis = [...new Set(vivos.map(k => m.investido[k]))].filter(x => x > 0).sort((a, b) => a - b);
    const potes = [];
    let antes = 0;
    for (const nv of niveis) {
      let valor = 0;
      m.investido.forEach(x => { valor += Math.min(x, nv) - Math.min(x, antes); });
      const elegiveis = vivos.filter(k => m.investido[k] >= nv);
      const ult = potes[potes.length - 1];
      if (ult && ult.elegiveis.length === elegiveis.length) ult.valor += valor;
      else potes.push({ valor, elegiveis });
      antes = nv;
    }
    const total = m.investido.reduce((a, b) => a + b, 0), somado = potes.reduce((a, p) => a + p.valor, 0);
    if (potes.length && total > somado) potes[potes.length - 1].valor += total - somado;
    return potes;
  }

  function semShowdown(P, w) {
    const m = P.mao;
    const pote = m.investido.reduce((a, b) => a + b, 0);
    const ganhos = Array(P.n).fill(0);
    ganhos[w] = pote;
    m.resultado = { tipo: 'sem-show', ganhos, potes: [{ valor: pote, elegiveis: [w], ganhadores: [w] }], maos: {} };
    encerrar(P);
  }

  function showdown(P) {
    const m = P.mao, n = P.n;
    const maos = {};
    m.estado.forEach((e, k) => { if (e === 'ativo' || e === 'allin') maos[k] = melhorMao([...m.cartas[k], ...m.mesa]); });
    const potes = calcularPotes(m), ganhos = Array(n).fill(0);
    const ordemDealer = k => (k - m.dealer - 1 + n) % n;
    for (const p of potes) {
      const melhor = Math.max(...p.elegiveis.map(k => maos[k].score));
      const g = p.elegiveis.filter(k => maos[k].score === melhor).sort((a, b) => ordemDealer(a) - ordemDealer(b));
      const parte = Math.floor(p.valor / g.length);
      let sobra = p.valor - parte * g.length;
      g.forEach(k => { ganhos[k] += parte + (sobra-- > 0 ? 1 : 0); });
      p.ganhadores = g;
      p.score = melhor;
    }
    m.resultado = { tipo: 'show', ganhos, potes, maos };
    encerrar(P);
  }

  function encerrar(P) {
    const m = P.mao;
    m.fase = 'fim'; m.vez = null;
    P.jogadores.forEach((j, k) => { j.fichas += m.resultado.ganhos[k]; });
    if (P.estrutura === 'torneio') {
      const quebrou = m.inicio.map((f, k) => k).filter(k => m.estado[k] !== 'fora' && P.jogadores[k].fichas === 0);
      const restantes = P.jogadores.filter(j => !j.fora && j.fichas > 0).length;
      quebrou.sort((a, b) => m.inicio[a] - m.inicio[b]).forEach((k, idx) => {
        P.jogadores[k].fora = true;
        P.jogadores[k].lugar = restantes + quebrou.length - idx;
        P.saiu.push(k);
      });
      if (restantes === 1) {
        P.campeao = P.jogadores.findIndex(j => !j.fora);
        P.jogadores[P.campeao].lugar = 1;
      }
    }
  }

  // Depois de ganhar sem showdown, quem quiser mostra as cartas (para provar a mão ou zombar do blefe).
  function mostrar(P, k) {
    const m = P.mao;
    if (!m || m.fase !== 'fim' || !m.cartas[k] || m.mostradas[k]) return false;
    m.mostradas[k] = true;
    m.eventos.push({ tipo: 'mostrou', j: k, rua: m.rua });
    return true;
  }

  // Na mesa livre: quem quebrou compra fichas de novo.
  function recomprar(P, k) {
    const j = P.jogadores[k];
    if (P.estrutura !== 'livre' || j.fichas > 0) return false;
    j.fichas = P.fichasIniciais; j.compras++;
    return true;
  }

  const soma = v => v.reduce((a, b) => a + b, 0);
  // O que o jogador `i` vê: as cartas dele, a mesa, as apostas e as cartas que já foram mostradas.
  function visao(P, i) {
    const m = P.mao;
    const viu = k => k === i || !!m.mostradas[k] || (m.aberta && (m.estado[k] === 'ativo' || m.estado[k] === 'allin')) || (m.fase === 'fim' && m.resultado.tipo === 'show' && !!m.resultado.maos[k]);
    return {
      eu: i, n: P.n, estrutura: P.estrutura, numero: P.numero, nivel: P.nivel,
      blinds: [m.pb, m.gb], dealer: m.dealer, sb: m.sb, bb: m.bb,
      cartas: m.cartas[i] ? m.cartas[i].slice() : null,
      abertas: m.cartas.map((c, k) => (c && k !== i && viu(k) ? c.slice() : null)),
      mesa: m.mesa.slice(), rua: m.rua, fase: m.fase, vez: m.vez,
      apostas: m.apostas.slice(), investido: m.investido.slice(), estado: m.estado.slice(),
      fichas: P.jogadores.map(j => j.fichas), inicio: m.inicio.slice(), fora: P.jogadores.map(j => j.fora),
      maior: m.maior, minAumento: m.minAumento, pote: soma(m.investido),
      eventos: m.eventos.map(e => ({ ...e })),
      resultado: m.fase === 'fim' ? { tipo: m.resultado.tipo, ganhos: m.resultado.ganhos.slice() } : null,
      opcoes: m.fase === 'apostas' && m.vez === i ? opcoes(P, i) : null,
    };
  }

  return {
    NAIPES, NOMES_NAIPES, VALORES, CATEGORIAS, ESTRUTURAS, NIVEIS, RITMOS, RUAS, NOME_RUA,
    valorDe, naipeDe, forca, carta, nomeCarta, deTexto, cartas, sing, plur,
    pontuar, categoria, valoresDe, descrever, melhorMao, porQueGanhou, chancesDeFechar, outs,
    criar, novaMao, opcoes, agir, seguir, mostrar, recomprar, visao, calcularPotes,
    blindsDe, faltamParaSubir, proximoBlind, naMao, soma,
  };
})();
if (typeof module !== 'undefined') module.exports = Poquer;
