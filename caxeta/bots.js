// Os bots da Caxeta, em três níveis. Todos pensam do mesmo jeito: juntam pares e jogos
// que estão se formando para fechar as três trincas (ou duas trincas e uma dobra), e
// descartam a carta que menos ajuda. O que muda é o capricho:
//  - Fácil: se distrai, descarta meio no chute e às vezes deixa passar a batida atravessada.
//  - Médio: joga certo para bater o quanto antes, sem pensar no que os outros fazem.
//  - Difícil: conta as cartas que já foram para o lixo, evita jogar fora a carta que fecha
//    o jogo de alguém (olha o que cada um pegou, jogou fora ou deixou passar), corre atrás
//    de prêmio e da roleta quando a mão ajuda, e tem ganância: com a batida de 9 pronta,
//    calcula se vale esperar a de 10 (que vale o dobro).
const Bots = (() => {
  const { NT, JOKER, TRINCAS, DOBRAS, valorDe, naipeDe } = Regras;
  const { Buscador, contar } = Busca;
  const B = Busca.GERAL;

  const PERFIS = {
    // (medido em milhares de partidas: o fácil ganha ~1 em 5 do médio no mano a mano;
    // o difícil ganha ~55% do médio no mano a mano e ~30% numa mesa com 3 médios)
    facil: { nome: 'Fácil', chute: 0.04, folga: 0.22, atravessa: 0.7, lixo: 0.8, bate: 0.95, contar: false, defende: false, premios: false, aversao: Infinity, esperas: 0 },
    medio: { nome: 'Médio', chute: 0, folga: 0, atravessa: 0.92, lixo: 1, bate: 1, contar: false, defende: false, premios: false, aversao: 1.3, esperas: 1 },
    dificil: { nome: 'Difícil', chute: 0, folga: 0, atravessa: 1, lixo: 1, bate: 1, contar: true, defende: 150, premios: true, aversao: 1, esperas: 3 },
  };

  // Buscadores só com sequências de uma cor / de uma pinta (para os prêmios Cor única e Uma pinta só).
  const seqDe = (lista, naipes) => lista.filter(j => j.seq && naipes.includes(j.naipe));
  const POR_COR = [0, 1].map(c => new Buscador(seqDe(TRINCAS, [c, c + 2]), seqDe(DOBRAS, [c, c + 2])));
  const POR_PINTA = [0, 1, 2, 3].map(n => new Buscador(seqDe(TRINCAS, [n]), seqDe(DOBRAS, [n])));

  // Quantas cópias de cada carta ainda podem aparecer, para quem olha a mesa (sem a própria mão).
  function restantes(t, h, ctx, vistos) {
    if (t === JOKER) return Math.max(0, 4 - (h.J ?? 0) - (vistos ? vistos[JOKER] : 0));
    return Math.max(0, 2 - h[t] - (t === ctx.vira ? 1 : 0) - (vistos ? vistos[t] : 0));
  }

  // Peso das cartas que ajudam, depois de uma avaliação com outs no buscador b.
  function pesoOuts(b, h, J, ctx, vistos) {
    let w = 0;
    for (let t = 0; t < NT; t++) {
      if (ctx.coringa[t]) continue;
      if (b.outs[t] || (b.aberto && b.validos[t])) w += restantes(t, h, ctx, vistos);
    }
    if (b.outs[ctx.jt1] || b.outs[ctx.jt2] || b.aberto) w += Math.max(0, 4 - J - (vistos ? vistos[JOKER] : 0));
    return w;
  }

  // Coringas que ainda podem vir (sempre ajudam).
  function coringasRestantes(h, J, ctx, vistos) {
    let w = Math.max(0, 4 - J - (vistos ? vistos[JOKER] : 0));
    for (const c of ctx.coringas) w += restantes(c, h, ctx, vistos);
    return w;
  }

  const sortear = (l, rand) => l[Math.floor(rand() * l.length)];

  // Cartas que o jogador pode descartar (coringa e Joker só se não houver outra).
  function candidatas(mao, ctx, proibida) {
    const l = [...new Set(mao.filter(c => c !== proibida && c !== JOKER && !ctx.coringa[c]))];
    if (l.length) return l;
    return [...new Set(mao.filter(c => c !== proibida))];
  }

  function tirar(mao, c) { const m = mao.slice(); m.splice(m.indexOf(c), 1); return m; }

  // A carta x encosta nas cartas da lista (mesmo valor, ou mesma pinta a até 2 de distância)?
  function encosta(x, lista) {
    if (x === JOKER) return false;
    const vx = valorDe(x), nx = naipeDe(x);
    return lista.some(c => {
      if (c === JOKER) return false;
      const v = valorDe(c), n = naipeDe(c);
      if (v === vx) return true;
      if (n !== nx) return false;
      const d = Math.abs(v - vx);
      return d <= 2 || d >= 11; // o Ás encosta no Q e no K
    });
  }

  // Avalia uma mão de 9 cartas para o perfil: quanto falta e o quanto ela tem para onde crescer.
  function avaliarMao(mao9, v, perfil) {
    const { h, J } = contar(mao9);
    const vistos = perfil.contar ? v.vistos : null;
    const d9 = B.avaliar(h, J, v.ctx, 3, 0, true);
    const w9 = pesoOuts(B, h, J, v.ctx, vistos);
    let d10 = 99, w10 = 0;
    if (perfil.contar) {
      d10 = B.avaliar(h, J, v.ctx, 2, 1, true);
      w10 = pesoOuts(B, h, J, v.ctx, vistos);
    }
    return { d9, w9, d10, w10, h, J };
  }

  // Pontos extras que o difícil enxerga numa mão: prêmios de sequência e trincas da roleta.
  function potencial(a, mao9, v) {
    let p = 0;
    const premiada = v.cfg.premios.cor_unica.ativo || v.cfg.premios.uma_pinta.ativo;
    if (premiada) {
      if (v.cfg.premios.cor_unica.ativo && Math.min(...POR_COR.map(b => b.avaliar(a.h, a.J, v.ctx, 3, 0))) <= a.d9) p += 10;
      if (v.cfg.premios.uma_pinta.ativo && Math.min(...POR_PINTA.map(b => b.avaliar(a.h, a.J, v.ctx, 3, 0))) <= a.d9) p += 14;
    }
    for (const id of v.roleta.trincas) {
      const j = Regras.JOGOS[id];
      const tem = j.slots.filter(s => mao9.includes(s)).length;
      if (tem >= 2) p += tem === 3 ? 8 : 3;
    }
    return p;
  }

  // Nota de uma mão de 9 cartas (quanto maior, melhor) para escolher o descarte.
  function nota(a, mao9, x, v, perfil) {
    if (!perfil.contar) return -1000 * a.d9 + a.w9; // médio: falta menos, depois mais cartas que ajudam
    let n = -1000 * a.d9 - 25 * a.d10 + 2 * a.w9 + 0.8 * a.w10;
    if (perfil.premios) n += potencial(a, mao9, v);
    if (perfil.defende && x !== undefined) n -= perfil.defende * perigo(x, v);
    return n;
  }

  // Chance de a carta x, jogada no lixo, fechar a batida de alguém (atravessado ou na vez dele).
  // Pesa o que cada um pegou do lixo (está montando em volta disso), o que ele jogou fora ou
  // deixou passar (não serve para ele) e a altura da rodada (no fim todo mundo está perto).
  function perigo(x, v) {
    if (x === JOKER || v.ctx.coringa[x]) return 1;
    let semNinguem = 1;
    for (const q of v.adversarios) {
      let p = 0.05 * (1 + 0.35 * v.voltaMesa);
      if (encosta(x, v.pegouLixo[q] || [])) p *= 3;
      if ((v.descartou[q] || []).includes(x) || (v.recusou[q] || []).includes(x)) p *= 0.15;
      else if ((v.descartou[q] || []).some(c => c !== JOKER && valorDe(c) === valorDe(x))) p *= 0.6;
      if (q === v.proximo) p *= 1.3;
      semNinguem *= 1 - Math.min(0.6, p);
    }
    return 1 - semNinguem;
  }

  function criar(nivel, rand = Math.random) {
    const perfil = PERFIS[nivel];

    // Escolhe o descarte de uma mão de 10 cartas.
    function descarte(v, mao10, proibida) {
      const cand = candidatas(mao10, v.ctx, proibida);
      if (rand() < perfil.chute) return sortear(cand, rand);
      const notas = cand.map(x => {
        const m9 = tirar(mao10, x);
        return nota(avaliarMao(m9, v, perfil), m9, x, v, perfil);
      });
      const max = Math.max(...notas);
      let melhores = cand.filter((_, i) => notas[i] === max);
      if (perfil.folga && rand() < perfil.folga) {
        // o fácil às vezes se contenta com uma carta que deixa a mão um pouco pior
        const quase = cand.filter((_, i) => notas[i] < max && notas[i] >= max - 1000);
        if (quase.length) melhores = quase;
      }
      return sortear(melhores, rand);
    }

    // Da vez: pega a carta de cima do lixo? `bateCom` é a batida que dá com ela, se der.
    function pegaLixo(v, c, bateCom) {
      if (bateCom) return rand() < perfil.bate;
      if (c === JOKER || v.ctx.coringa[c]) return rand() < Math.max(perfil.lixo, 0.8);
      if (rand() > perfil.lixo) return false;
      const agora = avaliarMao(v.mao, v, perfil);
      const com = [...v.mao, c];
      let melhor = -Infinity, melhorD9 = 99;
      for (const x of candidatas(com, v.ctx, c)) {
        const m9 = tirar(com, x);
        const a = avaliarMao(m9, v, perfil);
        const n = nota(a, m9, x, v, perfil);
        if (n > melhor) { melhor = n; melhorD9 = a.d9; }
      }
      if (melhorD9 < agora.d9) return true;
      // o difícil também pega para abrir caminho para a batida de 10, no começo da rodada
      return perfil.contar && melhorD9 === agora.d9 && v.voltaMesa <= 3 && melhor > nota(agora, v.mao, undefined, v, perfil) + 25;
    }

    // Com a batida de 9 na mão (e sem a de 10): bate agora ou espera a de 10?
    // Devolve null para bater, ou a carta a descartar para esperar.
    function ganancia(v, mao10, r9, proibida) {
      if (perfil.esperas <= v.esperas || r9.ganhaPartida) return null;
      if (v.venceCom9) return null;
      // as mãos de 9 que continuam prontas, e quantas cartas trariam a de 10
      let melhor = null;
      for (const x of candidatas(mao10, v.ctx, proibida)) {
        const m9 = tirar(mao10, x);
        const { h, J } = contar(m9);
        if (B.avaliar(h, J, v.ctx, 3, 0) !== 0) continue;
        B.avaliar(h, J, v.ctx, 2, 1, true);
        const w = pesoOuts(B, h, J, v.ctx, perfil.contar ? v.vistos : null) + coringasRestantes(h, J, v.ctx, perfil.contar ? v.vistos : null);
        if (!melhor || w > melhor.w) melhor = { x, w };
      }
      if (!melhor) return null;
      const naoVistas = Math.max(20, v.naoVistas);
      const pCompra = Math.min(0.9, melhor.w / naoVistas);
      // numa volta: a minha compra e os descartes dos outros (que costumam guardar o que serve)
      const p = 1 - (1 - pCompra) * Math.pow(1 - 0.55 * pCompra, v.n - 1);
      // chance de alguém bater antes, pela altura da rodada e por quem anda pegando do lixo
      let semNinguem = 1;
      for (const q of v.adversarios) {
        const pegou = (v.pegouLixo[q] || []).length;
        const hz = Math.min(0.5, 0.009 * v.n * (v.voltaMesa + 1) * (1 + 0.5 * pegou));
        semNinguem *= 1 - hz;
      }
      const r = 1 - semNinguem;
      const v9 = r9.total, v10 = v.base10 + (r9.total - v.base9) * 1.5;
      const esperar = (1 - r) * (p * v10 + (1 - p) * v9) > v9 * perfil.aversao;
      return esperar ? melhor.x : null;
    }

    return {
      nivel, perfil,
      descarte, pegaLixo, ganancia,
      // carta descartada por outro jogador que fecha a batida: bate atravessado?
      atravessa: () => rand() < perfil.atravessa,
      bate: () => rand() < perfil.bate,
    };
  }

  return { PERFIS, criar, encosta };
})();
if (typeof module === 'object') module.exports = Bots;
