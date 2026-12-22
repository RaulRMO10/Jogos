// FreeCell, com as regras e os jogos numerados do FreeCell clássico do computador: o jogo nº 1 aqui
// tem as mesmas cartas do jogo nº 1 de lá. O jogo é um objeto simples (dá para salvar em JSON e
// retomar); a tela fica no app.js.
//
// Cartas com a numeração do baralho da Caxeta: c = (valor - 1) * 4 + naipe, valores 1 (Ás) a 13 (Rei),
// naipes ♠ ♥ ♣ ♦ (0 a 3): copas e ouros são vermelhas. Cada carta tem um id (0 a 51, na ordem em que
// foi dada); J.cartas[id] diz qual carta é.
//
// As pilhas têm nome: 'l0'..'l3' (as quatro células livres), 'b0'..'b3' (as bases, do Ás ao Rei de um
// naipe) e 'c0'..'c7' (as oito colunas).
const FreeCell = (() => {
  const valor = c => (c >> 2) + 1;
  const naipe = c => c & 3;
  const vermelha = c => (c & 3) % 2 === 1;
  const COLUNAS = 8, CELULAS = 4, BASES = 4;
  const MAXIMO = 1000000;
  // Os jogos sem solução entre os números de 1 a 1.000.000 (o sorteio pula estes).
  const SEM_SOLUCAO = [11982, 146692, 186216, 455889, 495505, 512118, 517776, 781948];

  // A distribuição do FreeCell clássico: o gerador de números da linguagem C (o do compilador da
  // Microsoft) com a semente igual ao número do jogo. O baralho começa em A♣ A♦ A♥ A♠ 2♣ … K♠;
  // a cada carta, sorteia uma posição, dá essa carta e põe a última do baralho no lugar dela.
  // A carta k vai para a coluna k % 8.
  const NAIPE_MS = [2, 3, 1, 0]; // ♣ ♦ ♥ ♠ na nossa numeração
  function distribuicao(numero) {
    let estado = numero >>> 0;
    const rand = () => { estado = (estado * 214013 + 2531011) % 2147483648; return Math.floor(estado / 65536); };
    const baralho = Array.from({ length: 52 }, (_, i) => (i >> 2) * 4 + NAIPE_MS[i & 3]);
    const dadas = [];
    for (let i = 0; i < 52; i++) {
      const k = rand() % (52 - i);
      dadas.push(baralho[k]);
      baralho[k] = baralho[51 - i];
    }
    return dadas;
  }

  function sortearNumero() {
    let n;
    do n = 1 + Math.floor(Math.random() * MAXIMO); while (SEM_SOLUCAO.includes(n));
    return n;
  }

  function criar({ numero = null } = {}) {
    if (!Number.isInteger(numero) || numero < 1 || numero > MAXIMO) numero = sortearNumero();
    const cartas = distribuicao(numero);
    const colunas = Array.from({ length: COLUNAS }, () => []);
    cartas.forEach((_, id) => colunas[id % COLUNAS].push(id));
    return {
      versao: 1, jogo: 'freecell', numero, cartas, colunas,
      celulas: [null, null, null, null], bases: [[], [], [], []],
      movimentos: 0, historico: [], tempo: 0, comecou: false, fim: false,
    };
  }

  const topo = a => a[a.length - 1];
  const naBase = J => J.bases.reduce((s, b) => s + b.length, 0);
  // As cartas da pilha (a célula tem uma ou nenhuma).
  function cartasDe(J, k) {
    if (k[0] === 'l') { const id = J.celulas[+k.slice(1)]; return id === null ? [] : [id]; }
    return k[0] === 'b' ? J.bases[+k.slice(1)] : J.colunas[+k.slice(1)];
  }

  // ---------- O que pode ir para onde ----------
  const liga = (a, b) => valor(a) === valor(b) + 1 && vermelha(a) !== vermelha(b); // b em cima de a
  function cabeNaBase(J, c, b) {
    const base = J.bases[b];
    if (!base.length) return valor(c) === 1;
    const t = J.cartas[topo(base)];
    return naipe(t) === naipe(c) && valor(c) === valor(t) + 1;
  }
  function cabeNaColuna(J, c, k) {
    const col = J.colunas[k];
    return !col.length || liga(J.cartas[topo(col)], c);
  }
  // Da posição i até o fim da coluna é uma sequência (cor alternada, um a menos)?
  function sequencia(J, k, i) {
    const col = J.colunas[k];
    if (i < 0 || i >= col.length) return false;
    for (let x = i + 1; x < col.length; x++) if (!liga(J.cartas[col[x - 1]], J.cartas[col[x]])) return false;
    return true;
  }
  // Onde começa a sequência que está no fim da coluna.
  function inicioDaSequencia(J, k) {
    const col = J.colunas[k];
    if (!col.length) return -1;
    let i = col.length - 1;
    while (i > 0 && liga(J.cartas[col[i - 1]], J.cartas[col[i]])) i--;
    return i;
  }

  const celulasLivres = J => J.celulas.filter(x => x === null).length;
  const colunasVazias = J => J.colunas.filter(c => !c.length).length;
  // Quantas cartas andam juntas: (células livres + 1) × 2 elevado ao número de colunas vazias.
  // Indo para uma coluna vazia, ela não conta.
  function capacidade(J, paraVazia = false) {
    return (celulasLivres(J) + 1) * 2 ** Math.max(0, colunasVazias(J) - (paraVazia ? 1 : 0));
  }

  // Dá para pegar? Das células e colunas, sim (da coluna, só uma sequência até o fim); das bases, não.
  function pegavel(J, de, i) {
    if (de[0] === 'l') return J.celulas[+de.slice(1)] !== null && i === 0;
    if (de[0] === 'c') return sequencia(J, +de.slice(1), i);
    return false;
  }

  // Por que não dá: 'muitas' (mais cartas do que as células e colunas vazias deixam) ou null.
  function podeMover(J, de, i, para) {
    if (J.fim || de === para || !pegavel(J, de, i)) return false;
    const p = cartasDe(J, de), n = p.length - i, c = J.cartas[p[i]];
    if (para[0] === 'l') return n === 1 && J.celulas[+para.slice(1)] === null;
    if (para[0] === 'b') return n === 1 && cabeNaBase(J, c, +para.slice(1));
    const k = +para.slice(1);
    if (!cabeNaColuna(J, c, k)) return false;
    return n <= capacidade(J, !J.colunas[k].length);
  }
  function excedeCapacidade(J, de, i, para) {
    if (para[0] !== 'c' || !pegavel(J, de, i)) return false;
    const p = cartasDe(J, de), n = p.length - i, k = +para.slice(1);
    return cabeNaColuna(J, J.cartas[p[i]], k) && n > capacidade(J, !J.colunas[k].length);
  }

  // Tira e põe sem conferir (as jogadas e o desfazer usam).
  function tirar(J, de, n) {
    if (de[0] === 'l') { const x = +de.slice(1), id = J.celulas[x]; J.celulas[x] = null; return [id]; }
    const p = cartasDe(J, de);
    return p.splice(p.length - n);
  }
  function por(J, para, ids) {
    if (para[0] === 'l') J.celulas[+para.slice(1)] = ids[0];
    else cartasDe(J, para).push(...ids);
  }

  function aplicar(J, de, i, para) {
    const n = cartasDe(J, de).length - i;
    por(J, para, tirar(J, de, n));
    return { de, para, n };
  }

  // Uma jogada e, em seguida, as cartas que sobem sozinhas para as bases. Tudo junto se desfaz de uma vez.
  function mover(J, de, i, para, { automatico = true } = {}) {
    if (!podeMover(J, de, i, para)) return null;
    const ops = [aplicar(J, de, i, para)];
    if (automatico) ops.push(...subirSozinhas(J));
    J.historico.push(ops);
    J.movimentos++;
    J.comecou = true;
    if (naBase(J) === 52) J.fim = true;
    return ops;
  }

  // ---------- Subir sozinha para a base ----------
  // Uma carta sobe sozinha quando ninguém mais precisa dela na mesa: Ás e 2 sempre; as outras quando
  // as duas bases da outra cor já chegaram ao valor de baixo (ex.: o 5♥ sobe com o 4♠ e o 4♣ nas bases).
  function alturaDaBase(J, n) { for (const b of J.bases) if (b.length && naipe(J.cartas[b[0]]) === n) return b.length; return 0; }
  function segura(J, c) {
    const v = valor(c);
    if (v <= 2) return true;
    const outras = vermelha(c) ? [0, 2] : [1, 3];
    return outras.every(n => alturaDaBase(J, n) >= v - 1);
  }
  function baseDe(J, c) { for (let b = 0; b < BASES; b++) if (cabeNaBase(J, c, b)) return 'b' + b; return null; }
  function subirSozinhas(J) {
    const ops = [];
    let achou = true;
    while (achou) {
      achou = false;
      const lugares = [...J.celulas.map((_, x) => 'l' + x), ...J.colunas.map((_, k) => 'c' + k)];
      for (const de of lugares) {
        const p = cartasDe(J, de);
        if (!p.length) continue;
        const c = J.cartas[topo(p)], b = baseDe(J, c);
        if (b && segura(J, c)) { ops.push({ ...aplicar(J, de, p.length - 1, b), auto: true }); achou = true; break; }
      }
    }
    return ops;
  }

  // ---------- Desfazer ----------
  const podeDesfazer = J => !J.fim && J.historico.length > 0;
  function desfazer(J) {
    if (!podeDesfazer(J)) return null;
    const ops = J.historico.pop();
    for (let k = ops.length - 1; k >= 0; k--) { const o = ops[k]; por(J, o.de, tirar(J, o.para, o.n)); }
    J.movimentos++;
    return ops;
  }

  // ---------- Ajuda ----------
  // O melhor lugar para as cartas de `de` a partir de i (o clique): a base, uma coluna com carta,
  // uma coluna vazia e, por fim, uma célula livre.
  function melhorDestino(J, de, i) {
    if (!pegavel(J, de, i)) return null;
    const p = cartasDe(J, de), n = p.length - i, c = J.cartas[p[i]];
    if (n === 1) { const b = baseDe(J, c); if (b) return b; }
    for (let k = 0; k < COLUNAS; k++) if ('c' + k !== de && J.colunas[k].length && podeMover(J, de, i, 'c' + k)) return 'c' + k;
    const inteira = de[0] === 'c' && i === 0;
    if (!inteira) for (let k = 0; k < COLUNAS; k++) if (!J.colunas[k].length && podeMover(J, de, i, 'c' + k)) return 'c' + k;
    if (n === 1 && de[0] === 'c') for (let x = 0; x < CELULAS; x++) if (J.celulas[x] === null) return 'l' + x;
    return null;
  }

  // Todas as jogadas que fazem sentido, da melhor para a pior (para as dicas). { de, i, para, nota }
  function jogadas(J) {
    if (J.fim) return [];
    const r = [];
    const origens = [...J.celulas.map((_, x) => 'l' + x), ...J.colunas.map((_, k) => 'c' + k)];
    for (const de of origens) {
      const p = cartasDe(J, de);
      if (!p.length) continue;
      const c = J.cartas[topo(p)], b = baseDe(J, c);
      if (b) r.push({ de, i: p.length - 1, para: b, nota: 100 });
    }
    // da célula para uma coluna: libera a célula
    J.celulas.forEach((id, x) => {
      if (id === null) return;
      for (let k = 0; k < COLUNAS; k++) if (J.colunas[k].length && podeMover(J, 'l' + x, 0, 'c' + k)) r.push({ de: 'l' + x, i: 0, para: 'c' + k, nota: 80 });
    });
    // sequências de uma coluna para outra
    for (let x = 0; x < COLUNAS; x++) {
      const col = J.colunas[x], ini = inicioDaSequencia(J, x);
      if (ini < 0) continue;
      for (let i = ini; i < col.length; i++) {
        const presa = i > ini; // um pedaço: a carta de baixo já está ligada
        for (let k = 0; k < COLUNAS; k++) {
          if (k === x) continue;
          const vazia = !J.colunas[k].length;
          if (!podeMover(J, 'c' + x, i, 'c' + k)) continue;
          if (vazia && (i === 0 || presa)) continue; // levar a coluna inteira (ou um pedaço) para a vazia não ajuda
          if (presa) {
            // um pedaço só vale se a carta de baixo puder subir para a base depois
            if (!baseDe(J, J.cartas[col[i - 1]])) continue;
            r.push({ de: 'c' + x, i, para: 'c' + k, nota: 60 });
          } else r.push({ de: 'c' + x, i, para: 'c' + k, nota: vazia ? 40 : i === 0 ? 65 : 70 });
        }
      }
    }
    // para uma célula: só quando a carta de baixo pode subir ou ir para outra coluna
    const livre = J.celulas.indexOf(null);
    if (livre >= 0) for (let x = 0; x < COLUNAS; x++) {
      const col = J.colunas[x];
      if (col.length < 2) continue;
      const debaixo = J.cartas[col[col.length - 2]];
      const ajuda = baseDe(J, debaixo) || J.colunas.some((c2, k) => k !== x && c2.length && liga(J.cartas[topo(c2)], debaixo));
      if (ajuda) r.push({ de: 'c' + x, i: col.length - 1, para: 'l' + livre, nota: 30 });
    }
    r.sort((a, b) => b.nota - a.nota);
    return r;
  }

  // As cartas que podem subir para as bases agora (das células e do fim das colunas).
  function subidas(J) {
    const r = [];
    for (const de of [...J.celulas.map((_, x) => 'l' + x), ...J.colunas.map((_, k) => 'c' + k)]) {
      const p = cartasDe(J, de);
      if (!p.length) continue;
      const b = baseDe(J, J.cartas[topo(p)]);
      if (b) r.push({ de, i: p.length - 1, para: b });
    }
    return r;
  }

  // Toda coluna em ordem (cada carta menor que a de baixo)? Então tudo sobe, da menor para a maior:
  // a menor carta que falta está sempre numa célula ou no fim de uma coluna.
  function podeTerminar(J) {
    if (J.fim) return false;
    return J.colunas.every(col => col.every((id, k) => !k || valor(J.cartas[id]) < valor(J.cartas[col[k - 1]])));
  }

  // Alguma jogada possível? (Com uma célula livre sempre há.)
  function temJogada(J) {
    if (J.fim) return false;
    if (J.celulas.includes(null) && J.colunas.some(c => c.length)) return true;
    const origens = [...J.celulas.map((_, x) => 'l' + x), ...J.colunas.map((_, k) => 'c' + k)];
    for (const de of origens) {
      const p = cartasDe(J, de);
      if (!p.length) continue;
      const i = p.length - 1, c = J.cartas[p[i]];
      if (baseDe(J, c)) return true;
      for (let k = 0; k < COLUNAS; k++) if ('c' + k !== de && cabeNaColuna(J, c, k)) return true;
    }
    return false;
  }

  // Confere se o jogo está inteiro (para os testes).
  function conferir(J) {
    const todas = [...J.celulas.filter(x => x !== null), ...J.bases.flat(), ...J.colunas.flat()];
    if (new Set(todas).size !== 52 || todas.length !== 52) return 'cartas: ' + todas.length;
    if (new Set(J.cartas).size !== 52) return 'baralho errado';
    for (const b of J.bases) for (let k = 0; k < b.length; k++) {
      const c = J.cartas[b[k]];
      if (valor(c) !== k + 1 || naipe(c) !== naipe(J.cartas[b[0]])) return 'base fora de ordem';
    }
    return null;
  }

  return {
    COLUNAS, CELULAS, BASES, MAXIMO, SEM_SOLUCAO, valor, naipe, vermelha, distribuicao, sortearNumero, criar, topo, naBase,
    cartasDe, cabeNaBase, cabeNaColuna, sequencia, inicioDaSequencia, celulasLivres, colunasVazias, capacidade, pegavel,
    podeMover, excedeCapacidade, mover, segura, baseDe, subirSozinhas, podeDesfazer, desfazer, melhorDestino, jogadas,
    subidas, podeTerminar, temJogada, conferir,
  };
})();
if (typeof module === 'object') module.exports = FreeCell;
