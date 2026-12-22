// Os bots da Caxeta, em três níveis. Todos pensam do mesmo jeito: juntam pares e jogos
// que estão se formando para fechar as três trincas (ou duas trincas e uma dobra), e
// descartam a carta que menos ajuda. O que muda é o capricho:
//  - Fácil: se distrai, descarta meio no chute e às vezes deixa passar a batida atravessada.
//  - Médio: joga certo para bater, sem pensar no que os outros fazem; a ganância dele é
//    mais irregular (às vezes arrisca demais, às vezes de menos).
//  - Difícil: conta as cartas que já foram para o lixo, evita jogar fora a carta que fecha
//    o jogo de alguém (olha o que cada um pegou, jogou fora ou deixou passar), corre atrás
//    de prêmio e da roleta quando a mão ajuda.
// Ganância: com a batida de 9 pronta, o médio e o difícil pesam se vale esperar a de 10
// (que vale o dobro): quantas cartas ainda trazem a de 10, a altura da rodada, o placar e,
// no difícil, quem anda pegando do lixo. No começo da rodada costuma valer esperar; no fim,
// bate de 9. Cada bot tem o seu temperamento: uns mais gananciosos, outros mais cautelosos.
const Bots = (() => {
  const { NT, JOKER, TRINCAS, DOBRAS, valorDe, naipeDe } = Regras;
  const { Buscador, contar } = Busca;
  const B = Busca.GERAL;

  const PERFIS = {
    // ganancia: faixa do temperamento sorteado para cada bot (1 = neutro);
    // confianca: quanto do risco da mesa ele enxerga (abaixo de 1, arrisca mais);
    // cacaDez: até que risco por volta ele monta para a de 10 (deixando a de 9 passar), e até que volta
    facil: { nome: 'Fácil', chute: 0.04, folga: 0.22, atravessa: 0.7, lixo: 0.8, bate: 0.95, contar: false, defende: false, premios: false, leitura: false, ganancia: null, confianca: 1, cacaDez: 0, voltasDez: 0, esperas: 1 },
    medio: { nome: 'Médio', chute: 0, folga: 0, atravessa: 0.92, lixo: 1, bate: 1, contar: false, defende: false, premios: false, leitura: false, ganancia: [0.6, 1.4], confianca: 0.85, cacaDez: 0.08, voltasDez: 2, esperas: 3 },
    dificil: { nome: 'Difícil', chute: 0, folga: 0, atravessa: 1, lixo: 1, bate: 1, contar: true, defende: 150, premios: true, leitura: true, ganancia: [0.85, 1.25], confianca: 0.7, cacaDez: 0.1, voltasDez: 4, esperas: 8 },
  };

  // Chance de um adversário bater numa volta da mesa, pela altura da rodada (medida em
  // milhares de rodadas). Com 3 ou mais na mesa cada um também bate atravessado com o
  // descarte dos outros, e a rodada anda bem mais rápido.
  const RISCO_VOLTA = {
    2: [0.005, 0.013, 0.028, 0.055, 0.075, 0.09, 0.1, 0.11, 0.12, 0.13],
    3: [0.008, 0.016, 0.045, 0.07, 0.09, 0.13, 0.14, 0.16],
    4: [0.008, 0.032, 0.07, 0.115, 0.13, 0.155, 0.16],
  };
  function riscoBase(n, volta) {
    const t = RISCO_VOLTA[Math.min(4, Math.max(2, n))];
    return t[Math.min(volta, t.length - 1)];
  }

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

  // Com a de 9 pronta: quantas cartas que ainda podem vir trazem a de 10 (as que esticam
  // um dos jogos para 4, mais os coringas, que entram em qualquer vaga).
  function outsDe10(mao9, v, perfil) {
    const { h, J } = contar(mao9);
    const vistos = perfil.contar ? v.vistos : null;
    B.avaliar(h, J, v.ctx, 2, 1, true);
    let w = pesoOuts(B, h, J, v.ctx, vistos);
    for (const c of v.ctx.coringas) w += restantes(c, h, v.ctx, vistos);
    return w;
  }

  // As 9 cartas já fecham a batida de 9?
  function pronta(mao9, ctx) {
    if (mao9.length !== 9) return false;
    const { h, J } = contar(mao9);
    return B.avaliar(h, J, ctx, 3, 0) === 0;
  }

  // Quanto vale bater de 9 agora, quanto valeria a de 10, e quanto eu perco se outro bater
  // antes, olhando o placar (quem sai, quem ganha a partida). null: não é hora de ganância.
  function valores(v, total9) {
    const u9 = total9;
    const u10 = v.base10 + (total9 - v.base9) * 1.5; // na de 10 os prêmios valem 50% a mais
    const aplicar = (q, total) => Regras.aplicarBatida(v.jogadores, v.meio, q, total, false);
    const a9 = aplicar(v.eu, u9);
    if (a9.campeao === v.eu) return null; // a de 9 já ganha a partida
    const a10 = aplicar(v.eu, u10);
    const saem = a => a.efeitos.filter(e => e.saiu).length;
    const U9 = u9 + 2 * v.base9 * saem(a9);
    let U10 = u10 + 2 * v.base9 * saem(a10);
    if (a10.campeao === v.eu) U10 *= 1.6;
    // se outro bater (de 9, o mais comum): na subida ele puxa do meio e passa na minha frente
    // (no mano a mano, o que ele ganha é o que eu perco); na descida tira direto de mim
    // Se a batida de qualquer um me tira do jogo (ou fecha a partida), não tem ganância: bate.
    let perda = 0, critico = false;
    const naFrente = v.meio > 0 ? v.base9 / Math.max(1, v.adversarios.length) : 0;
    for (const q of v.adversarios) {
      const a = aplicar(q, v.base9);
      if (a.efeitos[v.eu].saiu || a.campeao !== null) critico = true;
      perda = Math.max(perda, critico ? 8 * v.base9 : -a.efeitos[v.eu].delta + naFrente);
    }
    return critico ? null : { U9, U10, perda };
  }

  // Chance de alguém bater antes da minha próxima vez. Quem lê a mesa também pesa quem
  // anda pegando do lixo (está montando em volta dessas cartas).
  function riscoMesa(v, perfil) {
    let sem = 1;
    for (const q of v.adversarios) {
      let hz = riscoBase(v.n, v.voltaMesa) * perfil.confianca;
      if (perfil.leitura) hz *= 1 + 0.3 * (v.pegouLixo[q] || []).length;
      sem *= 1 - Math.min(0.5, hz);
    }
    return 1 - sem;
  }

  // Coração da ganância: dá para bater de 9 agora; vale deixar para mais uma volta, atrás da de 10?
  // Esperar ganha a diferença da de 10 se ela vier antes de alguém bater; perde a de 9 e
  // mais um pouco se alguém bater antes. `pronta`: as 9 cartas já fecham a de 9 (a espera não
  // custa a batida). Senão é a carta que fecha a de 9 passando: deixar passar só se a de 10
  // também estiver a uma carta, e aí, se ela não vier, ainda falta uma para a de 9.
  function compensaEsperar(v, mao9, total9, perfil, temperamento, pronta = true) {
    const val = valores(v, total9);
    if (!val) return false;
    if (!pronta) {
      const { h, J } = contar(mao9);
      if (B.avaliar(h, J, v.ctx, 2, 1) !== 1) return false;
    }
    const w = outsDe10(mao9, v, perfil);
    if (w <= 0) return false;
    const naoVistas = Math.max(20, v.naoVistas);
    const pc = Math.min(0.9, w / naoVistas);
    // numa volta: a minha compra e o descarte de cada um dos outros (que costumam guardar o que serve)
    const p = 1 - (1 - pc) * Math.pow(1 - 0.45 * pc, v.n - 1);
    const r = riscoMesa(v, perfil);
    const segue = pronta ? val.U9 : 0.65 * val.U9; // se a de 10 não vier: o que vale continuar
    return (1 - r) * (p * (val.U10 - segue) * temperamento + segue) - r * val.perda > val.U9;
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
    const d10 = B.avaliar(h, J, v.ctx, 2, 1, true);
    const w10 = pesoOuts(B, h, J, v.ctx, vistos);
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
  // `dez`: caçando a de 10, monta primeiro para ela, sem se afastar muito da de 9.
  function nota(a, mao9, x, v, perfil, dez = false) {
    let n;
    if (dez) n = -1000 * a.d10 - 350 * a.d9 + 2 * a.w10 + 0.5 * a.w9;
    else if (!perfil.contar) return -1000 * a.d9 + a.w9; // médio: falta menos, depois mais cartas que ajudam
    else n = -1000 * a.d9 - 25 * a.d10 + 2 * a.w9 + 0.8 * a.w10;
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

  // temperamento: 1 é neutro; acima disso, mais ganancioso. Sem valor, sorteia na faixa do nível.
  function criar(nivel, rand = Math.random, temperamento = null) {
    const perfil = PERFIS[nivel];
    const faixa = perfil.ganancia;
    const tempera = temperamento ?? (faixa ? faixa[0] + rand() * (faixa[1] - faixa[0]) : 1);

    // Ainda pode esperar a de 10? (o fácil só às vezes, no começo, e sem fazer conta)
    const podeEsperar = v => perfil.esperas > v.esperas;
    function querEsperar(v, mao9, total9, jaPronta = true) {
      if (!faixa) {
        if (!jaPronta || v.voltaMesa > 1 || rand() > 0.3) return false;
        const val = valores(v, total9);
        return !!val && val.perda <= 2 * v.base9;
      }
      // caçando a de 10: deixa a de 9 passar se a de 10 está perto (e a de 9 não tem prêmio gordo)
      if (total9 <= 1.5 * v.base9 && cacaDez(v)) {
        if (jaPronta) return true;
        const { h, J } = contar(mao9);
        if (B.avaliar(h, J, v.ctx, 2, 1) <= 2) return true;
      }
      // o médio erra a conta para mais ou para menos; o difícil é constante
      const t = tempera * (perfil.leitura ? 1 : 0.8 + 0.4 * rand());
      return compensaEsperar(v, mao9, total9, perfil, t, jaPronta);
    }
    // valor da batida de 9 que as 9 cartas já fecham
    const valor9 = (v, mao9) => {
      const r = Regras.calcularBatida(mao9, v.ctx, v.roleta, v.cfg, v.n);
      return r ? r.total : v.base9;
    };

    // Está caçando a de 10? No começo da rodada, com a mesa calma, o ganancioso monta para a
    // de 10 e deixa a de 9 passar. Quando a rodada esquenta (anda, alguém pega do lixo, o
    // placar aperta), volta a jogar para bater logo.
    function cacaDez(v) {
      if (!faixa || !podeEsperar(v) || v.voltaMesa >= perfil.voltasDez) return false;
      const val = valores(v, v.base9);
      if (!val || val.perda > 2 * v.base9) return false;
      return riscoMesa(v, perfil) < perfil.cacaDez * tempera;
    }

    // Escolhe o descarte de uma mão de 10 cartas.
    function descarte(v, mao10, proibida) {
      const cand = candidatas(mao10, v.ctx, proibida);
      if (rand() < perfil.chute) return sortear(cand, rand);
      const dez = cacaDez(v);
      const notas = cand.map(x => {
        const m9 = tirar(mao10, x);
        return nota(avaliarMao(m9, v, perfil), m9, x, v, perfil, dez);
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
      if (bateCom) {
        if (bateCom.tam === 10 || bateCom.ganhaPartida) return rand() < perfil.bate;
        // já está com a de 9 pronta, esperando a de 10: a carta do lixo só troca uma pela outra.
        // Se ainda vale esperar, vai no monte (que pode trazer a de 10); se vai bater, pega e bate
        // na hora, sem dar chance de alguém bater atravessado com ela.
        if (podeEsperar(v) && pronta(v.mao, v.ctx)) {
          const atual = valor9(v, v.mao);
          if (bateCom.total > atual) return true;
          return !querEsperar(v, v.mao, atual);
        }
        return rand() < perfil.bate;
      }
      if (c === JOKER || v.ctx.coringa[c]) return rand() < Math.max(perfil.lixo, 0.8);
      if (rand() > perfil.lixo) return false;
      const dez = cacaDez(v);
      const agora = avaliarMao(v.mao, v, perfil);
      const com = [...v.mao, c];
      let melhor = -Infinity, melhorA = null;
      for (const x of candidatas(com, v.ctx, c)) {
        const m9 = tirar(com, x);
        const a = avaliarMao(m9, v, perfil);
        const n = nota(a, m9, x, v, perfil, dez);
        if (n > melhor) { melhor = n; melhorA = a; }
      }
      if (!melhorA) return false;
      if (dez) return melhorA.d10 < agora.d10 || (melhorA.d10 === agora.d10 && melhorA.d9 < agora.d9);
      const melhorD9 = melhorA.d9;
      if (melhorD9 < agora.d9) return true;
      // o difícil também pega para abrir caminho para a batida de 10, no começo da rodada
      return perfil.contar && melhorD9 === agora.d9 && v.voltaMesa <= 3 && melhor > nota(agora, v.mao, undefined, v, perfil) + 25;
    }

    // Com a batida de 9 na mão (e sem a de 10): bate agora ou espera a de 10?
    // Devolve null para bater, ou a carta a descartar para esperar.
    function ganancia(v, mao10, r9, proibida) {
      if (!podeEsperar(v) || r9.ganhaPartida) return null;
      // a mão de 9 que continua pronta e tem mais cartas que trazem a de 10
      let melhor = null;
      for (const x of candidatas(mao10, v.ctx, proibida)) {
        const m9 = tirar(mao10, x);
        if (!pronta(m9, v.ctx)) continue;
        const w = outsDe10(m9, v, perfil);
        if (!melhor || w > melhor.w) melhor = { x, m9, w };
      }
      if (!melhor) return null;
      return querEsperar(v, melhor.m9, r9.total) ? melhor.x : null;
    }

    // Carta descartada por outro jogador que fecha a batida: bate atravessado?
    // Quem já está com a de 9 pronta, esperando a de 10, só bate de 9 se não valer mais esperar.
    // Quem ainda não estava pronto pode deixar passar no começo da rodada, se a de 10 também
    // estiver a uma carta.
    let motivo = null; // por que deixou a última atravessada passar: 'ganancia' ou 'distraido'
    function atravessa(v, res) {
      motivo = null;
      if (rand() > perfil.atravessa) { motivo = 'distraido'; return false; }
      if (res.tam === 10 || res.ganhaPartida || !v || !podeEsperar(v)) return true;
      if (querEsperar(v, v.mao, res.total, pronta(v.mao, v.ctx))) { motivo = 'ganancia'; return false; }
      return true;
    }

    return {
      nivel, perfil, temperamento: tempera,
      descarte, pegaLixo, ganancia, atravessa,
      motivo: () => motivo,
      bate: () => rand() < perfil.bate,
    };
  }

  return { PERFIS, criar, encosta, pronta, outsDe10 };
})();
if (typeof module === 'object') module.exports = Bots;
