// Paciência Spider: as regras, sem tela. A página (app.js) desenha e anima o que sai daqui.
//
// Dois baralhos (104 cartas). 54 vão para 10 colunas, 6 nas quatro primeiras e 5 nas outras,
// só a de cima aberta; as outras 50 ficam no monte, que dá uma carta para cada coluna (cinco vezes).
// Uma carta vai sobre outra um ponto maior, de qualquer naipe; várias só andam juntas se forem do
// mesmo naipe e em ordem. Coluna vazia recebe qualquer carta. Não se dá cartas com coluna vazia.
// Do Rei ao Ás do mesmo naipe, a sequência sai da mesa sozinha. Oito sequências ganham o jogo.
// Pontos como no Windows: começa com 500, cada jogada (dar cartas e desfazer também) tira 1 e cada
// sequência completa soma 100. Dá para desfazer até a última sequência completa.
//
// Cada carta tem um número fixo (0 a 103) para a tela acompanhar; `cartas[id]` é o valor dela,
// no mesmo código do baralho da Caxeta: (valor - 1) * 4 + naipe, naipes ♠ ♥ ♣ ♦.
const Spider = (() => {
  const valor = c => (c >> 2) + 1;
  const naipe = c => c & 3;
  const NIVEIS = {
    1: { nome: '1 naipe', dificuldade: 'Fácil', resumo: 'Só espadas', naipes: [0] },
    2: { nome: '2 naipes', dificuldade: 'Médio', resumo: 'Espadas e copas', naipes: [0, 1] },
    4: { nome: '4 naipes', dificuldade: 'Difícil', resumo: 'Os quatro naipes', naipes: [0, 1, 2, 3] },
  };
  const PONTOS_INICIO = 500, PONTOS_SEQUENCIA = 100, SEQUENCIAS = 8, COLUNAS = 10;

  // Sorteio com semente, para dar para recomeçar o mesmo jogo.
  function sorteador(semente) {
    let a = semente >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // As 104 cartas do nível: 8 naipes completos, repetindo os naipes usados.
  function baralho(naipes) {
    const usados = NIVEIS[naipes].naipes, copias = SEQUENCIAS / usados.length, cartas = [];
    for (const n of usados) for (let k = 0; k < copias; k++) for (let v = 1; v <= 13; v++) cartas.push((v - 1) * 4 + n);
    return cartas;
  }

  function criar({ naipes = 1, semente = Math.floor(Math.random() * 2 ** 32) } = {}) {
    if (!NIVEIS[naipes]) throw new Error('nível inválido: ' + naipes);
    const r = sorteador(semente), cartas = baralho(naipes);
    for (let i = cartas.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cartas[i], cartas[j]] = [cartas[j], cartas[i]]; }
    // Como na mesa: uma carta por coluna, volta após volta, até 54.
    const colunas = Array.from({ length: COLUNAS }, () => []);
    let k = 0;
    for (let volta = 0; volta < 6; volta++) for (let c = 0; c < COLUNAS; c++) if (volta < 5 || c < 4) colunas[c].push(k++);
    const aberta = new Array(cartas.length).fill(0);
    for (const col of colunas) aberta[col[col.length - 1]] = 1;
    const monte = [];
    while (k < cartas.length) monte.push(k++); // dá-se do fim
    return { versao: 1, naipes, semente, cartas, colunas, aberta, monte, fundacao: [], movimentos: 0, historico: [], tempo: 0, comecou: false, fim: false };
  }

  const topo = col => col[col.length - 1];
  const pontos = J => PONTOS_INICIO - J.movimentos + PONTOS_SEQUENCIA * J.fundacao.length;
  const dadasRestantes = J => J.monte.length / COLUNAS;

  // As cartas da posição i até o fim da coluna andam juntas? (abertas, mesmo naipe, em ordem)
  function andaJunto(J, de, i) {
    const col = J.colunas[de];
    if (i < 0 || i >= col.length || !J.aberta[col[i]]) return false;
    for (let k = i; k < col.length - 1; k++) {
      const a = J.cartas[col[k]], b = J.cartas[col[k + 1]];
      if (!J.aberta[col[k + 1]] || naipe(a) !== naipe(b) || valor(a) !== valor(b) + 1) return false;
    }
    return true;
  }

  // Onde começa o pedaço que anda junto no fim da coluna (o maior possível).
  function inicioDoPedaco(J, de) {
    const col = J.colunas[de];
    if (!col.length) return -1;
    let i = col.length - 1;
    while (i > 0 && andaJunto(J, de, i - 1)) i--;
    return i;
  }

  function cabe(J, de, i, para) {
    if (para === de || para < 0 || para >= COLUNAS) return false;
    const alvo = J.colunas[para];
    if (!alvo.length) return true;
    return valor(J.cartas[topo(alvo)]) === valor(J.cartas[J.colunas[de][i]]) + 1;
  }

  const podeMover = (J, de, i, para) => !J.fim && andaJunto(J, de, i) && cabe(J, de, i, para);

  function virarTopo(J, col) {
    if (col.length && !J.aberta[topo(col)]) { J.aberta[topo(col)] = 1; return true; }
    return false;
  }

  // Move as cartas de `de` a partir da posição i para a coluna `para`.
  function mover(J, de, i, para) {
    if (!podeMover(J, de, i, para)) return null;
    const ids = J.colunas[de].splice(i);
    J.colunas[para].push(...ids);
    const virou = virarTopo(J, J.colunas[de]);
    J.movimentos++;
    J.comecou = true;
    J.historico.push({ t: 'm', de, para, n: ids.length, virou });
    return { ids, virou };
  }

  // Por que não dá para dar cartas agora (ou null, se dá).
  // Com menos de 10 cartas na mesa não há como encher as colunas, e então a regra da coluna vazia não vale.
  function motivoSemDar(J) {
    if (J.fim) return 'fim';
    if (!J.monte.length) return 'acabou';
    const naMesa = J.colunas.reduce((s, c) => s + c.length, 0);
    if (naMesa >= COLUNAS && J.colunas.some(c => !c.length)) return 'vazia';
    return null;
  }

  function dar(J) {
    if (motivoSemDar(J)) return null;
    const ids = [];
    for (let c = 0; c < COLUNAS; c++) {
      const id = J.monte.pop();
      J.aberta[id] = 1;
      J.colunas[c].push(id);
      ids.push(id);
    }
    J.movimentos++;
    J.comecou = true;
    J.historico.push({ t: 'd' });
    return { ids };
  }

  // Tira da mesa as sequências completas (Rei ao Ás, mesmo naipe) que estiverem no fim das colunas.
  // Não se desfaz: o histórico recomeça daqui.
  function completar(J) {
    const feitas = [];
    for (let c = 0; c < COLUNAS; c++) {
      const col = J.colunas[c];
      while (col.length >= 13) {
        const i = col.length - 13;
        if (valor(J.cartas[col[i]]) !== 13 || !andaJunto(J, c, i)) break;
        const ids = col.splice(i);
        J.fundacao.push({ naipe: naipe(J.cartas[ids[0]]), ids });
        feitas.push({ col: c, ids, virou: virarTopo(J, col) });
      }
    }
    if (feitas.length) {
      J.historico = [];
      if (J.fundacao.length === SEQUENCIAS) J.fim = true;
    }
    return feitas;
  }

  const podeDesfazer = J => !J.fim && J.historico.length > 0;

  function desfazer(J) {
    if (!podeDesfazer(J)) return null;
    const op = J.historico.pop();
    if (op.t === 'm') {
      const de = J.colunas[op.de];
      if (op.virou) J.aberta[topo(de)] = 0;
      de.push(...J.colunas[op.para].splice(-op.n));
    } else {
      for (let c = COLUNAS - 1; c >= 0; c--) {
        const id = J.colunas[c].pop();
        J.aberta[id] = 0;
        J.monte.push(id);
      }
    }
    J.movimentos++;
    return op;
  }

  // As jogadas que valem a pena, da melhor para a pior (para a dica).
  // Ficam de fora as que não mudam nada: tirar uma carta de cima de outra do mesmo naipe que já a
  // segura, trocar uma carta de lugar entre dois naipes diferentes, ou levar a coluna inteira para uma vazia.
  function jogadas(J) {
    if (J.fim) return [];
    const lista = [];
    for (let de = 0; de < COLUNAS; de++) {
      const col = J.colunas[de];
      if (!col.length) continue;
      for (let i = inicioDoPedaco(J, de); i < col.length; i++) {
        const c = J.cartas[col[i]], n = col.length - i;
        const baixo = i > 0 ? col[i - 1] : null;
        const revela = baixo !== null && !J.aberta[baixo];
        const esvazia = i === 0;
        const preso = baixo !== null && J.aberta[baixo] && valor(J.cartas[baixo]) === valor(c) + 1; // já está sobre um ponto maior
        const presoMesmoNaipe = preso && naipe(J.cartas[baixo]) === naipe(c);
        if (presoMesmoNaipe) continue;
        for (let para = 0; para < COLUNAS; para++) {
          if (!cabe(J, de, i, para)) continue;
          const alvo = J.colunas[para];
          let nota;
          if (!alvo.length) {
            if (esvazia || preso) continue;
            nota = revela ? 40 : 10;
          } else {
            const mesmo = naipe(J.cartas[topo(alvo)]) === naipe(c);
            if (preso && !mesmo) continue;
            if (mesmo && revela) nota = 100;
            else if (mesmo && (esvazia || !preso)) nota = 80;
            else if (revela) nota = 60;
            else if (esvazia) nota = 55;
            else if (mesmo) nota = 50;
            else nota = 20;
          }
          lista.push({ de, i, para, n, nota: nota + n * 0.1 });
        }
      }
    }
    return lista.sort((a, b) => b.nota - a.nota);
  }

  // A dica: as jogadas boas; se não houver, dar cartas; se a coluna vazia impede, uma carta para enchê-la.
  function dicas(J) {
    const l = jogadas(J);
    if (l.length) return l;
    const motivo = motivoSemDar(J);
    if (!motivo) return [{ dar: true }];
    if (motivo === 'vazia') {
      const vazias = [...J.colunas.keys()].filter(c => !J.colunas[c].length);
      const cheias = [...J.colunas.keys()].filter(c => J.colunas[c].length > 1).sort((a, b) => J.colunas[b].length - J.colunas[a].length);
      if (vazias.length && cheias.length) {
        const de = cheias[0];
        return [{ de, i: J.colunas[de].length - 1, para: vazias[0], n: 1, nota: 0, encher: true }];
      }
    }
    return [];
  }

  // Para onde vai a carta clicada: primeiro sobre o mesmo naipe, depois sobre qualquer naipe,
  // por fim numa coluna vazia (se não for a coluna inteira).
  function melhorDestino(J, de, i) {
    if (!andaJunto(J, de, i)) return -1;
    const c = J.cartas[J.colunas[de][i]];
    let outro = -1, vazia = -1;
    for (let k = 1; k < COLUNAS; k++) {
      const para = (de + k) % COLUNAS;
      if (!cabe(J, de, i, para)) continue;
      const alvo = J.colunas[para];
      if (!alvo.length) { if (vazia < 0 && i > 0) vazia = para; continue; }
      if (naipe(J.cartas[topo(alvo)]) === naipe(c)) return para;
      if (outro < 0) outro = para;
    }
    return outro >= 0 ? outro : vazia;
  }

  // Confere se o estado está inteiro (usado nos testes).
  function conferir(J) {
    const vistos = new Set();
    const ver = id => { if (vistos.has(id)) throw new Error('carta repetida ' + id); vistos.add(id); };
    J.colunas.forEach(col => col.forEach(ver));
    J.monte.forEach(ver);
    J.fundacao.forEach(f => f.ids.forEach(ver));
    if (vistos.size !== J.cartas.length) throw new Error('faltam cartas: ' + vistos.size);
    J.monte.forEach(id => { if (J.aberta[id]) throw new Error('carta aberta no monte'); });
    J.colunas.forEach((col, c) => { if (col.length && !J.aberta[topo(col)]) throw new Error('topo fechado na coluna ' + c); });
    J.colunas.forEach((col, c) => { for (let k = 1; k < col.length; k++) if (J.aberta[col[k - 1]] && !J.aberta[col[k]]) throw new Error('fechada sobre aberta na coluna ' + c); });
    if (J.monte.length % COLUNAS) throw new Error('monte quebrado');
    return true;
  }

  return { NIVEIS, PONTOS_INICIO, PONTOS_SEQUENCIA, SEQUENCIAS, COLUNAS, valor, naipe, criar, baralho, pontos, dadasRestantes, andaJunto, inicioDoPedaco, cabe, podeMover, mover, motivoSemDar, dar, completar, podeDesfazer, desfazer, jogadas, dicas, melhorDestino, conferir };
})();
if (typeof module === 'object') module.exports = Spider;
