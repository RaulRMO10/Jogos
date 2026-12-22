// Paciência (Klondike), com as regras e a contagem de pontos da Paciência clássica do computador.
// O jogo é um objeto simples (dá para salvar em JSON e retomar); a tela fica no app.js.
//
// Cartas com a numeração do baralho da Caxeta: c = (valor - 1) * 4 + naipe, valores 1 (Ás) a 13 (Rei),
// naipes ♠ ♥ ♣ ♦ (0 a 3): copas e ouros são vermelhas. Cada carta tem um id (0 a 51, na ordem da
// distribuição); J.cartas[id] diz qual carta é.
//
// As pilhas têm nome: 'm' (o monte), 'd' (o descarte, as cartas viradas do monte), 'b0'..'b3' (as quatro
// bases, do Ás ao Rei de um naipe) e 'c0'..'c6' (as sete colunas).
const Klondike = (() => {
  const valor = c => (c >> 2) + 1;
  const naipe = c => c & 3;
  const vermelha = c => (c & 3) % 2 === 1;
  const COLUNAS = 7, BASES = 4;

  // Contagem padrão (a do computador) e a de Vegas.
  const PONTOS = { descarteColuna: 5, descarteBase: 10, colunaBase: 10, virarCarta: 5, baseColuna: -15, reciclarUm: -100, reciclarTres: -20, tempo: -2, bonus: 700000 };
  const VEGAS = { aposta: -52, porCarta: 5 };

  function sorteador(semente) {
    let a = semente >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function criar({ virar = 1, pontuacao = 'padrao', semente = null } = {}) {
    if (semente === null || semente === undefined) semente = Math.floor(Math.random() * 2 ** 31);
    const r = sorteador(semente);
    const baralho = Array.from({ length: 52 }, (_, i) => i);
    for (let i = 51; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [baralho[i], baralho[j]] = [baralho[j], baralho[i]]; }
    const colunas = Array.from({ length: COLUNAS }, () => []);
    const aberta = new Array(52).fill(0);
    // como na mesa: uma carta para cada coluna, da esquerda para a direita, começando cada volta uma coluna adiante
    let id = 0;
    for (let volta = 0; volta < COLUNAS; volta++) for (let c = volta; c < COLUNAS; c++) colunas[c].push(id++);
    colunas.forEach(col => { aberta[col[col.length - 1]] = 1; });
    const monte = [];
    while (id < 52) monte.push(id++);
    return {
      versao: 2, jogo: 'paciencia',
      virar: virar === 3 ? 3 : 1, pontuacao: pontuacao === 'vegas' ? 'vegas' : 'padrao',
      semente, cartas: baralho, colunas, aberta, monte, descarte: [], bases: [[], [], [], []],
      passe: 1, leque: 0, pontos: pontuacao === 'vegas' ? VEGAS.aposta : 0, multas: 0, bonus: 0,
      movimentos: 0, historico: [], tempo: 0, comecou: false, fim: false,
    };
  }

  const pilha = (J, k) => (k === 'm' ? J.monte : k === 'd' ? J.descarte : k[0] === 'b' ? J.bases[+k.slice(1)] : J.colunas[+k.slice(1)]);
  const topo = a => a[a.length - 1];
  const cartaDe = (J, id) => J.cartas[id];
  const naBase = J => J.bases.reduce((s, b) => s + b.length, 0);

  // ---------- O que pode ir para onde ----------
  function cabeNaBase(J, c, b) {
    const base = J.bases[b];
    if (!base.length) return valor(c) === 1;
    const t = J.cartas[topo(base)];
    return naipe(t) === naipe(c) && valor(c) === valor(t) + 1;
  }
  function cabeNaColuna(J, c, k) {
    const col = J.colunas[k];
    if (!col.length) return valor(c) === 13; // coluna vazia: só o Rei
    const t = topo(col);
    if (!J.aberta[t]) return false;
    const ct = J.cartas[t];
    return valor(ct) === valor(c) + 1 && vermelha(ct) !== vermelha(c);
  }

  // A partir de onde dá para pegar (cartas abertas de uma coluna andam juntas; das outras pilhas, só a de cima).
  function pegavel(J, de, i) {
    const p = pilha(J, de);
    if (de === 'm' || i < 0 || i >= p.length) return false;
    if (de[0] !== 'c') return i === p.length - 1;
    for (let k = i; k < p.length; k++) if (!J.aberta[p[k]]) return false;
    return true;
  }

  function podeMover(J, de, i, para) {
    if (J.fim || de === para || para === 'm' || para === 'd' || !pegavel(J, de, i)) return false;
    const p = pilha(J, de), c = J.cartas[p[i]];
    if (para[0] === 'b') return i === p.length - 1 && cabeNaBase(J, c, +para.slice(1));
    return cabeNaColuna(J, c, +para.slice(1));
  }

  function pontosDaJogada(J, de, para, virou) {
    if (J.pontuacao === 'vegas') return (para[0] === 'b' && de[0] !== 'b' ? VEGAS.porCarta : 0) + (de[0] === 'b' && para[0] !== 'b' ? -VEGAS.porCarta : 0);
    let p = 0;
    if (de === 'd' && para[0] === 'c') p += PONTOS.descarteColuna;
    if (de === 'd' && para[0] === 'b') p += PONTOS.descarteBase;
    if (de[0] === 'c' && para[0] === 'b') p += PONTOS.colunaBase;
    if (de[0] === 'b' && para[0] === 'c') p += PONTOS.baseColuna;
    if (virou) p += PONTOS.virarCarta;
    return p;
  }
  // Na contagem padrão os pontos nunca ficam abaixo de zero. Devolve o quanto mudou de verdade.
  function somar(J, d) {
    const antes = J.pontos;
    J.pontos = J.pontuacao === 'vegas' ? J.pontos + d : Math.max(0, J.pontos + d);
    return J.pontos - antes;
  }

  function registrar(J, op) {
    J.historico.push(op);
    J.movimentos++;
    J.comecou = true;
    if (naBase(J) === 52) terminar(J);
    return op;
  }

  function terminar(J) {
    J.fim = true;
    // bônus de tempo da contagem padrão: 700.000 ÷ segundos, se o jogo levou 30 segundos ou mais
    if (J.pontuacao === 'padrao') {
      const s = Math.floor(J.tempo / 1000);
      J.bonus = s >= 30 ? Math.floor(PONTOS.bonus / s) : 0;
      J.pontos += J.bonus;
    }
  }

  // Move as cartas de `de` (a partir da posição i) para `para`. Se a coluna de onde saíram mostrar uma
  // carta fechada, ela vira.
  function mover(J, de, i, para) {
    if (!podeMover(J, de, i, para)) return null;
    const p = pilha(J, de), q = pilha(J, para);
    const ids = p.splice(i);
    q.push(...ids);
    let virou = false;
    if (de[0] === 'c' && p.length && !J.aberta[topo(p)]) { J.aberta[topo(p)] = 1; virou = true; }
    const dp = somar(J, pontosDaJogada(J, de, para, virou));
    const op = { t: 'm', de, para, n: ids.length, virou, dp };
    // virando três, as que sobraram da última virada continuam em leque
    if (de === 'd') { op.la = J.leque; J.leque = Math.max(J.descarte.length ? 1 : 0, J.leque - 1); }
    return registrar(J, op);
  }

  // ---------- O monte ----------
  const limitePasses = J => (J.pontuacao === 'vegas' ? (J.virar === 1 ? 1 : 3) : Infinity);
  function podeReciclar(J) { return !J.fim && !J.monte.length && J.descarte.length > 0 && J.passe < limitePasses(J); }
  // Por que o monte não anda: 'vazio' (monte e descarte acabaram), 'limite' (Vegas: as voltas acabaram) ou null.
  function motivoMonte(J) {
    if (J.monte.length) return null;
    if (!J.descarte.length) return 'vazio';
    return J.passe >= limitePasses(J) ? 'limite' : null;
  }

  // Vira 1 ou 3 cartas do monte no descarte; com o monte vazio, o descarte volta a ser o monte.
  function virarMonte(J) {
    if (J.fim) return null;
    if (!J.monte.length) return reciclar(J);
    const n = Math.min(J.virar, J.monte.length), ids = [];
    for (let k = 0; k < n; k++) { const id = J.monte.pop(); J.aberta[id] = 1; J.descarte.push(id); ids.push(id); }
    const la = J.leque;
    J.leque = n;
    return registrar(J, { t: 'v', n, ids, la });
  }

  function reciclar(J) {
    if (!podeReciclar(J)) return null;
    // a contagem padrão tira 100 a cada volta (virando uma) ou 20 a cada volta depois da terceira (virando três)
    let d = 0;
    if (J.pontuacao === 'padrao') d = J.virar === 1 ? PONTOS.reciclarUm : J.passe >= 3 ? PONTOS.reciclarTres : 0;
    const ids = J.descarte.splice(0).reverse();
    for (const id of ids) J.aberta[id] = 0;
    J.monte.push(...ids);
    J.passe++;
    const la = J.leque;
    J.leque = 0;
    const dp = somar(J, d);
    return registrar(J, { t: 'r', dp, n: ids.length, la });
  }

  // ---------- Desfazer ----------
  const podeDesfazer = J => !J.fim && J.historico.length > 0;
  function desfazer(J) {
    if (!podeDesfazer(J)) return null;
    const op = J.historico.pop();
    if (op.t === 'm') {
      const p = pilha(J, op.de), q = pilha(J, op.para);
      if (op.virou) J.aberta[topo(p)] = 0;
      p.push(...q.splice(q.length - op.n));
    } else if (op.t === 'v') {
      for (let k = 0; k < op.n; k++) { const id = J.descarte.pop(); J.aberta[id] = 0; J.monte.push(id); }
    } else if (op.t === 'r') {
      const ids = J.monte.splice(0).reverse();
      for (const id of ids) J.aberta[id] = 1;
      J.descarte.push(...ids);
      J.passe--;
    }
    if (op.la !== undefined) J.leque = op.la;
    J.pontos -= op.dp || 0;
    if (J.pontuacao === 'padrao') J.pontos = Math.max(0, J.pontos);
    J.movimentos++;
    return op;
  }

  // O relógio: na contagem padrão, cada 10 segundos de jogo tiram 2 pontos.
  function tempoPassou(J) {
    if (J.pontuacao !== 'padrao' || J.fim) return false;
    const devido = Math.floor(J.tempo / 10000);
    let mudou = false;
    while (J.multas < devido) { J.multas++; somar(J, PONTOS.tempo); mudou = true; }
    return mudou;
  }

  // ---------- Ajuda ----------
  // Primeira base que aceita a carta (o Ás vai para a primeira vazia).
  function baseDe(J, c) { for (let b = 0; b < BASES; b++) if (cabeNaBase(J, c, b)) return 'b' + b; return null; }

  // O melhor lugar para as cartas de `de` a partir de i (o clique): a base, uma coluna com carta, uma vazia.
  function melhorDestino(J, de, i) {
    if (!pegavel(J, de, i)) return null;
    const p = pilha(J, de), c = J.cartas[p[i]];
    if (i === p.length - 1 && de[0] !== 'b') { const b = baseDe(J, c); if (b) return b; }
    for (let k = 0; k < COLUNAS; k++) if ('c' + k !== de && J.colunas[k].length && cabeNaColuna(J, c, k)) return 'c' + k;
    // Rei para a coluna vazia (não adianta tirar o Rei que já está sozinho numa coluna)
    if (!(de[0] === 'c' && i === 0)) for (let k = 0; k < COLUNAS; k++) if (!J.colunas[k].length && cabeNaColuna(J, c, k)) return 'c' + k;
    return null;
  }

  // As cartas que podem subir para as bases agora (de cima do descarte e das colunas).
  function subidas(J) {
    const r = [];
    const ver = de => { const p = pilha(J, de); if (!p.length || (de[0] === 'c' && !J.aberta[topo(p)])) return; const b = baseDe(J, J.cartas[topo(p)]); if (b) r.push({ de, i: p.length - 1, para: b }); };
    ver('d');
    for (let k = 0; k < COLUNAS; k++) ver('c' + k);
    return r;
  }

  const primeiraAberta = (J, k) => { const col = J.colunas[k]; for (let i = 0; i < col.length; i++) if (J.aberta[col[i]]) return i; return -1; };

  // Jogadas que ajudam, da melhor para a pior (para as dicas). { de, i, para, nota } ou { virar: true }.
  function jogadas(J) {
    if (J.fim) return [];
    const r = [];
    for (const s of subidas(J)) {
      const revela = s.de[0] === 'c' && s.i > 0 && !J.aberta[J.colunas[+s.de.slice(1)][s.i - 1]];
      r.push({ ...s, nota: revela ? 120 : 100 });
    }
    for (let x = 0; x < COLUNAS; x++) {
      const col = J.colunas[x], i = primeiraAberta(J, x);
      if (i < 0) continue;
      const c = J.cartas[col[i]], revela = i > 0, esvazia = i === 0;
      for (let y = 0; y < COLUNAS; y++) {
        if (y === x || !cabeNaColuna(J, c, y)) continue;
        const vazia = !J.colunas[y].length;
        if (vazia && esvazia) continue; // Rei de uma coluna para outra vazia: não muda nada
        r.push({ de: 'c' + x, i, para: 'c' + y, nota: revela ? (vazia ? 80 : 90) : 55 });
      }
      // um pedaço da sequência, para a carta de baixo dele subir para a base
      for (let k = i + 1; k < col.length; k++) {
        if (!baseDe(J, J.cartas[col[k - 1]])) continue;
        const ck = J.cartas[col[k]];
        for (let y = 0; y < COLUNAS; y++) if (y !== x && J.colunas[y].length && cabeNaColuna(J, ck, y)) r.push({ de: 'c' + x, i: k, para: 'c' + y, nota: 70 });
      }
    }
    if (J.descarte.length) {
      const c = J.cartas[topo(J.descarte)];
      for (let y = 0; y < COLUNAS; y++) if (cabeNaColuna(J, c, y)) r.push({ de: 'd', i: J.descarte.length - 1, para: 'c' + y, nota: J.colunas[y].length ? 60 : 50 });
    }
    r.sort((a, b) => b.nota - a.nota);
    if (J.monte.length || podeReciclar(J)) r.push({ virar: true, nota: 5 });
    return r;
  }

  // Sem saída: nenhuma jogada na mesa e nenhuma carta do monte ou do descarte serve em lugar nenhum.
  function semSaida(J) {
    if (J.fim || jogadas(J).some(j => !j.virar)) return false;
    const cabe = c => baseDe(J, c) || J.colunas.some((_, k) => cabeNaColuna(J, c, k));
    const vira = J.monte.length || podeReciclar(J);
    if (!vira) return true;
    return !J.monte.concat(J.descarte).some(id => cabe(J.cartas[id]));
  }

  // Dá para terminar sozinho: monte e descarte vazios e todas as cartas das colunas abertas.
  const podeTerminar = J => !J.fim && !J.monte.length && !J.descarte.length && J.colunas.every(col => col.every(id => J.aberta[id]));

  // Confere se o jogo está inteiro (para os testes).
  function conferir(J) {
    const vistos = new Set(), todas = [J.monte, J.descarte, ...J.bases, ...J.colunas].flat();
    for (const id of todas) { if (vistos.has(id)) return 'repetida ' + id; vistos.add(id); }
    if (vistos.size !== 52) return 'faltam cartas: ' + vistos.size;
    if (new Set(J.cartas).size !== 52) return 'baralho errado';
    if (J.monte.some(id => J.aberta[id])) return 'carta aberta no monte';
    if (J.descarte.some(id => !J.aberta[id])) return 'carta fechada no descarte';
    for (const b of J.bases) for (let k = 0; k < b.length; k++) {
      const c = J.cartas[b[k]];
      if (valor(c) !== k + 1 || naipe(c) !== naipe(J.cartas[b[0]])) return 'base fora de ordem';
    }
    for (const col of J.colunas) {
      let abriu = false;
      for (let k = 0; k < col.length; k++) {
        if (J.aberta[col[k]]) abriu = true; else if (abriu) return 'carta fechada em cima de aberta';
        if (abriu && k > 0 && J.aberta[col[k - 1]]) {
          const a = J.cartas[col[k - 1]], b = J.cartas[col[k]];
          if (valor(a) !== valor(b) + 1 || vermelha(a) === vermelha(b)) return 'coluna fora de ordem';
        }
      }
      if (col.length && !J.aberta[topo(col)]) return 'carta de cima fechada';
    }
    if (J.pontuacao === 'padrao' && J.pontos < 0) return 'pontos negativos';
    return null;
  }

  return {
    COLUNAS, BASES, PONTOS, VEGAS, valor, naipe, vermelha, criar, pilha, topo, cartaDe, naBase, cabeNaBase, cabeNaColuna,
    pegavel, podeMover, mover, virarMonte, reciclar, podeReciclar, limitePasses, motivoMonte, podeDesfazer, desfazer,
    tempoPassou, baseDe, melhorDestino, subidas, jogadas, semSaida, podeTerminar, conferir, primeiraAberta,
  };
})();
if (typeof module === 'object') module.exports = Klondike;
