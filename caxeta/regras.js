// Regras da Caxeta: cartas, vira e coringas, jogos (trinca e dobra), arrumação da batida,
// prêmios, roleta e pontos (subida e descida). Vem do app de placar da Caxeta, com as
// mesmas regras e os mesmos valores.
const Regras = (() => {
  // ---------- Cartas ----------
  // tipo = (valor - 1) * 4 + naipe, com valor 1..13 (A = 1, J = 11, Q = 12, K = 13). Joker = 52.
  const NAIPES = ['♠', '♥', '♣', '♦'];
  const NOMES_NAIPES = ['Espadas', 'Copas', 'Paus', 'Ouros'];
  const VALORES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const NOMES_VALORES = ['Ás', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez', 'Valete', 'Dama', 'Rei'];
  const JOKER = 52, NT = 52;

  const tipo = (valor, naipe) => (valor - 1) * 4 + naipe;
  const valorDe = c => (c >> 2) + 1;
  const naipeDe = c => c & 3;
  const ehVermelho = naipe => naipe % 2 === 1;
  const valorPos = p => (p === 14 ? 1 : p); // posição 14 = Ás depois do K
  const nomeCarta = c => (c === JOKER ? 'Joker' : VALORES[valorDe(c) - 1] + NAIPES[naipeDe(c)]);
  const nomeLongo = c => (c === JOKER ? 'Joker' : `${NOMES_VALORES[valorDe(c) - 1]} de ${NOMES_NAIPES[naipeDe(c)]}`);

  function carta(txt) {
    if (txt === 'Jk' || txt === 'Joker') return JOKER;
    const naipe = NAIPES.indexOf(txt.slice(-1));
    const valor = VALORES.indexOf(txt.slice(0, -1)) + 1;
    if (naipe < 0 || valor < 1) throw new Error('carta inválida: ' + txt);
    return tipo(valor, naipe);
  }
  const cartas = txt => txt.trim().split(/\s+/).map(carta);

  // Os dois baralhos com os Jokers: 108 cartas.
  function baralho() {
    const b = [];
    for (let t = 0; t < NT; t++) b.push(t, t);
    b.push(JOKER, JOKER, JOKER, JOKER);
    return b;
  }

  // Coringas da rodada: as cartas de valor seguinte ao da vira, na cor da vira (2 tipos,
  // 2 cópias de cada), mais o espelho (a outra cópia da vira). O Joker vale uma das cartas
  // do coringa (valor seguinte, na cor da vira).
  function contextoDaVira(vira) {
    const v = valorDe(vira);
    const cor = naipeDe(vira) & 1;
    const valorCoringa = v === 13 ? 1 : v + 1;
    const jt1 = tipo(valorCoringa, cor), jt2 = tipo(valorCoringa, cor + 2);
    const coringa = new Uint8Array(NT + 1);
    coringa[jt1] = 1; coringa[jt2] = 1; coringa[vira] = 1;
    return {
      vira, valorCoringa, jt1, jt2,
      jokerVale: [jt1, jt2],
      coringas: [jt1, jt2, vira],
      coringa, // coringa[c] = 1 se a carta é coringa (o Joker não entra aqui)
      ehCoringa: c => c !== JOKER && coringa[c] === 1,
    };
  }

  // ---------- Jogos ----------
  // Todos os jogos possíveis: trincas (3 cartas) e dobras (4 cartas).
  function criarJogos() {
    const lista = [];
    for (let n = 0; n < 4; n++) {
      for (let p = 1; p <= 12; p++)
        lista.push({ tam: 3, slots: [0, 1, 2].map(i => tipo(valorPos(p + i), n)), seq: true, naipe: n, pos: p, valor: 0 });
      for (let p = 1; p <= 11; p++)
        lista.push({ tam: 4, slots: [0, 1, 2, 3].map(i => tipo(valorPos(p + i), n)), seq: true, naipe: n, pos: p, valor: 0 });
    }
    for (let v = 1; v <= 13; v++) {
      for (let fora = 0; fora < 4; fora++) {
        const tres = [0, 1, 2, 3].filter(n => n !== fora);
        lista.push({ tam: 3, slots: tres.map(n => tipo(v, n)), seq: false, naipe: -1, pos: 0, valor: v });
        for (const rep of tres)
          lista.push({ tam: 4, slots: [...tres.map(n => tipo(v, n)), tipo(v, rep)], seq: false, naipe: -1, pos: 0, valor: v });
      }
    }
    return lista.map((j, id) => ({ ...j, id }));
  }
  const JOGOS = criarJogos();
  const TRINCAS = JOGOS.filter(j => j.tam === 3);
  const DOBRAS = JOGOS.filter(j => j.tam === 4);
  const TRINCAS_POR_CARTA = Array.from({ length: NT }, (_, t) => TRINCAS.filter(j => j.slots.includes(t)));
  const DOBRAS_POR_CARTA = Array.from({ length: NT }, (_, t) => DOBRAS.filter(j => j.slots.includes(t)));

  // ---------- Arrumação da batida ----------
  // Uma forma de arrumar a mão em jogos (2 trincas + dobra na de 10, 3 trincas na de 9).
  // Os coringas e o Joker preenchem as vagas que faltam.
  function separar(mao, ctx) {
    const naturais = new Int8Array(NT);
    const coringa = new Map(ctx.coringas.map(c => [c, 0]));
    let jokers = 0, totalNaturais = 0, totalCoringas = 0;
    for (const c of mao) {
      if (c === JOKER) jokers++;
      else if (ctx.ehCoringa(c)) { coringa.set(c, coringa.get(c) + 1); totalCoringas++; }
      else { naturais[c]++; totalNaturais++; }
    }
    return { naturais, totalNaturais, coringa, totalCoringas, jokers };
  }

  function demanda(jogos) {
    const d = new Map();
    for (const j of jogos) for (const s of j.slots) d.set(s, (d.get(s) ?? 0) + 1);
    return d;
  }

  // Quantos coringas/Jokers ficam no lugar de outra carta (o mínimo possível), ou -1 se não fecha.
  // Coringa no lugar dele mesmo não conta. O Joker sempre conta e só entra no lugar da carta do coringa.
  function substitutosNecessarios(jogos, m, ctx) {
    const d = demanda(jogos);
    const [jt1, jt2] = ctx.jokerVale;
    const d1 = d.get(jt1) ?? 0, d2 = d.get(jt2) ?? 0;
    if (m.jokers > d1 + d2) return -1;
    const w1 = m.coringa.get(jt1), w2 = m.coringa.get(jt2), wv = m.coringa.get(ctx.vira);
    const proprioJt = Math.min(Math.min(w1, d1) + Math.min(w2, d2), d1 + d2 - m.jokers);
    const proprioVira = Math.min(wv, d.get(ctx.vira) ?? 0);
    return m.jokers + m.totalCoringas - proprioJt - proprioVira;
  }

  const chave = jogos => jogos.map(j => j.id).sort((a, b) => a - b).join(',');

  // Todas as formas válidas de arrumar a mão (9 ou 10 cartas).
  function arranjosPossiveis(mao, ctx) {
    const tam = mao.length;
    if (tam !== 9 && tam !== 10) return [];
    const m = separar(mao, ctx);
    const flex = m.totalCoringas + m.jokers;
    const h = Int8Array.from(m.naturais);
    const achados = new Map();
    const escolhidos = [];

    const folha = () => {
      const k = chave(escolhidos);
      if (achados.has(k)) return;
      const subs = substitutosNecessarios(escolhidos, m, ctx);
      if (subs >= 0) achados.set(k, { jogos: [...escolhidos].sort((a, b) => a.tam - b.tam), substitutos: subs });
    };

    // sem cartas comuns sobrando: os jogos que faltam são feitos só com coringa/Joker
    const livres = (restTri, restDob, vagasAbertas, minTri, minDob) => {
      if (restTri === 0 && restDob === 0) { if (vagasAbertas === flex) folha(); return; }
      if (vagasAbertas + 3 * restTri + 4 * restDob > flex) return;
      if (restDob > 0) {
        for (let i = minDob; i < DOBRAS.length; i++) {
          escolhidos.push(DOBRAS[i]);
          livres(restTri, restDob - 1, vagasAbertas + 4, minTri, i);
          escolhidos.pop();
        }
        return;
      }
      for (let i = minTri; i < TRINCAS.length; i++) {
        escolhidos.push(TRINCAS[i]);
        livres(restTri - 1, restDob, vagasAbertas + 3, i, minDob);
        escolhidos.pop();
      }
    };

    // vagasAbertas: vagas dos jogos escolhidos que ainda vão precisar de coringa/Joker
    const rec = (restTri, restDob, vagasAbertas) => {
      if (vagasAbertas > flex) return;
      let t = 0;
      while (t < NT && h[t] === 0) t++;
      if (t === NT) { livres(restTri, restDob, vagasAbertas, 0, 0); return; }
      const opcoes = [];
      if (restDob > 0) opcoes.push(...DOBRAS_POR_CARTA[t]);
      if (restTri > 0) opcoes.push(...TRINCAS_POR_CARTA[t]);
      for (const j of opcoes) {
        const usados = [];
        for (const s of j.slots) if (h[s] > 0) { h[s]--; usados.push(s); }
        escolhidos.push(j);
        rec(restTri - (j.tam === 3 ? 1 : 0), restDob - (j.tam === 4 ? 1 : 0), vagasAbertas + j.tam - usados.length);
        escolhidos.pop();
        for (const s of usados) h[s]++;
      }
    };

    rec(tam === 9 ? 3 : 2, tam === 9 ? 0 : 1, 0);
    return [...achados.values()];
  }

  // Distribui as cartas da mão nas vagas do arranjo (cartas comuns primeiro, nos jogos de
  // "prioridade" antes, para uma trinca da roleta ficar com as cartas naturais quando dá).
  function preencher(arr, mao, ctx, prioridade = []) {
    const m = separar(mao, ctx);
    const ordem = arr.jogos.map((_, i) => i).sort((a, b) => {
      const pa = prioridade.includes(arr.jogos[a].id) ? 0 : 1;
      const pb = prioridade.includes(arr.jogos[b].id) ? 0 : 1;
      return pa - pb || a - b;
    });
    const vagas = arr.jogos.map(j => j.slots.map(() => null));
    const h = Int8Array.from(m.naturais);
    const w = new Map(m.coringa);
    let jokers = m.jokers;
    const [jt1, jt2] = ctx.jokerVale;

    // 1) cartas comuns no próprio lugar
    for (const i of ordem) arr.jogos[i].slots.forEach((s, k) => {
      if (h[s] > 0) { h[s]--; vagas[i][k] = { representa: s, carta: s, substituta: false }; }
    });
    // 2) reserva vagas da carta do coringa para os Jokers, deixando o resto para o coringa ficar no próprio lugar
    const abertasJt = [];
    for (const i of ordem) arr.jogos[i].slots.forEach((s, k) => { if (!vagas[i][k] && (s === jt1 || s === jt2)) abertasJt.push([i, k]); });
    const jtProprios = abertasJt.filter(([i, k]) => (w.get(arr.jogos[i].slots[k]) ?? 0) > 0);
    const reservaJoker = new Set();
    const porPreferencia = [...abertasJt.filter(v => !jtProprios.includes(v)), ...jtProprios.slice().reverse()];
    for (const [i, k] of porPreferencia) { if (reservaJoker.size >= jokers) break; reservaJoker.add(`${i},${k}`); }
    // 3) coringas no próprio lugar
    for (const i of ordem) arr.jogos[i].slots.forEach((s, k) => {
      if (vagas[i][k] || reservaJoker.has(`${i},${k}`)) return;
      if ((w.get(s) ?? 0) > 0) { w.set(s, w.get(s) - 1); vagas[i][k] = { representa: s, carta: s, substituta: false }; }
    });
    // 4) Jokers nas vagas reservadas
    for (const pos of reservaJoker) {
      const [i, k] = pos.split(',').map(Number);
      vagas[i][k] = { representa: arr.jogos[i].slots[k], carta: JOKER, substituta: true };
      jokers--;
    }
    // 5) o resto dos coringas onde faltar carta
    const sobra = [];
    for (const [c, n] of w) for (let x = 0; x < n; x++) sobra.push(c);
    for (const i of ordem) arr.jogos[i].slots.forEach((s, k) => {
      if (!vagas[i][k]) vagas[i][k] = { representa: s, carta: sobra.pop() ?? JOKER, substituta: true };
    });
    return vagas;
  }

  // ---------- Prêmios ----------
  const NIVEIS = {
    bronze: { nome: 'Bronze', cor: '#d08c4f' },
    prata: { nome: 'Prata', cor: '#c3ccd8' },
    ouro: { nome: 'Ouro', cor: '#f2c14e' },
    diamante: { nome: 'Diamante', cor: '#7dd3fc' },
    lenda: { nome: 'Lenda', cor: '#c084fc' },
  };

  // Valores para uma mesa de 4; na batida de 10 o prêmio vale 50% a mais.
  const PREMIOS = [
    { id: 'cor_unica', nome: 'Cor única', nivel: 'bronze', pontos9: 10, pontos10: 15,
      descricao: 'A batida inteira em sequências de uma cor só: só vermelhas (♥ ♦) ou só pretas (♠ ♣).',
      exemplo: '2♥ 3♥ 4♥ 7♦ 8♦ 9♦ J♥ Q♥ K♥', contidoEm: ['uma_pinta', 'escada', 'escadao'] },
    { id: 'figuras', nome: 'Figuras', nivel: 'bronze', pontos9: 10, pontos10: 15,
      descricao: 'A batida inteira só com J, Q, K e Ás.',
      exemplo: 'J♥ Q♥ K♥ A♠ A♣ A♦ Q♦ K♦ A♦', contidoEm: [] },
    { id: 'escada_colorida', nome: 'Escada colorida', nivel: 'prata', pontos9: 20, pontos10: 30,
      descricao: '9 valores seguidos (10 na batida de 10), em sequências de qualquer pinta.',
      exemplo: '3♥ 4♥ 5♥ 6♠ 7♠ 8♠ 9♦ 10♦ J♦', contidoEm: ['escadao_colorido', 'escada', 'escadao'] },
    { id: 'uma_pinta', nome: 'Uma pinta só', nivel: 'prata', pontos9: 20, pontos10: 30,
      descricao: 'A batida inteira em sequências da mesma pinta.',
      exemplo: '2♣ 3♣ 4♣ 7♣ 8♣ 9♣ J♣ Q♣ K♣', contidoEm: ['escada', 'escadao'] },
    { id: 'gemeas', nome: 'Gêmeas', nivel: 'ouro', pontos9: 30, pontos10: 45,
      descricao: 'Dois jogos idênticos, carta por carta (só dá porque são dois baralhos).',
      exemplo: '7♣ 8♣ 9♣ 7♣ 8♣ 9♣ 5♠ 5♥ 5♦', contidoEm: [] },
    { id: 'escadao_colorido', nome: 'Escadão colorido', nivel: 'ouro', pontos9: 30, pontos10: 45,
      descricao: 'Do Ás até o 9 (até o 10 na batida de 10), com as pintas misturadas.',
      exemplo: 'A♥ 2♥ 3♥ 4♠ 5♠ 6♠ 7♦ 8♦ 9♦', contidoEm: ['escadao'] },
    { id: 'bandeira', nome: 'Bandeira', nivel: 'diamante', pontos9: 40, pontos10: null,
      descricao: 'Três sequências com os mesmos valores, em três pintas diferentes (só na batida de 9).',
      exemplo: '4♥ 5♥ 6♥ 4♠ 5♠ 6♠ 4♦ 5♦ 6♦', contidoEm: [] },
    { id: 'escada', nome: 'Escada', nivel: 'diamante', pontos9: 40, pontos10: 60,
      descricao: '9 cartas seguidas da mesma pinta (10 na batida de 10).',
      exemplo: '3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠ 10♠ J♠', contidoEm: ['escadao'] },
    { id: 'escadao', nome: 'Escadão', nivel: 'lenda', pontos9: 60, pontos10: null, ganha10: true,
      descricao: 'Do Ás até o 9 da mesma pinta. Na batida de 10 (do Ás até o 10), ganha a partida na hora.',
      exemplo: 'A♠ 2♠ 3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠', contidoEm: [] },
  ];
  const PREMIO = Object.fromEntries(PREMIOS.map(p => [p.id, p]));

  const CONFIG_PADRAO = {
    meio: 100,
    base9: 10,
    base10: 20,
    desconto: 5, // pontos tirados de cada prêmio por coringa/Joker usado no lugar de outra carta
    ajusteMesa: true,
    premios: Object.fromEntries(PREMIOS.map(p => [p.id, { ativo: true, pontos9: p.pontos9, pontos10: p.pontos10 ?? 0 }])),
    roleta: { ativa: true, trincas: 3, pontosTrinca: 10, quadra: true, pontosQuadra: 20 },
  };

  // Quanto mais gente na mesa, mais difícil completar um prêmio antes de alguém bater.
  const MULTIPLICADOR_MESA = { 2: 0.5, 3: 0.75, 4: 1, 5: 1.15, 6: 1.35, 7: 1.45, 8: 1.5 };
  const multiplicador = (cfg, jogadores) => (cfg.ajusteMesa ? (MULTIPLICADOR_MESA[jogadores] ?? 1) : 1);
  const arred5 = x => Math.round(x / 5) * 5;
  const valorPremio = (cfg, id, jogadores, tam) =>
    arred5((tam === 10 ? cfg.premios[id].pontos10 : cfg.premios[id].pontos9) * multiplicador(cfg, jogadores));

  // ---------- Roleta ----------
  // Bônus da rodada: trincas e uma quadra exatas, que só valem feitas sem coringa.
  // É sorteada depois da vira e nunca usa as cartas que são coringa na rodada.
  function sortearRoleta(cfg, ctx, rand = Math.random) {
    if (!cfg.roleta.ativa) return { trincas: [], quadra: null };
    const semCoringa = j => j.slots.every(s => !ctx.ehCoringa(s));
    const trincas = TRINCAS.filter(semCoringa);
    const ids = new Set();
    while (ids.size < Math.min(cfg.roleta.trincas, trincas.length)) ids.add(trincas[Math.floor(rand() * trincas.length)].id);
    let quadra = null;
    if (cfg.roleta.quadra) {
      // metade das vezes sequência de 4, metade quadra de iguais
      const seq = rand() < 0.5;
      const lista = DOBRAS.filter(d => d.seq === seq && semCoringa(d));
      quadra = lista[Math.floor(rand() * lista.length)].id;
    }
    return { trincas: [...ids], quadra };
  }

  // ---------- Prêmios de um arranjo ----------
  function premiosFixos(jogos, tam) {
    const achados = [];
    if (jogos.every(j => j.seq)) {
      const naipes = new Set(jogos.map(j => j.naipe));
      const umaPinta = naipes.size === 1;
      const cores = new Set(jogos.map(j => j.naipe & 1));
      if (cores.size === 1) achados.push('cor_unica');
      if (umaPinta) achados.push('uma_pinta');
      const ord = [...jogos].sort((a, b) => a.pos - b.pos);
      const seguidas = ord.every((j, i) => i === 0 || j.pos === ord[i - 1].pos + ord[i - 1].tam);
      if (seguidas) {
        achados.push('escada_colorida');
        if (ord[0].pos === 1) achados.push('escadao_colorido');
        if (umaPinta) achados.push('escada');
        if (umaPinta && ord[0].pos === 1) achados.push('escadao');
      }
      if (tam === 9 && naipes.size === 3 && jogos.every(j => j.pos === jogos[0].pos)) achados.push('bandeira');
    }
    if (jogos.every(j => j.slots.every(s => [1, 11, 12, 13].includes(valorDe(s))))) achados.push('figuras');
    if (jogos.some((j, i) => jogos.some((k, x) => x > i && k.id === j.id))) achados.push('gemeas');
    // quando um prêmio está dentro de outro que também saiu, vale só o maior
    return achados.filter(p => !PREMIO[p].contidoEm.some(q => achados.includes(q)));
  }

  // o jogo dá para ser montado só com cartas naturais da mão (coringa no próprio lugar vale)?
  function natural(j, mao) {
    const precisa = new Map();
    for (const s of j.slots) precisa.set(s, (precisa.get(s) ?? 0) + 1);
    for (const [s, n] of precisa) if (mao.filter(c => c === s).length < n) return false;
    return true;
  }

  function avaliar(arr, mao, ctx, roleta, cfg, jogadores) {
    const tam = mao.length;
    const linhas = [{ rotulo: `Batida de ${tam}`, pontos: tam === 10 ? cfg.base10 : cfg.base9 }];
    let ganha = false;
    const premios = premiosFixos(arr.jogos, tam).filter(p => cfg.premios[p].ativo);
    for (const p of premios) {
      const def = PREMIO[p];
      if (tam === 10 && def.ganha10) {
        ganha = true;
        linhas.push({ rotulo: def.nome, pontos: 0, nivel: def.nivel, ganha: true, detalhe: 'ganha a partida' });
        continue;
      }
      if (tam === 10 && def.pontos10 === null) continue;
      const cheio = valorPremio(cfg, p, jogadores, tam);
      const desconto = cfg.desconto * arr.substitutos;
      linhas.push({
        rotulo: def.nome, nivel: def.nivel, premio: p, pontos: Math.max(0, cheio - desconto),
        detalhe: desconto > 0 ? `${cheio} − ${desconto} (${arr.substitutos} coringa${arr.substitutos > 1 ? 's' : ''})` : undefined,
      });
    }
    const roletaFeita = [];
    const vistos = new Set();
    arr.jogos.forEach((j, i) => {
      if (vistos.has(j.id) || !natural(j, mao)) return;
      if (roleta.trincas.includes(j.id)) {
        vistos.add(j.id); roletaFeita.push(i);
        linhas.push({ rotulo: 'Trinca da roleta', nivel: 'bronze', roleta: true, pontos: cfg.roleta.pontosTrinca });
      } else if (cfg.roleta.quadra && roleta.quadra === j.id) {
        vistos.add(j.id); roletaFeita.push(i);
        linhas.push({ rotulo: 'Quadra da roleta', nivel: 'bronze', roleta: true, pontos: cfg.roleta.pontosQuadra });
      }
    });
    const total = linhas.reduce((s, l) => s + l.pontos, 0);
    const vagas = preencher(arr, mao, ctx, roletaFeita.map(i => arr.jogos[i].id));
    return { tam, arranjo: arr, vagas, linhas, total, ganhaPartida: ganha, premios, roletaFeita };
  }

  const vale = r => (r.ganhaPartida ? Infinity : r.total);
  const melhorQue = (r, m) => !m || vale(r) > vale(m) || (vale(r) === vale(m) && r.arranjo.substitutos < m.arranjo.substitutos);

  // Melhor forma de arrumar uma mão de 9 ou 10 cartas (a que dá mais pontos), ou null se não fecha.
  function calcularBatida(mao, ctx, roleta, cfg, jogadores) {
    let melhor = null;
    for (const arr of arranjosPossiveis(mao, ctx)) {
      const r = avaliar(arr, mao, ctx, roleta, cfg, jogadores);
      if (melhorQue(r, melhor)) melhor = r;
    }
    return melhor;
  }

  // Com 10 cartas na mão: a melhor batida, de 10 (desce tudo) ou de 9 (descarta uma).
  // Devolve o resultado com `descarte` (a carta que sobra na de 9) ou null se não bate.
  // `usar`: na batida atravessada a carta do lixo tem que entrar na batida (não pode ser a que sobra).
  function melhorBatida(mao10, ctx, roleta, cfg, jogadores, usar = null) {
    let melhor = calcularBatida(mao10, ctx, roleta, cfg, jogadores);
    if (melhor) melhor.descarte = null;
    const tentadas = new Set();
    mao10.forEach((x, i) => {
      if (tentadas.has(x) || x === usar) return;
      tentadas.add(x);
      const nove = mao10.filter((_, k) => k !== i);
      const r = calcularBatida(nove, ctx, roleta, cfg, jogadores);
      if (!r) return;
      r.descarte = x;
      // descartar coringa só se não houver outro jeito de valer o mesmo
      if (melhorQue(r, melhor) && !(melhor && vale(r) === vale(melhor) && ctx.ehCoringa(x))) melhor = r;
    });
    return melhor;
  }

  // ---------- Pontos: subida e descida ----------
  // jogadores: [{ pontos, vivo }]. Devolve os novos pontos, o meio e quem saiu.
  function aplicarBatida(jogadores, meio, vencedor, total, ganhaPartida) {
    const js = jogadores.map(j => ({ pontos: j.pontos, vivo: j.vivo }));
    const efeitos = js.map(() => ({ delta: 0, saiu: false }));
    const outros = js.map((j, i) => i).filter(i => js[i].vivo && i !== vencedor);
    const tirarDeTodos = valor => {
      for (const i of outros) {
        const perda = Math.min(js[i].pontos, valor);
        js[i].pontos -= perda;
        efeitos[i].delta -= perda;
      }
    };
    const tirarQuemZerou = () => {
      for (const i of outros) if (js[i].vivo && js[i].pontos === 0) { js[i].vivo = false; efeitos[i].saiu = true; }
    };
    let fase = meio > 0 ? 'subida' : 'descida';
    if (ganhaPartida) {
      for (const i of outros) { js[i].vivo = false; efeitos[i].saiu = true; }
    } else if (meio > 0) {
      // subida: puxa do meio; o que passar do meio já desce de cada um
      const pega = Math.min(total, meio);
      js[vencedor].pontos += pega;
      efeitos[vencedor].delta += pega;
      meio -= pega;
      if (total > pega) tirarDeTodos(total - pega);
      if (meio === 0) tirarQuemZerou();
    } else {
      // descida: tira de cada um dos outros
      tirarDeTodos(total);
      tirarQuemZerou();
    }
    const restantes = js.map((j, i) => i).filter(i => js[i].vivo);
    return { jogadores: js, meio, efeitos, fase, campeao: restantes.length === 1 ? restantes[0] : null };
  }

  return {
    NAIPES, NOMES_NAIPES, VALORES, JOKER, NT, tipo, valorDe, naipeDe, ehVermelho, valorPos, nomeCarta, nomeLongo,
    carta, cartas, baralho, contextoDaVira,
    JOGOS, TRINCAS, DOBRAS, arranjosPossiveis, preencher,
    NIVEIS, PREMIOS, PREMIO, CONFIG_PADRAO, MULTIPLICADOR_MESA, multiplicador, valorPremio,
    sortearRoleta, calcularBatida, melhorBatida, aplicarBatida,
  };
})();
if (typeof module === 'object') module.exports = Regras;
