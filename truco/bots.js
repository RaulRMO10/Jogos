// Como os bots do truco pensam.
//
// A base é a simulação: o bot sorteia as cartas que ele não vê (centenas de vezes), joga a mão
// até o fim em cada sorteio e conta quantas vezes o time dele leva. Com isso escolhe a carta,
// decide se pede truco, se aceita, corre ou aumenta, e se joga a mão de onze.
// O médio e o difícil leem a mesa: quem pediu truco ou aceitou costuma ter mão boa, então os
// sorteios em que o adversário tem mão boa pesam mais (com um desconto para o blefe). E eles
// lembram de cada adversário durante a partida: se ele costuma blefar (as cartas que ele mostra
// depois de pedir) e se costuma correr. Contra quem blefa muito, aceitam mais; contra quem corre
// fácil, blefam mais.
// Truco tem hora: antes de ver qualquer carta do adversário, só pedem com mão forte. O blefe é
// raro e escolhido: depois de fazer a primeira, ou quando o adversário mostra carta fraca, e nunca
// quando aceitar daria a partida para o outro. E tem ganância: com mão muito forte, às vezes
// seguram para o outro pedir e então aumentam.
const TrucoBots = (() => {
  const T = typeof Truco !== 'undefined' ? Truco : require('./motor.js');

  // paciencia: quanto a mais pedem para trucar no escuro (sem ter visto carta do adversário);
  // leitura: quanto aprendem do estilo de cada adversário (0 a 1)
  const PERFIS = {
    facil: { nome: 'Fácil', amostras: 40, inferencia: 0, leitura: 0, erro: 0.22, ruido: 0.12, chamar: 0.8, paciencia: 0.04, blefe: 0.03, margem: 0.1, aumentar: 0.93, lento: 0, onze: 0.5 },
    medio: { nome: 'Médio', amostras: 140, inferencia: 0.5, leitura: 0.5, erro: 0, ruido: 0.04, chamar: 0.72, paciencia: 0.07, blefe: 0.08, margem: 0.05, aumentar: 0.84, lento: 0.2, onze: 0.44 },
    dificil: { nome: 'Difícil', amostras: 360, inferencia: 1, leitura: 1, pesoBlefe: 0.15, erro: 0, ruido: 0, chamar: 0.72, paciencia: 0.08, blefe: 0.14, margem: 0.02, aumentar: 0.7, lento: 0.45, onze: 0.42 },
  };

  // ---------- jogada rápida (usada dentro das simulações) ----------
  // mesa: [{ j, c, coberta }] da vaza atual. Devolve a carta escolhida.
  function jogadaRapida(mao, mesa, j, n, f, vaza, resultados) {
    if (mao.length === 1) return mao[0];
    let melhor = -1, dono = -1;
    for (const x of mesa) { const v = x.coberta ? -1 : f[x.c]; if (v > melhor) { melhor = v; dono = x.j; } }
    const meu = j % 2;
    let baixa = mao[0], alta = mao[0];
    for (const c of mao) { if (f[c] < f[baixa]) baixa = c; if (f[c] > f[alta]) alta = c; }
    if (!mesa.length) {
      // abrindo a vaza: na primeira guarda a maior e sai com a do meio; depois, a maior
      if (vaza === 0 && mao.length === 3) {
        const o = mao.slice().sort((a, b) => f[a] - f[b]);
        return o[1];
      }
      if (vaza > 0 && resultados[0] === meu) return baixa === alta ? alta : f[alta] >= f[baixa] ? alta : baixa;
      return alta;
    }
    const parceiroGanha = dono >= 0 && dono % 2 === meu;
    // quem ainda joga depois de mim nesta vaza e é adversário?
    let faltamAdv = 0;
    for (let k = mesa.length + 1, q = (j + 1) % n; k < n; k++, q = (q + 1) % n) if (q % 2 !== meu) faltamAdv++;
    if (parceiroGanha && (faltamAdv === 0 || melhor >= f.length)) return baixa;
    if (parceiroGanha) return baixa;
    // tenta ganhar com a menor que ganha
    let ganha = null;
    for (const c of mao) if (f[c] > melhor && (ganha === null || f[c] < f[ganha])) ganha = c;
    if (ganha !== null) return ganha;
    // não ganha: empata se for a primeira e tiver carta boa guardada, senão vai a menor
    if (vaza === 0) for (const c of mao) if (f[c] === melhor && c !== alta) return c;
    return baixa;
  }

  // ---------- simulação ----------
  // Joga do estado `e` até o fim. Devolve o time que levou, ou -1 se empatou tudo.
  function simular(e, n, ctx, primeira) {
    const f = ctx.forca;
    const maos = e.maos.map(m => m.slice());
    const resultados = e.resultados.slice();
    let mesa = e.mesa.map(x => ({ ...x }));
    let vaza = e.vaza, vez = e.vez, iniciou = e.iniciou;
    let primeiraJogada = primeira;
    for (let passos = 0; passos < 20; passos++) {
      const mao = maos[vez];
      let c;
      if (primeiraJogada !== undefined && primeiraJogada !== null) { c = primeiraJogada; primeiraJogada = null; }
      else c = jogadaRapida(mao, mesa, vez, n, f, vaza, resultados);
      const k = mao.indexOf(c);
      if (k >= 0) mao.splice(k, 1); else mao.pop();
      mesa.push({ j: vez, c, coberta: false });
      if (mesa.length < n) { vez = (vez + 1) % n; continue; }
      const r = T.resolverVaza(mesa, ctx, n);
      resultados.push(r.time);
      const fim = T.vencedorMao(resultados);
      if (fim !== undefined) return fim === null ? -1 : fim;
      vez = r.j ?? iniciou;
      iniciou = vez;
      vaza++;
      mesa = [];
    }
    return -1;
  }

  // Nota de uma mão (0 a ~1): a maior pesa mais. Serve para adivinhar se o outro tinha mão para pedir.
  function notaMao(cartas, ctx) {
    if (!cartas.length) return 0;
    const fs = cartas.map(c => (c === null ? 0 : (ctx.forca[c] + 1) / (ctx.maxima + 1))).sort((a, b) => b - a);
    return fs.length === 1 ? fs[0] * 0.9 : fs[0] * 0.62 + fs[1] * 0.38 + (fs[2] || 0) * 0.08;
  }
  const sig = x => 1 / (1 + Math.exp(-x));

  // Estima a chance do meu time levar a mão. `primeira`: a carta que eu jogo agora (ou null).
  // Devolve { v, d, e } (vitória, derrota, empate) e o peso efetivo dos sorteios.
  // `taxaBlefe(j)`: o quanto o jogador j costuma blefar (o que o bot aprendeu dele), se souber.
  function estimar(v, perfil, rand, primeira = null, amostras = perfil.amostras, taxaBlefe = null) {
    const { n, ctx, eu } = v;
    const R = ctx.regra || T.regra(ctx.modo);
    // cartas que eu não vejo
    const conhecidas = new Set(v.vistas);
    for (const c of v.mao) conhecidas.add(c);
    if (v.maoParceiro) for (const c of v.maoParceiro) conhecidas.add(c);
    const pool = (ctx.cartas || T.baralho(ctx.tipo, ctx.modo)).filter(c => !conhecidas.has(c));
    // o que cada um já jogou depois de cada pedido (para reconstruir a mão no momento do pedido)
    const sinais = [];
    if (perfil.inferencia > 0) {
      v.eventos.forEach((ev, k) => {
        if (ev.j === undefined || ev.j === eu) return;
        if (ev.tipo === 'pediu' || ev.tipo === 'aumentou' || ev.tipo === 'aceitou') {
          const depois = v.eventos.slice(k + 1).filter(x => x.tipo === 'jogou' && x.j === ev.j).map(x => x.c);
          sinais.push({ j: ev.j, tipo: ev.tipo, depois, valor: ev.valor });
        }
      });
    }
    const mesa = v.jogadas[v.vaza] || [];
    const estado = {
      mesa: mesa.map(x => ({ j: x.j, c: x.c === null ? 0 : x.c, coberta: x.coberta || x.c === null })),
      resultados: v.resultados, vaza: v.vaza, vez: v.vez, iniciou: v.iniciouVaza[v.vaza], maos: null,
    };
    let pv = 0, pd = 0, pe = 0, soma = 0, soma2 = 0;
    const p = pool.slice();
    for (let s = 0; s < amostras; s++) {
      // sorteia as mãos que faltam
      for (let i = p.length - 1; i > 0; i--) { const k = Math.floor(rand() * (i + 1)); const t = p[i]; p[i] = p[k]; p[k] = t; }
      let pos = 0;
      const maos = [];
      for (let j = 0; j < n; j++) {
        if (j === eu) maos.push(v.mao.slice());
        else if (j === v.parceiro && v.maoParceiro) maos.push(v.maoParceiro.slice());
        else { maos.push(p.slice(pos, pos + v.restam[j])); pos += v.restam[j]; }
      }
      // peso: quanto este sorteio combina com o que os outros fizeram
      let w = 1;
      for (const si of sinais) {
        const naHora = maos[si.j].concat(si.depois);
        const nota = notaMao(naHora, ctx);
        const blefe = taxaBlefe ? taxaBlefe(si.j) : perfil.pesoBlefe ?? 0.18;
        if (si.tipo === 'aceitou') w *= 0.3 + 0.7 * sig((nota - 0.5) / 0.07);
        else w *= blefe + (1 - blefe) * sig((nota - (si.valor > R.apostas[1] ? 0.68 : 0.6)) / 0.06);
      }
      w = 1 + (w - 1) * perfil.inferencia;
      estado.maos = maos;
      const r = simular(estado, n, ctx, primeira);
      if (r === -1) pe += w; else if (r === v.time) pv += w; else pd += w;
      soma += w; soma2 += w * w;
    }
    return { v: pv / soma, d: pd / soma, e: pe / soma, efetivo: (soma * soma) / soma2 };
  }
  const chance = r => r.v + 0.5 * r.e;

  function criar(nivel = 'medio', rand = Math.random) {
    const perfil = PERFIS[nivel];
    const ruido = () => (rand() * 2 - 1) * perfil.ruido;
    let lentoNestaMao = null; // segurando mão forte para deixar o outro pedir
    let blefeNestaMao = null; // já decidiu se blefa nesta mão

    // ---------- o que ele aprende de cada adversário durante a partida ----------
    const memo = { pediu: {}, blefou: {}, respondeu: {}, correu: {} };
    const conta = (o, j) => o[j] || 0;
    const BASE_BLEFE = perfil.pesoBlefe ?? 0.18, BASE_CORRE = 0.45, PRIOR = 5;
    // quanto o jogador j costuma blefar quando pede (o que ele mostrou depois de pedir)
    function taxaBlefe(j) {
      const t = (conta(memo.blefou, j) + BASE_BLEFE * PRIOR) / (conta(memo.pediu, j) + PRIOR);
      return BASE_BLEFE + (t - BASE_BLEFE) * perfil.leitura;
    }
    // quanto o jogador j costuma correr quando o nosso time pede
    function taxaCorre(j) {
      const t = (conta(memo.correu, j) + BASE_CORRE * PRIOR) / (conta(memo.respondeu, j) + PRIOR);
      return BASE_CORRE + (t - BASE_CORRE) * perfil.leitura;
    }
    const est = (v, primeira = null, amostras = perfil.amostras) =>
      estimar(v, perfil, rand, primeira, amostras, perfil.leitura ? taxaBlefe : null);
    const adversarios = v => [...Array(v.n).keys()].filter(j => j % 2 !== v.time);

    // Blefe: só no truco (não no seis em diante), uma decisão por mão, na hora certa: depois de
    // fazer a primeira ou quando o adversário mostrou carta fraca (ou cobriu). Nunca quando,
    // aceitando e ganhando, eles fecham a partida. Contra quem corre fácil, blefa mais.
    function blefa(v, p, novo, eles, R) {
      if (v.valor !== R.apostas[0] || p < 0.2 || eles + novo >= 12 || blefeNestaMao !== null) return false;
      const f = v.ctx.forca;
      const fezPrimeira = v.resultados[0] === v.time;
      const fraqueza = v.jogadas.some(vz => vz.some(x => x.j % 2 !== v.time && (x.coberta || (x.c !== null && f[x.c] < v.ctx.maxima * 0.4))));
      if (!fezPrimeira && !fraqueza) return false;
      const adv = adversarios(v);
      const corre = adv.reduce((s, j) => s + taxaCorre(j), 0) / adv.length;
      blefeNestaMao = rand() < Math.min(0.6, perfil.blefe * (fezPrimeira ? 1.4 : 1) * (corre / BASE_CORRE));
      return blefeNestaMao;
    }

    // A melhor carta agora (e a chance com ela).
    function melhorJogada(v) {
      const f = v.ctx.forca;
      const cartas = [...new Set(v.mao)].sort((a, b) => f[a] - f[b]);
      if (cartas.length === 1) return { c: cartas[0], p: chance(est(v, cartas[0], Math.ceil(perfil.amostras / 2))) };
      if (perfil.erro && rand() < perfil.erro) {
        const c = cartas[Math.floor(rand() * cartas.length)];
        return { c, p: chance(est(v, c, 30)) };
      }
      let melhor = null;
      for (const c of cartas) {
        const p = chance(est(v, c));
        // empate de chance: fica com a menor (guarda a força)
        if (!melhor || p > melhor.p + 0.015) melhor = { c, p };
      }
      return melhor;
    }

    // Cobre a carta quando ela não muda nada e só daria informação ao adversário.
    function cobrir(v, c) {
      if (v.vaza === 0 || perfil.inferencia === 0) return false;
      const f = v.ctx.forca, mesa = v.jogadas[v.vaza];
      let melhor = -1, dono = -1;
      for (const x of mesa) { const fx = x.coberta || x.c === null ? -1 : f[x.c]; if (fx > melhor) { melhor = fx; dono = x.j; } }
      const perde = mesa.length && f[c] < melhor && dono % 2 !== v.time;
      return perde && f[c] < v.ctx.topo - 3 && rand() < 0.6;
    }

    return {
      nivel,
      perfil,

      jogada(v) {
        const m = melhorJogada(v);
        return { c: m.c, coberta: cobrir(v, m.c) };
      },

      // Pede truco (ou seis, nove, doze) na própria vez, antes de jogar?
      pedeTruco(v) {
        const R = v.ctx.regra || T.regra(v.ctx.modo);
        const atual = v.valor, novo = T.proximoValor(atual, v.ctx.modo);
        if (!novo) return false;
        const [nos, eles] = [v.pontos[v.time], v.pontos[1 - v.time]];
        const p = chance(est(v)) + ruido();
        // no escuro (sem ter visto carta nenhuma do adversário nesta mão), só com mão forte
        const viuAlgo = v.jogadas.some(vz => vz.some(x => x.j % 2 !== v.time && x.c !== null));
        let limiar = perfil.chamar + (novo > R.apostas[1] ? 0.06 : 0) + (viuAlgo ? 0 : perfil.paciencia);
        if (eles + novo >= 12 && nos + novo < 12) limiar += 0.06; // se aceitarem e eu perder, acabou
        if (nos + novo >= 12) limiar -= 0.04; // ganhando, acabou a partida
        if (p >= limiar) {
          // ganância: mão muito forte no começo, às vezes segura para o outro pedir e então aumenta
          if (atual === R.apostas[0] && v.vaza === 0 && p > 0.86) {
            if (lentoNestaMao === null) lentoNestaMao = rand() < perfil.lento;
            if (lentoNestaMao) return false;
          }
          return true;
        }
        return blefa(v, p, novo, eles, R);
      },

      // Responde a um pedido: 'aceita', 'corre' ou 'aumenta'.
      responde(v) {
        const R = v.ctx.regra || T.regra(v.ctx.modo);
        const atual = v.valor, novo = v.aposta.valor;
        const [nos, eles] = [v.pontos[v.time], v.pontos[1 - v.time]];
        if (eles + atual >= 12) return 'aceita'; // correr entrega a partida
        const r = est(v);
        const p = chance(r) + ruido();
        let limiar = (novo - atual) / (2 * novo) + perfil.margem;
        if (nos + novo >= 12) limiar -= 0.05;
        if (eles + novo >= 12) limiar += 0.08;
        const maior = T.proximoValor(novo, v.ctx.modo);
        if (maior && p >= perfil.aumentar + (maior >= R.apostas[3] ? 0.04 : 0)) return 'aumenta';
        if (lentoNestaMao && maior && p > 0.8) return 'aumenta';
        return p >= limiar ? 'aceita' : 'corre';
      },

      // Mão de onze (de dez no mineiro): joga ou corre?
      onze(v) {
        const R = v.ctx.regra || T.regra(v.ctx.modo);
        const eles = v.pontos[1 - v.time], vale = R.valorEspecial, corre = R.apostas[0];
        const p = chance(est(v)) + ruido();
        let limiar = perfil.onze;
        if (eles + vale >= 12 && eles + corre < 12) limiar += 0.1; // perdendo, eles fecham
        if (eles + corre >= 12) limiar = 0; // correr dá a partida para eles
        return p >= limiar;
      },

      // Chance atual (para o sinal ao parceiro e para as dicas).
      chance(v, amostras) { return chance(est(v, null, amostras || perfil.amostras)); },

      novaMao() { lentoNestaMao = null; blefeNestaMao = null; },

      // No fim de cada mão, olhando só o que ficou à vista: quem pediu e o que mostrou depois
      // (carta fraca = blefe), e como cada um respondeu aos nossos pedidos.
      aprender(v) {
        if (!perfil.leitura || !v || !v.eventos) return;
        const ev = v.eventos;
        ev.forEach((e, k) => {
          if (e.j === undefined || (e.tipo !== 'pediu' && e.tipo !== 'aumentou')) return;
          if (e.j % 2 !== v.time) {
            const depois = ev.slice(k + 1).filter(x => x.tipo === 'jogou' && x.j === e.j && x.c !== null && !x.coberta).map(x => x.c);
            if (!depois.length) return; // a mão acabou antes de ele mostrar alguma carta
            memo.pediu[e.j] = conta(memo.pediu, e.j) + 1;
            if (notaMao(depois, v.ctx) < 0.5) memo.blefou[e.j] = conta(memo.blefou, e.j) + 1;
          } else {
            const r = ev.slice(k + 1).find(x => x.tipo === 'aceitou' || x.tipo === 'correu' || x.tipo === 'aumentou');
            if (!r || r.j === undefined || r.j % 2 === v.time) return;
            memo.respondeu[r.j] = conta(memo.respondeu, r.j) + 1;
            if (r.tipo === 'correu') memo.correu[r.j] = conta(memo.correu, r.j) + 1;
          }
        });
      },
      // o que ele já sabe de um adversário (para testes e para a tela)
      leitura: j => ({ blefe: taxaBlefe(j), corre: taxaCorre(j), pedidos: conta(memo.pediu, j), respostas: conta(memo.respondeu, j) }),
    };
  }

  // O sinal que o parceiro faz (a carta mais forte que ele tem), como na mesa de verdade.
  function sinal(mao, ctx) {
    const f = ctx.forca;
    const alta = mao.reduce((a, c) => (f[c] > f[a] ? c : a), mao[0]);
    if (T.ehManilha(alta, ctx)) return { tipo: 'manilha', naipe: T.naipeDe(alta), nome: (ctx.regra ? ctx.regra.manilhas : T.NOME_MANILHA)[T.naipeDe(alta)] };
    const v = T.valorDe(alta);
    if (v === 3 || v === 2 || v === 1) return { tipo: 'alta', valor: v, nome: v === 1 ? 'Ás' : String(v) };
    return { tipo: 'nada', nome: 'nada' };
  }

  return { PERFIS, criar, estimar, jogadaRapida, sinal, notaMao };
})();
if (typeof module === 'object') module.exports = TrucoBots;
