// A mesa da Caxeta: o estado da partida e o que cada jogador pode fazer.
// Tudo aqui é só dado (dá para salvar em JSON) e não sabe nada de tela: a mesma mesa
// serve para jogar contra bots agora e para jogar em rede no futuro.
const Mesa = (() => {
  const { JOKER } = Regras;

  // ---------- Modos ----------
  const MODOS = {
    classica: {
      nome: 'Clássica',
      resumo: '7 tentos no meio. Bater de 9 vale 1 tento, bater de 10 vale 2.',
      unidade: ['tento', 'tentos'],
      config: () => {
        const c = JSON.parse(JSON.stringify(Regras.CONFIG_PADRAO));
        c.meio = 7; c.base9 = 1; c.base10 = 2; c.desconto = 0;
        for (const p of Object.values(c.premios)) p.ativo = false;
        c.roleta.ativa = false;
        return c;
      },
    },
    premiada: {
      nome: 'Premiada',
      resumo: '100 pontos no meio, prêmios pelas batidas bonitas e a roleta da rodada.',
      unidade: ['ponto', 'pontos'],
      config: () => JSON.parse(JSON.stringify(Regras.CONFIG_PADRAO)),
    },
  };

  // ---------- Sorteio ----------
  function criarRand(semente) { // mulberry32
    let a = semente >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function embaralhar(v, rand) {
    for (let i = v.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [v[i], v[j]] = [v[j], v[i]];
    }
    return v;
  }

  // ---------- Partida ----------
  // jogadores: [{ nome, humano, nivel, cor }], na ordem da mesa (o jogo anda para o próximo da lista).
  function criar({ modo = 'classica', jogadores, dicas = true, meio = null, dealer = null, rand = Math.random }) {
    const cfg = MODOS[modo].config();
    if (meio) cfg.meio = meio;
    return {
      versao: 1,
      modo,
      cfg,
      dicas,
      jogadores: jogadores.map(j => ({ nome: j.nome, humano: !!j.humano, nivel: j.nivel || null, cor: j.cor, pontos: 0, vivo: true })),
      meio: cfg.meio,
      numero: 0,
      dealer: dealer ?? Math.floor(rand() * jogadores.length),
      rodada: null,
      historico: [],
      campeao: null,
      inicio: Date.now(),
    };
  }

  const vivos = P => P.jogadores.map((_, i) => i).filter(i => P.jogadores[i].vivo);
  function proximo(P, i, passo = 1) {
    const n = P.jogadores.length;
    for (let k = 1; k <= n; k++) {
      const q = (i + passo * k + n * k) % n;
      if (P.jogadores[q].vivo) return q;
    }
    return i;
  }
  // os outros jogadores vivos a partir de i, na ordem do jogo
  function depoisDe(P, i) {
    const l = [];
    for (let q = proximo(P, i); q !== i && l.length < P.jogadores.length; q = proximo(P, q)) l.push(q);
    return l;
  }

  function funcoes(P) {
    return { embaralha: P.dealer, corta: proximo(P, P.dealer, -1), comeca: proximo(P, P.dealer, 1) };
  }

  // ---------- Rodada ----------
  function novaRodada(P, rand = Math.random) {
    const monte = embaralhar(Regras.baralho(), rand);
    const maos = P.jogadores.map(() => []);
    const ordem = depoisDe(P, P.dealer).concat([P.dealer]); // começa pela direita de quem dá
    const entrega = []; // na ordem em que as cartas saem do monte, de 3 em 3
    for (let volta = 0; volta < 3; volta++)
      for (const q of ordem) for (let k = 0; k < 3; k++) { const c = monte.pop(); maos[q].push(c); entrega.push(q); }
    let vira;
    while ((vira = monte.pop()) === JOKER) monte.unshift(JOKER);
    const ctx = Regras.contextoDaVira(vira);
    P.numero++;
    const n = P.jogadores.length;
    P.rodada = {
      numero: P.numero,
      vira,
      roleta: Regras.sortearRoleta(P.cfg, ctx, rand),
      monte,
      lixo: [],
      maos,
      entrega,
      vez: ordem[0],
      comecou: ordem[0],
      fase: 'comprar', // comprar | descartar | recomprar | fim
      primeira: true, // primeira jogada da rodada (quem começa pode trocar a primeira carta)
      recomprou: false,
      comprada: null,
      deLixo: false,
      pendente: null, // carta que acabou de ir para o lixo e ainda pode ser batida atravessada: { carta, de }
      queimados: [],
      vezes: Array(n).fill(0),
      esperas: Array(n).fill(0),
      deixou: Array(n).fill(0), // deixou a de 9 atravessada passar, atrás da de 10
      pegouLixo: Array.from({ length: n }, () => []),
      descartou: Array.from({ length: n }, () => []),
      recusou: Array.from({ length: n }, () => []),
      turnos: 0,
      resultado: null,
    };
    return P.rodada;
  }

  const contexto = P => Regras.contextoDaVira(P.rodada.vira);
  const podeLixo = (P, i) => {
    const R = P.rodada;
    return R.lixo.length > 0 && !R.queimados.includes(i) && !(R.fase === 'recomprar');
  };

  function puxarDoMonte(P, rand) {
    const R = P.rodada;
    if (R.monte.length === 0) {
      if (R.lixo.length <= 1) return null;
      // o monte acabou: o lixo (menos a carta de cima) é embaralhado e vira o monte
      const topo = R.lixo.pop();
      R.monte = embaralhar(R.lixo, rand);
      R.lixo = [topo];
      R.reembaralhou = (R.reembaralhou || 0) + 1;
    }
    return R.monte.pop();
  }

  // Compra do monte ou do lixo. Devolve a carta, ou null se acabou tudo (rodada sem vencedor).
  function comprar(P, i, origem, rand = Math.random) {
    const R = P.rodada;
    if (R.vez !== i || (R.fase !== 'comprar' && R.fase !== 'recomprar')) throw new Error('não é hora de comprar');
    let c;
    if (origem === 'lixo') {
      if (!podeLixo(P, i)) throw new Error('não pode comprar do lixo');
      c = R.lixo.pop();
      R.pegouLixo[i].push(c);
      if (R.pendente && R.pendente.carta === c) R.pendente.pegou = i;
    } else {
      // não quis a carta de cima do lixo: sinal de que ela não serve para ele
      if (R.fase === 'comprar' && podeLixo(P, i)) R.recusou[i].push(R.lixo[R.lixo.length - 1]);
      c = puxarDoMonte(P, rand);
      if (c === null) { encerrarSemVencedor(P); return null; }
      if (R.fase === 'recomprar') R.recomprou = true;
      R.pendente = null;
    }
    R.maos[i].push(c);
    R.comprada = c;
    R.deLixo = origem === 'lixo';
    R.fase = 'descartar';
    R.vezes[i]++;
    return c;
  }

  // Descarta. Se for a primeira jogada e a carta for a que acabou de comprar do monte,
  // o jogador pode comprar outra (fase 'recomprar'); senão a vez passa.
  function descartar(P, i, c) {
    const R = P.rodada;
    if (R.vez !== i || R.fase !== 'descartar') throw new Error('não é hora de descartar');
    if (R.deLixo && c === R.comprada) throw new Error('a carta do lixo não pode voltar para o lixo');
    const k = R.maos[i].indexOf(c);
    if (k < 0) throw new Error('carta fora da mão');
    R.maos[i].splice(k, 1);
    R.lixo.push(c);
    R.descartou[i].push(c);
    const pl = R.pegouLixo[i].indexOf(c);
    if (pl >= 0) R.pegouLixo[i].splice(pl, 1);
    R.pendente = { carta: c, de: i };
    if (R.primeira && !R.recomprou && !R.deLixo && c === R.comprada) {
      R.fase = 'recomprar';
      return 'recomprar';
    }
    passarVez(P);
    return 'passou';
  }

  function passarVez(P) {
    const R = P.rodada;
    R.primeira = false;
    R.vez = proximo(P, R.vez);
    R.fase = 'comprar';
    R.comprada = null;
    R.deLixo = false;
    R.turnos++;
  }

  // Na primeira jogada, depois de descartar a carta comprada: não quer comprar outra.
  function naoRecomprar(P, i) {
    const R = P.rodada;
    if (R.vez !== i || R.fase !== 'recomprar') throw new Error('não é hora');
    R.pendente = R.pendente && { ...R.pendente };
    passarVez(P);
  }

  // ---------- Bater ----------
  const nVivos = P => vivos(P).length;

  // A batida que dá com a mão de 10 cartas do jogador da vez (ou null).
  function batidaDaVez(P, i) {
    const R = P.rodada;
    if (R.vez !== i || R.fase !== 'descartar') return null;
    return Regras.melhorBatida(R.maos[i], contexto(P), R.roleta, P.cfg, nVivos(P), R.deLixo ? R.comprada : null);
  }

  // A batida atravessada que dá para o jogador i com a carta pendente (ou null).
  function batidaAtravessada(P, i) {
    const R = P.rodada;
    const pend = R.pendente;
    if (!pend || pend.de === i || R.queimados.includes(i) || !P.jogadores[i].vivo || R.fase === 'fim') return null;
    if (pend.pegou === i) return null; // quem pegou a carta bate na própria vez
    return Regras.melhorBatida([...R.maos[i], pend.carta], contexto(P), R.roleta, P.cfg, nVivos(P), pend.carta);
  }

  // Quem pode bater atravessado com a carta pendente, na ordem de preferência.
  // `excluir`: o jogador da vez, que já teve a chance dele.
  function ordemAtravessar(P, excluir = null) {
    const R = P.rodada;
    if (!R.pendente) return [];
    // a preferência anda a partir de quem descartou: o primeiro depois dele tem mais direito
    return depoisDe(P, R.pendente.de).filter(q => q !== excluir && q !== R.pendente.pegou);
  }

  // Tentou bater e não fechava: fica queimado (até o fim da rodada só compra do monte).
  function queimar(P, i) {
    const R = P.rodada;
    if (!R.queimados.includes(i)) R.queimados.push(i);
  }

  // Fecha a rodada com a batida de i. `atravessado`: bateu com a carta pendente fora da vez.
  function bater(P, i, res, atravessado = false) {
    const R = P.rodada;
    let mao;
    if (atravessado) {
      const c = R.pendente.carta;
      // a carta sai de onde estiver: do lixo, ou da mão de quem a pegou e não bateu
      if (R.pendente.pegou != null) {
        const m = R.maos[R.pendente.pegou];
        m.splice(m.lastIndexOf(c), 1);
      } else if (R.lixo[R.lixo.length - 1] === c) R.lixo.pop();
      mao = [...R.maos[i], c];
    } else mao = R.maos[i].slice();
    if (res.descarte != null) {
      mao.splice(mao.indexOf(res.descarte), 1);
      R.lixo.push(res.descarte);
    }
    R.maos[i] = mao;
    const antes = P.jogadores.map(j => j.pontos);
    const meioAntes = P.meio;
    const a = Regras.aplicarBatida(P.jogadores, P.meio, i, res.total, res.ganhaPartida);
    a.jogadores.forEach((j, q) => { P.jogadores[q].pontos = j.pontos; P.jogadores[q].vivo = j.vivo; });
    P.meio = a.meio;
    const registro = {
      numero: R.numero, vencedor: i, tam: res.tam, total: res.total, linhas: res.linhas, premios: res.premios,
      ganhaPartida: res.ganhaPartida, atravessado, vira: R.vira, mao, descarte: res.descarte,
      jogos: res.vagas.map(g => g.map(v => ({ c: v.carta, r: v.representa, s: v.substituta }))),
      roletaFeita: res.roletaFeita, efeitos: a.efeitos, antes, meioAntes, meioDepois: a.meio, fase: a.fase,
      turnos: R.turnos, vezes: R.vezes[i],
    };
    P.historico.push(registro);
    R.resultado = registro;
    R.fase = 'fim';
    R.pendente = null;
    P.campeao = a.campeao;
    // na próxima rodada, quem começou passa a embaralhar
    P.dealer = P.jogadores[R.comecou].vivo ? R.comecou : proximo(P, R.comecou);
    return registro;
  }

  function encerrarSemVencedor(P) {
    const R = P.rodada;
    R.fase = 'fim';
    R.resultado = { numero: R.numero, vencedor: null, empate: true };
    P.historico.push(R.resultado);
    P.dealer = P.jogadores[R.comecou].vivo ? R.comecou : proximo(P, R.comecou);
  }

  // ---------- O que um jogador sabe da mesa ----------
  function visao(P, i) {
    const R = P.rodada;
    const ctx = contexto(P);
    const vistos = new Int8Array(53);
    for (const c of R.lixo) vistos[c]++;
    R.pegouLixo.forEach((l, q) => { if (q !== i) for (const c of l) vistos[c]++; });
    const n = nVivos(P);
    return {
      eu: i, mao: R.maos[i].slice(), ctx, cfg: P.cfg, roleta: R.roleta, n,
      topo: R.lixo.length ? R.lixo[R.lixo.length - 1] : null,
      voltaMesa: Math.floor(R.turnos / n), esperas: R.esperas[i],
      vistos, pegouLixo: R.pegouLixo, descartou: R.descartou, recusou: R.recusou,
      proximo: proximo(P, i), adversarios: vivos(P).filter(q => q !== i),
      naoVistas: 108 - 1 - R.maos[i].length - R.lixo.length,
      base9: P.cfg.base9, base10: P.cfg.base10,
      // o placar, para pesar o que cada batida faz (quem sai, quem ganha a partida)
      meio: P.meio, jogadores: P.jogadores.map(j => ({ pontos: j.pontos, vivo: j.vivo })),
    };
  }

  // Bater de 9 agora já ganha a partida?
  function venceCom(P, i, total) {
    const a = Regras.aplicarBatida(P.jogadores, P.meio, i, total, false);
    return a.campeao === i;
  }

  // ---------- Bots jogando sozinhos (para testar e medir) ----------
  // Joga uma rodada inteira só com bots. bots[i] = Bots.criar(...).
  function jogarRodadaBots(P, bots, rand = Math.random, limite = 800) {
    const R = novaRodada(P, rand);
    const tentarAtravessar = excluir => {
      for (const q of ordemAtravessar(P, excluir)) {
        const r = batidaAtravessada(P, q);
        if (!r) continue;
        if (bots[q].atravessa(visao(P, q), r)) return bater(P, q, r, true);
        if (bots[q].motivo && bots[q].motivo() === 'ganancia') R.deixou[q]++;
      }
      return null;
    };
    while (R.fase !== 'fim' && R.turnos < limite) {
      const i = R.vez, bot = bots[i];
      const v = visao(P, i);
      // 1) da vez: pega a carta do lixo ou vai no monte
      let deLixo = false;
      if (R.fase === 'comprar' && podeLixo(P, i)) {
        const topo = R.lixo[R.lixo.length - 1];
        const bateCom = Regras.melhorBatida([...R.maos[i], topo], v.ctx, R.roleta, P.cfg, v.n, topo);
        deLixo = bot.pegaLixo(v, topo, bateCom);
      }
      if (!deLixo && R.pendente && tentarAtravessar(i)) break;
      if (comprar(P, i, deLixo ? 'lixo' : 'monte', rand) === null) break;
      // 2) com 10 cartas: bate, espera a de 10 ou descarta
      let x = null;
      const res = batidaDaVez(P, i);
      if (res) {
        let esperar = null;
        if (res.tam === 9 && !R.primeira) esperar = bot.ganancia(visao(P, i), R.maos[i], res, R.deLixo ? R.comprada : null);
        if (esperar === null && bot.bate()) { bater(P, i, res); break; }
        if (esperar !== null) { x = esperar; R.esperas[i]++; }
      }
      // pegou do lixo e não bateu: os outros podem bater atravessado com essa carta
      if (R.deLixo && R.pendente && tentarAtravessar(i)) break;
      if (x === null) x = bot.descarte(visao(P, i), R.maos[i], R.deLixo ? R.comprada : null);
      const r = descartar(P, i, x);
      if (r === 'recomprar') {
        if (tentarAtravessar(null)) break;
        // primeira jogada: a carta não serviu, compra outra
        if (comprar(P, i, 'monte', rand) === null) break;
        const res2 = batidaDaVez(P, i);
        if (res2 && bot.bate()) { bater(P, i, res2); break; }
        descartar(P, i, bot.descarte(visao(P, i), R.maos[i], null));
      }
    }
    if (R.fase !== 'fim') encerrarSemVencedor(P);
    return R.resultado;
  }

  return {
    MODOS, criarRand, embaralhar, criar, vivos, proximo, depoisDe, funcoes,
    novaRodada, contexto, podeLixo, comprar, descartar, naoRecomprar, passarVez,
    batidaDaVez, batidaAtravessada, ordemAtravessar, queimar, bater, encerrarSemVencedor,
    visao, venceCom, jogarRodadaBots,
  };
})();
if (typeof module === 'object') module.exports = Mesa;
