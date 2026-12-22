// Busca rápida do que falta numa mão: o máximo de cartas naturais que cabem em 3 trincas
// (bater de 9) ou em 2 trincas + 1 dobra (bater de 10), e quais cartas ajudariam.
// Vem do simulador da Caxeta; é o que os bots e as dicas usam para pensar.
const Busca = (() => {
  const { NT, JOKER, TRINCAS, DOBRAS, valorDe, naipeDe } = Regras;

  // Jogos guardados em vetores planos: tipos distintos de cada jogo e quantas vagas de cada tipo.
  class ListaJogos {
    constructor(jogos) {
      this.jogos = jogos;
      this.n = jogos.length;
      const ini = [0], tipos = [], cont = [];
      const porTipo = Array.from({ length: NT }, () => []);
      jogos.forEach((j, id) => {
        const m = new Map();
        for (const t of j.slots) m.set(t, (m.get(t) || 0) + 1);
        for (const [t, c] of m) { tipos.push(t); cont.push(c); porTipo[t].push(id); }
        ini.push(tipos.length);
      });
      this.ini = Int32Array.from(ini);
      this.tipos = Int8Array.from(tipos);
      this.cont = Int8Array.from(cont);
      this.porTipo = porTipo.map(l => Int16Array.from(l));
      this.marca = new Int32Array(this.n);
      this.geracao = 0;
      this.tmp = new Int16Array(this.n);
      this.tmpM = new Int8Array(this.n);
      // candidatos da última montagem, do que mais casa para o que menos casa; no fim o jogo vazio (-1)
      this.cand = new Int16Array(this.n + 1);
      this.m = new Int8Array(this.n + 1);
      this.nc = 0;
    }

    montar(h) {
      const g = ++this.geracao;
      let n = 0;
      for (let t = 0; t < NT; t++) {
        if (h[t] === 0) continue;
        const l = this.porTipo[t];
        for (let i = 0; i < l.length; i++) {
          const id = l[i];
          if (this.marca[id] !== g) { this.marca[id] = g; this.tmp[n++] = id; }
        }
      }
      const baldes = [0, 0, 0, 0, 0];
      for (let i = 0; i < n; i++) {
        const id = this.tmp[i];
        let m = 0;
        for (let k = this.ini[id], f = this.ini[id + 1]; k < f; k++) {
          const ht = h[this.tipos[k]], c = this.cont[k];
          m += ht < c ? ht : c;
        }
        this.tmpM[i] = m;
        baldes[m]++;
      }
      const pos = [0, 0, 0, 0, 0];
      for (let m = 4, p = 0; m >= 1; m--) { pos[m] = p; p += baldes[m]; }
      for (let i = 0; i < n; i++) {
        const m = this.tmpM[i], p = pos[m]++;
        this.cand[p] = this.tmp[i];
        this.m[p] = m;
      }
      this.cand[n] = -1;
      this.m[n] = 0;
      this.nc = n + 1;
    }
  }

  // Testa as combinações de jogos que usam cartas da mão, das mais promissoras para as menos,
  // cortando o que não pode ganhar. Com querOuts, marca os tipos de carta que, se comprados,
  // aumentam o máximo. Com querCombo, guarda a combinação de jogos que deu o máximo.
  class Buscador {
    constructor(trincas, dobras) {
      this.T = new ListaJogos(trincas);
      this.D = new ListaJogos(dobras);
      this.validos = new Uint8Array(NT);
      for (const j of [...trincas, ...dobras]) for (const t of j.slots) this.validos[t] = 1;
      this.h = new Int8Array(NT);
      this.dem = new Int8Array(NT);
      this.toc = new Int8Array(16);
      this.comboT = new Int16Array(4);
      this.nT = 0;
      this.dobAtual = -1;
      this.querDob = false;
      this.outs = new Uint8Array(NT);
      this.aberto = false;
      this.best = -1;
      this.querOuts = false;
      this.querCombo = false;
      this.combo = [];
    }

    _corta(teto) { return teto < this.best || (!this.querOuts && teto <= this.best); }

    _busca(nTri, nDob) {
      const T = this.T, D = this.D;
      T.montar(this.h);
      this.nT = 0;
      this.querDob = nDob > 0;
      if (!this.querDob) { this.dobAtual = -1; this._tri(nTri, 0, 0); return; }
      D.montar(this.h);
      for (let i = 0; i < D.nc; i++) {
        if (this._corta(D.m[i] + nTri * T.m[0])) break;
        this.dobAtual = D.cand[i];
        this._tri(nTri, 0, D.m[i]);
      }
    }

    _tri(resta, desde, soma) {
      if (resta === 0) { this._combo(); return; }
      const T = this.T;
      for (let i = desde; i < T.nc; i++) {
        if (this._corta(soma + T.m[i] * resta)) break;
        this.comboT[this.nT++] = T.cand[i];
        this._tri(resta - 1, i, soma + T.m[i]);
        this.nT--;
      }
    }

    _combo() {
      const h = this.h, dem = this.dem, toc = this.toc;
      let n = 0, vazio = false;
      const juntar = (L, id) => {
        for (let k = L.ini[id], f = L.ini[id + 1]; k < f; k++) {
          const t = L.tipos[k];
          if (dem[t] === 0) toc[n++] = t;
          dem[t] += L.cont[k];
        }
      };
      if (this.querDob) { if (this.dobAtual < 0) vazio = true; else juntar(this.D, this.dobAtual); }
      for (let i = 0; i < this.nT; i++) {
        const id = this.comboT[i];
        if (id < 0) vazio = true; else juntar(this.T, id);
      }
      let valor = 0;
      for (let q = 0; q < n; q++) { const t = toc[q]; valor += h[t] < dem[t] ? h[t] : dem[t]; }
      if (valor > this.best) {
        this.best = valor;
        if (this.querOuts) { this.outs.fill(0); this.aberto = false; }
        if (this.querCombo) {
          this.combo = [];
          if (this.querDob && this.dobAtual >= 0) this.combo.push(this.D.jogos[this.dobAtual]);
          for (let i = 0; i < this.nT; i++) if (this.comboT[i] >= 0) this.combo.push(this.T.jogos[this.comboT[i]]);
        }
      }
      if (valor === this.best && this.querOuts) {
        for (let q = 0; q < n; q++) { const t = toc[q]; if (dem[t] > h[t]) this.outs[t] = 1; }
        if (vazio) this.aberto = true;
      }
      for (let q = 0; q < n; q++) dem[toc[q]] = 0;
    }

    // hAll: contagem por tipo (coringas incluídos no próprio tipo); J: Jokers.
    // Coringas entram como curinga (W). Retorna quantas vagas ainda faltam preencher.
    avaliar(hAll, J, ctx, nTri, nDob, querOuts = false, querCombo = false) {
      const h = this.h;
      let W = 0;
      for (let t = 0; t < NT; t++) {
        if (ctx.coringa[t]) { W += hAll[t]; h[t] = 0; } else h[t] = hAll[t];
      }
      this.best = -1; this.querOuts = querOuts; this.querCombo = querCombo;
      if (querOuts) { this.outs.fill(0); this.aberto = false; }
      let melhorCombo = null, melhorK = 0, melhor = -1;
      for (let k = 0; k <= J; k++) {
        h[ctx.jt1] = k; h[ctx.jt2] = J - k;
        this._busca(nTri, nDob);
        if (querCombo && this.best > melhor) { melhor = this.best; melhorCombo = this.combo; melhorK = k; }
      }
      h[ctx.jt1] = 0; h[ctx.jt2] = 0;
      this.W = W;
      if (querCombo) { this.combo = melhorCombo || []; this.jokersEmJt1 = melhorK; }
      const vagas = 3 * nTri + 4 * nDob;
      return vagas - Math.min(vagas, this.best + W);
    }

    // A carta c (tipo ou JOKER) aumenta o máximo da última avaliação feita com querOuts?
    ajuda(c, ctx) {
      if (c === JOKER) return !!(this.outs[ctx.jt1] || this.outs[ctx.jt2] || (this.aberto && (this.validos[ctx.jt1] || this.validos[ctx.jt2])));
      if (ctx.coringa[c]) return true;
      return !!(this.outs[c] || (this.aberto && this.validos[c]));
    }
  }

  const GERAL = new Buscador(TRINCAS, DOBRAS);

  // Mão (lista de cartas) para vetor de contagem.
  function contar(mao) {
    const h = new Int8Array(NT);
    let J = 0;
    for (const c of mao) { if (c === JOKER) J++; else h[c]++; }
    return { h, J };
  }

  // Quanto falta (vagas) para bater de 9 e de 10 com estas cartas.
  function falta(mao, ctx) {
    const { h, J } = contar(mao);
    return { d9: GERAL.avaliar(h, J, ctx, 3, 0), d10: GERAL.avaliar(h, J, ctx, 2, 1) };
  }

  // Dá para bater com estas 10 cartas? (de 9 descartando uma, ou de 10)
  function bate(mao10, ctx) {
    const { h, J } = contar(mao10);
    return GERAL.avaliar(h, J, ctx, 3, 0) === 0 || GERAL.avaliar(h, J, ctx, 2, 1) === 0;
  }

  // Arruma a mão para mostrar: os jogos que estão se formando juntos (com os coringas
  // completando os que faltam), depois as cartas soltas por naipe e valor.
  function agrupar(mao, ctx) {
    const { h, J } = contar(mao);
    const d10 = GERAL.avaliar(h, J, ctx, 2, 1, false, true);
    let combo = GERAL.combo;
    const d9 = GERAL.avaliar(h, J, ctx, 3, 0, false, true);
    // mostra o jeito que encaixa mais cartas; empatado, as três trincas
    if (9 - d9 >= 10 - d10) combo = GERAL.combo;
    const resto = mao.slice();
    const tirar = c => { const i = resto.indexOf(c); if (i >= 0) { resto.splice(i, 1); return true; } return false; };
    const grupos = [];
    for (const jogo of combo) {
      const g = [];
      jogo.slots.forEach(s => {
        if (!ctx.coringa[s] && tirar(s)) g.push(s);
      });
      grupos.push({ jogo, cartas: g });
    }
    // coringas: primeiro no próprio lugar, depois onde falta carta, nos jogos mais perto de fechar
    const coringas = resto.filter(c => c === JOKER || ctx.coringa[c]);
    for (const c of coringas) tirar(c);
    for (const g of grupos) g.jogo.slots.forEach(s => {
      if (ctx.coringa[s] && g.cartas.length < g.jogo.tam && coringas.includes(s)) { coringas.splice(coringas.indexOf(s), 1); g.cartas.push(s); }
    });
    grupos.sort((a, b) => (b.cartas.length / b.jogo.tam) - (a.cartas.length / a.jogo.tam));
    // o Joker só entra no lugar da carta do coringa; os coringas entram em qualquer vaga
    for (const g of grupos) {
      if (g.cartas.length < 2) continue;
      const faltam = g.jogo.slots.slice();
      for (const c of g.cartas) { const k = faltam.indexOf(c); if (k >= 0) faltam.splice(k, 1); }
      for (const s of faltam) {
        if (g.cartas.length >= g.jogo.tam) break;
        let k = s === ctx.jt1 || s === ctx.jt2 ? coringas.indexOf(JOKER) : -1;
        if (k < 0) k = coringas.findIndex(c => c !== JOKER);
        if (k < 0) break;
        g.cartas.push(coringas.splice(k, 1)[0]);
      }
    }
    const ordemJogo = g => {
      // dentro do jogo: sequência em ordem; iguais por naipe
      const pos = c => {
        if (c === JOKER || ctx.coringa[c]) return 99;
        if (!g.jogo.seq) return naipeDe(c);
        const i = g.jogo.slots.indexOf(c);
        return i < 0 ? 50 : i;
      };
      return g.cartas.slice().sort((a, b) => pos(a) - pos(b));
    };
    const bons = grupos.filter(g => g.cartas.length >= 2);
    const soltos = [...grupos.filter(g => g.cartas.length < 2).flatMap(g => g.cartas), ...resto];
    soltos.sort((a, b) => naipeDe(a) - naipeDe(b) || valorDe(a) - valorDe(b));
    return { grupos: bons.map(ordemJogo), soltas: [...soltos, ...coringas] };
  }

  return { Buscador, GERAL, contar, falta, bate, agrupar };
})();
if (typeof module === 'object') module.exports = Busca;
