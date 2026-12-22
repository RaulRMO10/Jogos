// Truco paulista e truco mineiro: as cartas, a força de cada uma e a partida inteira, como uma
// máquina de estados que dá para salvar (JSON) e retomar. Não desenha nada: a tela fica no app.js.
//
// Cartas com a mesma numeração do baralho da Caxeta: c = (valor - 1) * 4 + naipe,
// valores 1 (Ás) a 13 (Rei), naipes ♠ ♥ ♣ ♦ (0 a 3).
const Truco = (() => {
  const NAIPES = ['♠', '♥', '♣', '♦'];
  const VALORES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const valorDe = c => (c >> 2) + 1;
  const naipeDe = c => c & 3;
  const carta = (valor, naipe) => (valor - 1) * 4 + naipe;
  const nomeCarta = c => VALORES[valorDe(c) - 1] + NAIPES[naipeDe(c)];
  function deTexto(t) {
    const naipe = NAIPES.indexOf(t.slice(-1)), valor = VALORES.indexOf(t.slice(0, -1)) + 1;
    if (naipe < 0 || valor < 1) throw new Error('carta inválida: ' + t);
    return carta(valor, naipe);
  }

  // Manilhas, da mais fraca para a mais forte: ouros, espadas, copas e paus (zap).
  const PESO_MANILHA = [1, 2, 3, 0]; // por naipe ♠ ♥ ♣ ♦
  const NOME_MANILHA = ['Espadilha', 'Copas', 'Zap', 'Pica-fumo'];
  // No mineiro as manilhas são sempre as mesmas cartas: A♠, 7♥, 4♣ e 7♦ (pela ordem dos naipes).
  const MANILHAS_FIXAS = [carta(1, 0), carta(7, 1), carta(4, 2), carta(7, 3)];

  // As duas variantes. Ordem dos valores do mais fraco para o mais forte; `extras` são cartas
  // soltas que entram no baralho (as manilhas do mineiro no baralho limpo).
  const MODOS = {
    paulista: {
      nome: 'Paulista',
      resumo: 'Com vira: a manilha muda a cada mão.',
      vira: true,
      apostas: [1, 3, 6, 9, 12],
      nomes: { 3: 'Truco', 6: 'Seis', 9: 'Nove', 12: 'Doze' },
      especial: 11, // mão de onze
      valorEspecial: 3,
      manilhas: NOME_MANILHA,
      baralhos: {
        limpo: { nome: 'Limpo', resumo: '40 cartas, sem 8, 9 e 10', ordem: [4, 5, 6, 7, 12, 11, 13, 1, 2, 3] },
        cheio: { nome: 'Cheio', resumo: '52 cartas, com 8, 9 e 10', ordem: [4, 5, 6, 7, 8, 9, 10, 12, 11, 13, 1, 2, 3] },
      },
    },
    mineiro: {
      nome: 'Mineiro',
      resumo: 'Manilhas fixas: zap, sete-copas, espadilha e sete-ouros.',
      vira: false,
      apostas: [2, 4, 8, 10, 12],
      nomes: { 4: 'Truco', 8: 'Seis', 10: 'Nove', 12: 'Doze' },
      especial: 10, // mão de dez
      valorEspecial: 4,
      manilhas: ['Espadilha', 'Sete-copas', 'Zap', 'Sete-ouros'],
      baralhos: {
        limpo: { nome: 'Limpo', resumo: '27 cartas: Q, J, K, A, 2, 3 e as manilhas', ordem: [12, 11, 13, 1, 2, 3], extras: [carta(4, 2), carta(7, 1), carta(7, 3)] },
        cheio: { nome: 'Cheio', resumo: '40 cartas, sem 8, 9 e 10', ordem: [4, 5, 6, 7, 12, 11, 13, 1, 2, 3] },
      },
    },
  };
  const regra = (modo = 'paulista') => MODOS[modo] || MODOS.paulista;
  // Compatível com a versão só paulista.
  const ORDENS = { limpo: MODOS.paulista.baralhos.limpo.ordem, cheio: MODOS.paulista.baralhos.cheio.ordem };
  const BARALHOS = MODOS.paulista.baralhos;
  const VALORES_APOSTA = MODOS.paulista.apostas;
  const NOME_APOSTA = MODOS.paulista.nomes;
  const META = 12;
  const COBERTA = -1;
  const nomeAposta = (valor, modo) => regra(modo).nomes[valor];

  function baralho(tipo = 'limpo', modo = 'paulista') {
    const b0 = regra(modo).baralhos[tipo] || regra(modo).baralhos.limpo, b = [];
    for (const v of b0.ordem) for (let n = 0; n < 4; n++) b.push(carta(v, n));
    if (b0.extras) b.push(...b0.extras);
    return b;
  }

  // Paulista: a manilha é a carta logo acima da vira (depois do 3 volta para o 4).
  function manilhaDe(vira, tipo = 'limpo') {
    const o = ORDENS[tipo];
    return o[(o.indexOf(valorDe(vira)) + 1) % o.length];
  }

  // Força de cada carta nesta mão: comuns de 0 em diante, manilhas acima de todas
  // (topo + 0 é a mais fraca, topo + 3 o zap). Cartas fora do baralho ficam com -2.
  function contexto(vira, tipo = 'limpo', modo = 'paulista') {
    const R = regra(modo), cartas = baralho(tipo, modo);
    const forca = new Int16Array(52).fill(-2);
    const o = (R.baralhos[tipo] || R.baralhos.limpo).ordem;
    let manilha = null, comuns, manilhas;
    if (R.vira) {
      manilha = manilhaDe(vira, tipo);
      comuns = o.filter(v => v !== manilha);
      manilhas = [0, 1, 2, 3].map(n => carta(manilha, n));
    } else {
      comuns = o;
      manilhas = MANILHAS_FIXAS;
    }
    const fixas = new Set(R.vira ? [] : MANILHAS_FIXAS);
    comuns.forEach((v, k) => { for (let n = 0; n < 4; n++) { const c = carta(v, n); if (!fixas.has(c)) forca[c] = k; } });
    const topo = comuns.length; // as manilhas: topo + 0 (ouros) .. topo + 3 (zap)
    manilhas.forEach(c => { forca[c] = topo + PESO_MANILHA[naipeDe(c)]; });
    return { vira, tipo, modo: R === MODOS.mineiro ? 'mineiro' : 'paulista', regra: R, cartas, manilha, manilhas, forca, topo, maxima: topo + 3 };
  }
  const ehManilha = (c, ctx) => ctx.forca[c] >= ctx.topo;

  // ---------- quem ganha a vaza e a mão ----------
  const timeDe = (j, n) => j % 2;

  // jogadas: [{ j, c, coberta }]. Devolve { time, j } do vencedor, ou { time: -1 } no empate
  // (as maiores empatadas são de times diferentes, ou todas as cartas foram cobertas).
  function resolverVaza(jogadas, ctx, n) {
    let melhor = -1, quem = [];
    for (const x of jogadas) {
      const f = x.coberta ? COBERTA : ctx.forca[x.c];
      if (f < 0) continue;
      if (f > melhor) { melhor = f; quem = [x.j]; } else if (f === melhor) quem.push(x.j);
    }
    if (!quem.length) return { time: -1, j: null, forca: -1 };
    const times = new Set(quem.map(j => timeDe(j, n)));
    if (times.size > 1) return { time: -1, j: null, forca: melhor };
    return { time: timeDe(quem[0], n), j: quem[0], forca: melhor };
  }

  // Resultados das vazas (0, 1 ou -1 para empate). Devolve o time que levou a mão, null se as
  // três empataram (ninguém marca) ou undefined se ainda não decidiu.
  function vencedorMao(r) {
    if (r.length >= 2) {
      if (r[0] === -1 && r[1] !== -1) return r[1];
      if (r[0] !== -1 && (r[1] === -1 || r[1] === r[0])) return r[0];
    }
    if (r.length === 3) {
      if (r[2] !== -1) return r[2];
      if (r[0] !== -1) return r[0]; // cada um levou uma e a terceira empatou: vale quem fez a primeira
      return null;
    }
    return undefined;
  }

  const proximoValor = (v, modo) => { const a = regra(modo).apostas; return a[a.indexOf(v) + 1] ?? null; };

  // ---------- Partida ----------
  // jogadores: [{ nome, humano, nivel, cor }] na ordem da mesa (a vez anda para o próximo da lista).
  // Com 4, os times são 0 e 2 contra 1 e 3.
  function criar({ jogadores, baralho: tipo = 'limpo', modo = 'paulista', dealer = null, rand = Math.random }) {
    const n = jogadores.length;
    if (n !== 2 && n !== 4) throw new Error('truco é com 2 ou 4 jogadores');
    return {
      versao: 1,
      baralho: tipo,
      modo: MODOS[modo] ? modo : 'paulista',
      n,
      jogadores: jogadores.map((j, i) => ({ nome: j.nome, humano: !!j.humano, nivel: j.nivel || null, cor: j.cor, time: i % 2 })),
      pontos: [0, 0],
      dealer: dealer ?? Math.floor(rand() * n),
      numero: 0,
      mao: null,
      historico: [],
      campeao: null,
      inicio: Date.now(),
    };
  }

  const prox = (P, i) => (i + 1) % P.n;

  function embaralhar(v, rand) {
    for (let i = v.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [v[i], v[j]] = [v[j], v[i]];
    }
    return v;
  }

  function novaMao(P, rand = Math.random) {
    if (P.mao) P.dealer = prox(P, P.dealer);
    P.numero++;
    const R = regra(P.modo);
    const monte = embaralhar(baralho(P.baralho, P.modo), rand);
    const maos = Array.from({ length: P.n }, () => []);
    const primeiro = prox(P, P.dealer);
    const entrega = [];
    for (let k = 0; k < 3; k++) for (let q = 0, j = primeiro; q < P.n; q++, j = prox(P, j)) { maos[j].push(monte.pop()); entrega.push(j); }
    const vira = R.vira ? monte.pop() : null; // no mineiro não tem vira
    const [a, b] = P.pontos;
    // mão de onze (paulista) ou de dez (mineiro): o nome interno é 'onze' nos dois
    const E = R.especial;
    const especial = a === E && b === E ? 'ferro' : a === E || b === E ? 'onze' : null;
    P.mao = {
      numero: P.numero,
      vira,
      maos,
      inicial: maos.map(m => m.slice()),
      entrega,
      vaza: 0,
      jogadas: [[]],
      resultados: [],
      ganhadores: [], // quem fez cada vaza (jogador), null no empate
      iniciouVaza: [primeiro],
      vez: primeiro,
      comecou: primeiro,
      valor: R.apostas[0],
      aposta: null, // { de, time, valor }
      ultimoAumento: null,
      especial,
      timeOnze: especial === 'onze' ? (a === E ? 0 : 1) : null,
      fase: especial === 'onze' ? 'onze' : 'jogar', // onze | jogar | aposta | fim
      eventos: [],
      resultado: null,
    };
    return P.mao;
  }

  const ctxDe = P => contexto(P.mao.vira, P.baralho, P.modo);

  function podePedir(P, i) {
    const M = P.mao;
    return !!M && M.fase === 'jogar' && M.vez === i && !M.especial && M.valor < META && M.ultimoAumento !== timeDe(i, P.n);
  }

  function pedir(P, i) {
    if (!podePedir(P, i)) return false;
    const M = P.mao, t = timeDe(i, P.n);
    M.aposta = { de: i, time: t, valor: proximoValor(M.valor, P.modo) };
    M.ultimoAumento = t;
    M.fase = 'aposta';
    M.eventos.push({ tipo: 'pediu', j: i, valor: M.aposta.valor, vaza: M.vaza, mesa: M.jogadas[M.vaza].length });
    return true;
  }

  // Quem responde a aposta: o time de fora. `i` é quem fala por ele.
  function responder(P, i, resposta) {
    const M = P.mao;
    if (!M || M.fase !== 'aposta' || timeDe(i, P.n) === M.aposta.time) return false;
    if (resposta === 'aceita') {
      M.valor = M.aposta.valor;
      M.eventos.push({ tipo: 'aceitou', j: i, valor: M.valor, vaza: M.vaza });
      M.aposta = null;
      M.fase = 'jogar';
      return true;
    }
    if (resposta === 'corre') {
      M.eventos.push({ tipo: 'correu', j: i, valor: M.valor, vaza: M.vaza });
      encerrar(P, M.aposta.time, M.valor, 'correu', i);
      return true;
    }
    if (resposta === 'aumenta') {
      const novo = proximoValor(M.aposta.valor, P.modo);
      if (!novo) return false;
      const t = timeDe(i, P.n);
      M.valor = M.aposta.valor;
      M.aposta = { de: i, time: t, valor: novo };
      M.ultimoAumento = t;
      M.eventos.push({ tipo: 'aumentou', j: i, valor: novo, vaza: M.vaza });
      return true;
    }
    return false;
  }

  // Mão de onze (de dez no mineiro): o time vê as cartas e decide se joga (valendo 3, ou 4 no mineiro)
  // ou corre (o outro marca o valor de uma mão: 1, ou 2 no mineiro).
  function decidirOnze(P, joga) {
    const M = P.mao;
    if (!M || M.fase !== 'onze') return false;
    M.eventos.push({ tipo: joga ? 'onze-joga' : 'onze-corre', time: M.timeOnze });
    const R = regra(P.modo);
    if (joga) { M.valor = R.valorEspecial; M.fase = 'jogar'; } else encerrar(P, 1 - M.timeOnze, R.apostas[0], 'onze-correu', null);
    return true;
  }

  function podeCobrir(P) { return P.mao.vaza > 0; }

  // Joga a carta `c` da mão de `i`. `coberta`: virada para baixo (só da segunda vaza em diante).
  function jogar(P, i, c, coberta = false) {
    const M = P.mao;
    if (!M || M.fase !== 'jogar' || M.vez !== i) return null;
    const k = M.maos[i].indexOf(c);
    if (k < 0) return null;
    if (coberta && !podeCobrir(P)) coberta = false;
    M.maos[i].splice(k, 1);
    const mesa = M.jogadas[M.vaza];
    mesa.push({ j: i, c, coberta: !!coberta });
    M.eventos.push({ tipo: 'jogou', j: i, c, coberta: !!coberta, vaza: M.vaza });
    if (mesa.length < P.n) { M.vez = prox(P, i); return { vaza: null }; }
    // fechou a vaza
    const ctx = ctxDe(P);
    const r = resolverVaza(mesa, ctx, P.n);
    M.resultados.push(r.time);
    M.ganhadores.push(r.j);
    M.eventos.push({ tipo: 'vaza', vaza: M.vaza, time: r.time, j: r.j });
    const fim = vencedorMao(M.resultados);
    if (fim !== undefined) {
      encerrar(P, fim, fim === null ? 0 : M.valor, fim === null ? 'empate' : 'jogo', null);
      return { vaza: r, fim: true };
    }
    // a próxima começa com quem fez a vaza; no empate, com quem começou a que empatou
    const lider = r.j ?? M.iniciouVaza[M.vaza];
    M.vaza++;
    M.jogadas.push([]);
    M.iniciouVaza.push(lider);
    M.vez = lider;
    return { vaza: r, fim: false };
  }

  function encerrar(P, time, pontos, motivo, quem) {
    const M = P.mao;
    M.fase = 'fim';
    M.aposta = null;
    const antes = P.pontos.slice();
    // a partida é de 12: quem chega lá ganha, e o placar para no 12 (não fica 20 a 6)
    if (time !== null && time !== undefined) P.pontos[time] = Math.min(P.pontos[time] + pontos, META);
    M.resultado = { time: time ?? null, pontos: time === null || time === undefined ? 0 : pontos, motivo, quem, antes };
    if (P.pontos[0] >= META || P.pontos[1] >= META) P.campeao = P.pontos[0] >= META ? 0 : 1;
    // na mão de ferro quem leva a mão leva a partida
    if (M.especial === 'ferro' && time !== null && time !== undefined) { P.pontos[time] = Math.max(P.pontos[time], META); P.campeao = time; }
    P.historico.push({
      numero: M.numero, vira: M.vira, inicial: M.inicial, resultados: M.resultados.slice(), valor: M.valor,
      time: M.resultado.time, pontos: M.resultado.pontos, motivo, quem, especial: M.especial,
      eventos: M.eventos.filter(e => e.tipo !== 'jogou').length,
      pediu: M.eventos.filter(e => e.tipo === 'pediu' || e.tipo === 'aumentou').map(e => e.j),
      placar: P.pontos.slice(),
    });
  }

  // O que o jogador `i` sabe da mesa (o que um bot pode usar para pensar).
  function visao(P, i) {
    const M = P.mao, ctx = ctxDe(P);
    const vistas = M.vira === null || M.vira === undefined ? [] : [M.vira];
    for (const v of M.jogadas) for (const x of v) if (!x.coberta || x.j === i) vistas.push(x.c);
    const parceiro = P.n === 4 ? (i + 2) % 4 : null;
    // na mão de onze os parceiros mostram as cartas um para o outro
    const verParceiro = parceiro !== null && M.especial === 'onze' && M.timeOnze === timeDe(i, P.n);
    return {
      eu: i,
      n: P.n,
      time: timeDe(i, P.n),
      ctx,
      mao: M.maos[i].slice(),
      parceiro,
      maoParceiro: verParceiro ? M.maos[parceiro].slice() : null,
      vistas,
      jogadas: M.jogadas.map(v => v.map(x => ({ j: x.j, c: x.coberta && x.j !== i ? null : x.c, coberta: x.coberta }))),
      vaza: M.vaza,
      resultados: M.resultados.slice(),
      iniciouVaza: M.iniciouVaza.slice(),
      vez: M.vez,
      restam: M.maos.map(m => m.length),
      valor: M.valor,
      aposta: M.aposta && { ...M.aposta },
      ultimoAumento: M.ultimoAumento,
      especial: M.especial,
      timeOnze: M.timeOnze,
      pontos: P.pontos.slice(),
      eventos: M.eventos.map(e => (e.tipo === 'jogou' && e.coberta && e.j !== i ? { ...e, c: null } : { ...e })),
    };
  }

  return {
    NAIPES, VALORES, ORDENS, BARALHOS, MODOS, MANILHAS_FIXAS, PESO_MANILHA, NOME_MANILHA, NOME_APOSTA, VALORES_APOSTA, META, COBERTA,
    regra, nomeAposta,
    valorDe, naipeDe, carta, nomeCarta, deTexto, baralho, manilhaDe, contexto, ehManilha, timeDe,
    resolverVaza, vencedorMao, proximoValor, criar, novaMao, embaralhar, podePedir, pedir, responder,
    decidirOnze, podeCobrir, jogar, visao, prox,
  };
})();
if (typeof module === 'object') module.exports = Truco;
