// Sudoku: monta grades com uma solução só, resolve cada uma como uma pessoa resolveria
// (sem chute: só as técnicas que dá para explicar) e mede a dificuldade pelo caminho.
// Roda na página e num Worker: a geração das grades mais duras fica fora da tela.
const Sudoku = (() => {
  // ---------- sorteio com semente (o mesmo do Cruzanúmeros) ----------
  const sorteio = semente => () => {
    semente = (semente + 0x6D2B79F5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const embaralhar = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- a grade ----------
  // Casas 0 a 80, linha por linha. "Casa" no texto do jogo é uma célula; as 27 regiões são linhas, colunas e blocos.
  const LI = new Int8Array(81), CO = new Int8Array(81), BL = new Int8Array(81);
  for (let i = 0; i < 81; i++) { LI[i] = (i / 9) | 0; CO[i] = i % 9; BL[i] = ((i / 27) | 0) * 3 + (((i % 9) / 3) | 0); }
  // Regiões: 0-8 linhas, 9-17 colunas, 18-26 blocos.
  const REG = [];
  for (let k = 0; k < 9; k++) REG.push(Array.from({ length: 9 }, (_, j) => k * 9 + j));
  for (let k = 0; k < 9; k++) REG.push(Array.from({ length: 9 }, (_, j) => j * 9 + k));
  for (let k = 0; k < 9; k++) { const l0 = ((k / 3) | 0) * 3, c0 = (k % 3) * 3; REG.push(Array.from({ length: 9 }, (_, j) => (l0 + ((j / 3) | 0)) * 9 + c0 + (j % 3))); }
  const DE = Array.from({ length: 81 }, (_, i) => [LI[i], 9 + CO[i], 18 + BL[i]]);
  const VIZ = Array.from({ length: 81 }, (_, i) => { const s = new Set(); DE[i].forEach(h => REG[h].forEach(j => j !== i && s.add(j))); return [...s]; });
  const VE = Array.from({ length: 81 }, (_, i) => { const a = new Uint8Array(81); VIZ[i].forEach(j => { a[j] = 1; }); return a; });
  // Blocos primeiro: é onde uma pessoa olha antes.
  const ORDEM = [...Array.from({ length: 9 }, (_, k) => 18 + k), ...Array.from({ length: 18 }, (_, k) => k)];

  const QTD = new Uint8Array(512);
  for (let m = 1; m < 512; m++) QTD[m] = QTD[m >> 1] + (m & 1);
  const bit = d => 1 << (d - 1);
  const DIG = m => 32 - Math.clz32(m); // o algarismo de uma máscara de um bit só
  const lista = m => { const r = []; for (let d = 1; d <= 9; d++) if (m & bit(d)) r.push(d); return r; };

  // ---------- resolvedor rápido (contar soluções e montar grades cheias) ----------
  function contar(g, limite = 2, r = null) {
    const v = Int8Array.from(g), RL = new Int16Array(9), RC = new Int16Array(9), RB = new Int16Array(9);
    for (let i = 0; i < 81; i++) if (v[i]) {
      const b = bit(v[i]);
      if ((RL[LI[i]] | RC[CO[i]] | RB[BL[i]]) & b) return { n: 0, sol: null };
      RL[LI[i]] |= b; RC[CO[i]] |= b; RB[BL[i]] |= b;
    }
    let n = 0, sol = null, nos = 0;
    const busca = () => {
      if (++nos > 2e6) return true; // trava de segurança: nunca acontece numa grade de verdade
      let melhor = -1, menos = 10, mm = 0;
      for (let i = 0; i < 81; i++) if (!v[i]) {
        const m = 511 & ~(RL[LI[i]] | RC[CO[i]] | RB[BL[i]]), q = QTD[m];
        if (q < menos) { menos = q; melhor = i; mm = m; if (q < 2) break; }
      }
      if (melhor < 0) { n++; sol ??= Array.from(v); return n >= limite; }
      if (!menos) return false;
      const ds = lista(mm);
      if (r) embaralhar(ds, r);
      const l = LI[melhor], c = CO[melhor], k = BL[melhor];
      for (const d of ds) {
        const b = bit(d);
        v[melhor] = d; RL[l] |= b; RC[c] |= b; RB[k] |= b;
        if (busca()) return true;
        RL[l] &= ~b; RC[c] &= ~b; RB[k] &= ~b;
      }
      v[melhor] = 0;
      return false;
    };
    busca();
    return { n, sol };
  }

  // Tira os números aos pares opostos (a grade fica simétrica, como nos jornais) enquanto a solução continuar única.
  function cavar(sol, r, simetrica = true) {
    const g = sol.slice();
    const ordem = embaralhar(Array.from({ length: simetrica ? 41 : 81 }, (_, i) => i), r);
    for (const i of ordem) {
      const j = simetrica ? 80 - i : i, a = g[i], b = g[j];
      g[i] = 0; g[j] = 0;
      if (contar(g, 2).n !== 1) { g[i] = a; g[j] = b; }
    }
    return g;
  }

  // ---------- o resolvedor humano ----------
  // Estado: os algarismos postos e, em cada casa vazia, a máscara do que ainda cabe.
  function estado(g, tira = []) {
    const v = Int8Array.from(g), cand = new Int16Array(81);
    for (let i = 0; i < 81; i++) if (!v[i]) { let m = 511; for (const j of VIZ[i]) if (v[j]) m &= ~bit(v[j]); cand[i] = m; }
    for (const [i, d] of tira) if (!v[i]) cand[i] &= ~bit(d);
    return { v, cand };
  }
  function por(E, i, d) { E.v[i] = d; E.cand[i] = 0; for (const j of VIZ[i]) E.cand[j] &= ~bit(d); }
  const onde = (E, h, d) => { const b = bit(d), r = []; for (const i of REG[h]) if (E.cand[i] & b) r.push(i); return r; };
  const temNa = (E, h) => { let m = 0; for (const i of REG[h]) if (E.v[i]) m |= bit(E.v[i]); return m; };

  // Quem impede o algarismo d na casa j (uma casa vizinha que já tem d), para a dica mostrar.
  const quemVe = (E, j, d) => VIZ[j].find(k => E.v[k] === d) ?? -1;

  // As jogadas que põem um número: a última casa da região, o único lugar do número e a única opção da casa.
  function simples(E) {
    const r = [];
    for (let h = 0; h < 27; h++) {
      let vazia = -1, quantas = 0;
      for (const i of REG[h]) if (!E.v[i]) { vazia = i; quantas++; }
      if (quantas === 1) { const falta = 511 & ~temNa(E, h); if (E.cand[vazia] & falta) r.push({ t: 'sobra', i: vazia, d: DIG(falta), casa: h, custo: 4 }); }
    }
    for (const h of ORDEM) {
      const ja = temNa(E, h);
      for (let d = 1; d <= 9; d++) {
        if (ja & bit(d)) continue;
        const p = onde(E, h, d);
        if (p.length === 1) r.push({ t: 'escondido', i: p[0], d, casa: h, custo: h >= 18 ? 6 : 9 });
      }
    }
    for (let i = 0; i < 81; i++) if (!E.v[i] && QTD[E.cand[i]] === 1) r.push({ t: 'sozinho', i, d: DIG(E.cand[i]), custo: 12 });
    return r;
  }

  function combos(arr, n, f) {
    const c = [];
    const vai = s => {
      if (c.length === n) return f(c.slice());
      for (let k = s; k <= arr.length - (n - c.length); k++) { c.push(arr[k]); if (vai(k + 1)) return true; c.pop(); }
      return false;
    };
    return vai(0);
  }

  // Bloco que aponta: o número só cabe numa linha (ou coluna) dentro do bloco, e sai do resto dela.
  // Linha que prende: o número só cabe dentro de um bloco naquela linha, e sai do resto do bloco.
  function travadas(E) {
    for (let k = 18; k < 27; k++) for (let d = 1; d <= 9; d++) {
      const p = onde(E, k, d);
      if (p.length < 2) continue;
      for (const col of [0, 1]) {
        const x = col ? CO[p[0]] : LI[p[0]];
        if (!p.every(i => (col ? CO[i] : LI[i]) === x)) continue;
        const linha = col ? 9 + x : x, tira = onde(E, linha, d).filter(i => BL[i] !== k - 18).map(i => [i, d]);
        if (tira.length) return { t: 'aponta', d, casa: k, linha, base: p, tira, custo: 24 };
      }
    }
    for (let h = 0; h < 18; h++) for (let d = 1; d <= 9; d++) {
      const p = onde(E, h, d);
      if (p.length < 2) continue;
      const k = BL[p[0]];
      if (!p.every(i => BL[i] === k)) continue;
      const tira = onde(E, 18 + k, d).filter(i => (h < 9 ? LI[i] !== h : CO[i] !== h - 9)).map(i => [i, d]);
      if (tira.length) return { t: 'prende', d, casa: h, bloco: 18 + k, base: p, tira, custo: 26 };
    }
    return null;
  }

  // Par, trio ou quadra à vista: n casas que juntas só aceitam n números.
  const CUSTO_NU = [0, 0, 30, 50, 70], CUSTO_OCULTO = [0, 0, 40, 60, 80];
  const nus = n => E => {
    let achou = null;
    for (let h = 0; h < 27 && !achou; h++) {
      const vaz = REG[h].filter(i => !E.v[i] && QTD[E.cand[i]] >= 2 && QTD[E.cand[i]] <= n);
      if (vaz.length < n) continue;
      combos(vaz, n, cs => {
        let m = 0;
        for (const i of cs) m |= E.cand[i];
        if (QTD[m] !== n) return false;
        const tira = [];
        for (const j of REG[h]) if (!E.v[j] && !cs.includes(j) && E.cand[j] & m) for (const d of lista(E.cand[j] & m)) tira.push([j, d]);
        if (!tira.length) return false;
        achou = { t: 'nu', n, casa: h, base: cs, dig: lista(m), tira, custo: CUSTO_NU[n] };
        return true;
      });
    }
    return achou;
  };
  // Par, trio ou quadra escondidos: n números que só cabem em n casas da região.
  const ocultos = n => E => {
    let achou = null;
    for (let h = 0; h < 27 && !achou; h++) {
      const ds = [];
      for (let d = 1; d <= 9; d++) { const q = onde(E, h, d).length; if (q >= 2 && q <= n) ds.push(d); }
      if (ds.length < n) continue;
      combos(ds, n, dd => {
        const cel = new Set();
        for (const d of dd) for (const i of onde(E, h, d)) cel.add(i);
        if (cel.size !== n) return false;
        let m = 0;
        for (const d of dd) m |= bit(d);
        const tira = [];
        for (const i of cel) for (const d of lista(E.cand[i] & ~m)) tira.push([i, d]);
        if (!tira.length) return false;
        achou = { t: 'oculto', n, casa: h, base: [...cel], dig: dd, tira, custo: CUSTO_OCULTO[n] };
        return true;
      });
    }
    return achou;
  };

  // Peixes (X-Wing, Swordfish, Jellyfish): em n linhas o número só cabe nas mesmas n colunas (ou o contrário).
  const CUSTO_PEIXE = { 2: 85, 3: 120, 4: 160 };
  const peixe = n => E => {
    let achou = null;
    for (let d = 1; d <= 9 && !achou; d++) for (const linhas of [true, false]) {
      if (achou) break;
      const bases = [];
      for (let k = 0; k < 9; k++) { const p = onde(E, linhas ? k : 9 + k, d); if (p.length >= 2 && p.length <= n) bases.push([k, p]); }
      if (bases.length < n) continue;
      combos(bases, n, bs => {
        const cob = new Set();
        for (const [, p] of bs) for (const i of p) cob.add(linhas ? CO[i] : LI[i]);
        if (cob.size !== n) return false;
        const usadas = new Set(bs.map(([k]) => k)), tira = [];
        for (const x of cob) for (const i of onde(E, linhas ? 9 + x : x, d)) if (!usadas.has(linhas ? LI[i] : CO[i])) tira.push([i, d]);
        if (!tira.length) return false;
        achou = { t: 'peixe', n, d, linhas, base: bs.flatMap(([, p]) => p), bases: [...usadas].sort((a, b) => a - b).map(k => (linhas ? k : 9 + k)), cobre: [...cob].sort((a, b) => a - b).map(x => (linhas ? 9 + x : x)), tira, custo: CUSTO_PEIXE[n] };
        return true;
      });
    }
    return achou;
  };

  // Asa XY: o meio aceita x ou y, uma ponta x ou z, a outra y ou z. Uma das pontas é z.
  function asaXY(E) {
    for (let p = 0; p < 81; p++) {
      if (E.v[p] || QTD[E.cand[p]] !== 2) continue;
      const [x, y] = lista(E.cand[p]), viz = VIZ[p].filter(j => !E.v[j] && QTD[E.cand[j]] === 2);
      for (const a of viz) {
        if (!(E.cand[a] & bit(x)) || E.cand[a] & bit(y)) continue;
        const z = DIG(E.cand[a] & ~bit(x));
        for (const b of viz) {
          if (b === a || E.cand[b] !== (bit(y) | bit(z))) continue;
          const tira = [];
          for (let i = 0; i < 81; i++) if (i !== p && E.cand[i] & bit(z) && VE[a][i] && VE[b][i]) tira.push([i, z]);
          if (tira.length) return { t: 'asa', d: z, base: [p, a, b], dig: [x, y, z], tira, custo: 95 };
        }
      }
    }
    return null;
  }
  // Asa XYZ: o meio aceita x, y ou z; as pontas, x ou z e y ou z. Quem vê as três não pode ser z.
  function asaXYZ(E) {
    for (let p = 0; p < 81; p++) {
      if (E.v[p] || QTD[E.cand[p]] !== 3) continue;
      const viz = VIZ[p].filter(j => !E.v[j] && QTD[E.cand[j]] === 2 && (E.cand[j] & ~E.cand[p]) === 0);
      for (let s = 0; s < viz.length; s++) for (let t = s + 1; t < viz.length; t++) {
        const a = viz[s], b = viz[t], comum = E.cand[a] & E.cand[b];
        if (QTD[comum] !== 1 || (E.cand[a] | E.cand[b]) !== E.cand[p]) continue;
        const z = DIG(comum), tira = [];
        for (let i = 0; i < 81; i++) if (i !== p && i !== a && i !== b && E.cand[i] & comum && VE[p][i] && VE[a][i] && VE[b][i]) tira.push([i, z]);
        if (tira.length) return { t: 'asa3', d: z, base: [p, a, b], dig: lista(E.cand[p]), tira, custo: 110 };
      }
    }
    return null;
  }

  // Corrente de um número só: elos fortes (o número só cabe em duas casas da região) ligados por casas que se veem.
  // Uma das duas pontas tem o número, então quem vê as duas pontas não pode ter.
  const correnteX = fortes => E => {
    for (let d = 1; d <= 9; d++) {
      const b = bit(d), com = [], forte = new Map();
      for (let i = 0; i < 81; i++) if (E.cand[i] & b) com.push(i);
      for (let h = 0; h < 27; h++) {
        const p = onde(E, h, d);
        if (p.length !== 2) continue;
        for (const [x, y] of [[p[0], p[1]], [p[1], p[0]]]) { if (!forte.has(x)) forte.set(x, new Set()); forte.get(x).add(y); }
      }
      if (forte.size < 4) continue;
      const caminho = [], usado = new Uint8Array(81);
      let achou = null;
      const vai = q => {
        const ponta = caminho.at(-1);
        if (q === fortes) {
          const ini = caminho[0], tira = [];
          for (const i of com) if (!usado[i] && VE[ini][i] && VE[ponta][i]) tira.push([i, d]);
          if (tira.length) { achou = { t: 'correnteX', d, base: caminho.slice(), tira, custo: 90 + 18 * (fortes - 2) }; return true; }
          return false;
        }
        for (const w of com) {
          if (usado[w] || !VE[ponta][w] || !forte.has(w)) continue;
          usado[w] = 1; caminho.push(w);
          for (const s of forte.get(w)) {
            if (usado[s]) continue;
            usado[s] = 1; caminho.push(s);
            if (vai(q + 1)) return true;
            usado[s] = 0; caminho.pop();
          }
          usado[w] = 0; caminho.pop();
        }
        return false;
      };
      for (const [a, os] of forte) {
        for (const o of os) {
          usado[a] = 1; usado[o] = 1; caminho.push(a, o);
          if (vai(1)) return achou;
          usado[a] = 0; usado[o] = 0; caminho.length = 0;
        }
      }
    }
    return null;
  };

  // Corrente de casas com dois números: cada uma passa para a seguinte o número que sobra.
  // Se uma ponta não é z, a outra é. Quem vê as duas pontas não pode ser z.
  const correnteXY = tam => E => {
    const duplas = [];
    for (let i = 0; i < 81; i++) if (!E.v[i] && QTD[E.cand[i]] === 2) duplas.push(i);
    if (duplas.length < tam) return null;
    const caminho = [], usado = new Uint8Array(81);
    let achou = null, z = 0;
    const vai = sai => {
      const ponta = caminho.at(-1);
      for (const w of duplas) {
        if (usado[w] || !VE[ponta][w] || !(E.cand[w] & bit(sai))) continue;
        const prox = DIG(E.cand[w] & ~bit(sai));
        usado[w] = 1; caminho.push(w);
        if (caminho.length === tam) {
          if (prox === z) {
            const tira = [];
            for (let i = 0; i < 81; i++) if (!usado[i] && E.cand[i] & bit(z) && VE[caminho[0]][i] && VE[w][i]) tira.push([i, z]);
            if (tira.length) { achou = { t: 'correnteXY', d: z, base: caminho.slice(), tira, custo: 105 + 16 * (tam - 3) }; return true; }
          }
        } else if (vai(prox)) return true;
        usado[w] = 0; caminho.pop();
      }
      return false;
    };
    for (const a of duplas) for (const d of lista(E.cand[a])) {
      z = d; usado[a] = 1; caminho.push(a);
      if (vai(DIG(E.cand[a] & ~bit(d)))) return achou;
      usado[a] = 0; caminho.pop();
    }
    return null;
  };

  // Da mais simples para a mais difícil. As correntes crescem aos poucos.
  const AVANCADAS = [travadas, nus(2), ocultos(2), nus(3), ocultos(3), peixe(2), correnteX(2), asaXY, asaXYZ, nus(4), ocultos(4), peixe(3),
    correnteXY(4), correnteX(3), correnteXY(5), correnteX(4), correnteXY(6), peixe(4), correnteXY(7), correnteX(5), correnteXY(8)];

  function avancada(E) { for (const f of AVANCADAS) { const p = f(E); if (p) return p; } return null; }
  const aplicar = (E, p) => { if (p.d && p.i !== undefined && !p.tira) por(E, p.i, p.d); else for (const [i, d] of p.tira) E.cand[i] &= ~bit(d); };

  // ---------- dificuldade ----------
  // Resolve do jeito humano, um passo de cada vez. Pesa o passo mais difícil, a soma dos passos
  // e quantas jogadas certas havia em cada momento (com poucas à vista, achar a próxima é mais duro).
  function avaliar(g) {
    const E = estado(g), vazias = g.filter(x => !x).length, usou = {};
    let soma = 0, pico = 0, aperto = 0, postas = 0, avancadas = 0, voltas = 0;
    while (postas < vazias) {
      if (++voltas > 400) return null;
      const s = simples(E);
      if (s.length) {
        const casas = new Set(s.map(x => x.i)).size, m = s.reduce((a, b) => (b.custo < a.custo ? b : a));
        soma += m.custo; aperto += 1 / casas;
        por(E, m.i, m.d); postas++;
        usou[m.t] = (usou[m.t] || 0) + 1;
        continue;
      }
      const p = avancada(E);
      if (!p) return null;
      aplicar(E, p);
      soma += p.custo; pico = Math.max(pico, p.custo); avancadas++;
      const nome = p.n ? p.t + p.n : p.t;
      usou[nome] = (usou[nome] || 0) + 1;
    }
    const bruto = soma / vazias * 9 + aperto / vazias * 160 + pico * 2.6 + Math.min(avancadas, 30) * 9 + (vazias - 45) * 2;
    return { dif: Math.max(1, Math.min(999, Math.round(1000 * (1 - Math.exp(-bruto / 520))))), pico, avancadas, usou };
  }

  // ---------- gerar ----------
  // Sorteia várias grades e fica com a de dificuldade mais perto do alvo, sem ficar abaixo do piso se der.
  // Com cfg.fixo o relógio não entra na conta: a mesma semente dá sempre a mesma grade.
  // Para as grades mais leves, devolve números aos pares até a dificuldade baixar ao alvo.
  function facilitar(g, sol, r, alvo, simetrica) {
    const vazias = embaralhar(g.map((x, i) => i).filter(i => !g[i] && (!simetrica || i <= 80 - i)), r);
    let a = avaliar(g);
    for (const i of vazias) {
      if (a.dif <= alvo) break;
      g[i] = sol[i]; if (simetrica) g[80 - i] = sol[80 - i];
      a = avaliar(g);
    }
    return a;
  }

  function gerar(cfg, semente = Math.floor(Math.random() * 2 ** 31)) {
    const r = sorteio(semente), fim = Date.now() + (cfg.prazo || 1500), simetrica = cfg.simetrica !== false;
    let melhor = null, nota = Infinity, tentativas = 0;
    const max = cfg.fixo || 6000;
    while (tentativas < max && (cfg.fixo || tentativas < 2 || Date.now() < fim)) {
      tentativas++;
      const sol = contar(Array(81).fill(0), 1, r).sol, g = cavar(sol, r, simetrica);
      let a = avaliar(g);
      if (!a) continue;
      if (cfg.alvo < 260 && a.dif > cfg.alvo) a = facilitar(g, sol, r, cfg.alvo, simetrica);
      const abaixo = cfg.piso && a.dif < cfg.piso ? 300 + cfg.piso - a.dif : 0;
      const n = Math.abs(a.dif - cfg.alvo) + abaixo;
      if (n < nota) { nota = n; melhor = { g, sol, ...a, dadas: g.filter(Boolean).length, semente }; }
      if (nota <= (cfg.folga ?? 12)) break;
    }
    if (melhor) melhor.tentativas = tentativas;
    return melhor;
  }

  // ---------- fases, desafio do dia e jogo livre ----------
  // Dificuldade-alvo por fase: sobe depressa no começo e continua subindo sem teto (chega perto de 1000, nunca nele).
  const alvo = nivel => Math.round(1000 - 880 * Math.exp(-(nivel - 1) / 40));
  // 8 cores de azulejo com 5 fases cada. Depois da 40 elas voltam, mais duras, e as grades perdem a simetria.
  function fase(nivel) {
    const volta = Math.floor((nivel - 1) / 40);
    return { alvo: alvo(nivel), prazo: 1200 + Math.min(4000, nivel * 60), simetrica: volta < 1 };
  }
  const DIA = [760, 240, 340, 430, 520, 600, 680]; // domingo, segunda... sábado
  function diario(data) {
    return { alvo: DIA[data.getDay()], fixo: 500, folga: 25, semente: data.getFullYear() * 10000 + (data.getMonth() + 1) * 100 + data.getDate() + 7777 };
  }
  const LIVRE = { facil: 150, medio: 330, dificil: 480, muito: 620, mestre: 760, lendario: 880 };
  const livre = dif => ({ alvo: LIVRE[dif] ?? 330, prazo: dif === 'lendario' ? 6000 : dif === 'mestre' ? 4000 : 1800 });
  // O nome da faixa de dificuldade, para mostrar ao lado do número.
  const faixa = dif => (dif < 200 ? 'Fácil' : dif < 350 ? 'Médio' : dif < 500 ? 'Difícil' : dif < 650 ? 'Muito difícil' : dif < 800 ? 'Mestre' : 'Lendário');

  // ---------- a dica ----------
  // Parte do que está certo na grade (mais o que dicas anteriores já riscaram) e acha o passo mais simples.
  // Prefere casas que a pessoa ainda não preencheu e perto da casa escolhida.
  function pista(digitos, tira = [], { escolhida = -1, ocupadas = [] } = {}) {
    const E = estado(digitos, tira);
    for (let i = 0; i < 81; i++) if (!E.v[i] && !E.cand[i]) return null;
    const s = simples(E);
    if (s.length) {
      const ocup = new Set(ocupadas);
      const peso = x => x.custo + (ocup.has(x.i) ? 40 : 0) - (escolhida >= 0 && (x.i === escolhida ? 6 : VE[escolhida][x.i] ? 3 : 0));
      const p = s.reduce((a, b) => (peso(b) < peso(a) ? b : a));
      if (p.t === 'escondido') {
        // As outras casas vazias da região e quem impede o número em cada uma.
        p.ve = [...new Set(REG[p.casa].filter(j => j !== p.i && !E.v[j]).map(j => quemVe(E, j, p.d)).filter(k => k >= 0))];
        p.riscadas = REG[p.casa].filter(j => j !== p.i && !E.v[j] && quemVe(E, j, p.d) < 0).length;
      }
      if (p.t === 'sozinho') {
        let vistos = 0;
        for (const j of VIZ[p.i]) if (E.v[j]) vistos |= bit(E.v[j]);
        p.vistos = lista(vistos); p.saiu = lista(511 & ~vistos & ~bit(p.d));
      }
      return p;
    }
    // Nas técnicas que riscam números, a dica mostra o que cabe em cada casa envolvida.
    const p = avancada(E);
    if (p) { p.cand = {}; for (const i of [...p.base, ...p.tira.map(([i]) => i)]) p.cand[i] = lista(E.cand[i]); }
    return p;
  }

  // ---------- os textos da dica ----------
  const BLOCO = ['de cima à esquerda', 'de cima, no meio', 'de cima à direita', 'do meio à esquerda', 'do centro', 'do meio à direita', 'de baixo à esquerda', 'de baixo, no meio', 'de baixo à direita'];
  const na = h => (h < 9 ? `na linha ${h + 1}` : h < 18 ? `na coluna ${h - 8}` : `no bloco ${BLOCO[h - 18]}`);
  const da = h => (h < 9 ? `da linha ${h + 1}` : h < 18 ? `da coluna ${h - 8}` : `do bloco ${BLOCO[h - 18]}`);
  const Na = h => { const t = na(h); return t[0].toUpperCase() + t.slice(1); };
  const e = xs => (xs.length === 1 ? `${xs[0]}` : `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}`);
  const QUANTAS = { 2: 'duas', 3: 'três', 4: 'quatro' };
  const NOME = {
    sobra: 'A última que falta', escondido: 'O único lugar', sozinho: 'A única opção', aponta: 'O bloco aponta', prende: 'A linha prende o bloco',
    nu2: 'Par à vista', nu3: 'Trio à vista', nu4: 'Quadra à vista', oculto2: 'Par escondido', oculto3: 'Trio escondido', oculto4: 'Quadra escondida',
    peixe2: 'X-Wing', peixe3: 'Peixe-espada', peixe4: 'Água-viva', asa: 'Asa XY', asa3: 'Asa XYZ', correnteX: 'Corrente de um número', correnteXY: 'Corrente de pares',
  };
  const nome = p => NOME[p.n ? p.t + p.n : p.t];

  function explicar(p) {
    switch (p.t) {
      case 'sobra': return `${Na(p.casa)} só falta uma casa, e o número que falta é o ${p.d}.`;
      case 'escondido': return `${Na(p.casa)}, o ${p.d} só cabe nesta casa: as outras casas vazias ${p.casa < 18 ? 'dela' : 'dele'} já veem um ${p.d}${p.riscadas ? ` ou já perderam o ${p.d} num passo anterior` : ''} (veja os destacados).`;
      case 'sozinho': return `Esta casa já vê ${e(p.vistos)} na linha, na coluna e no bloco${p.saiu.length ? `, e o ${e(p.saiu)} já ${p.saiu.length > 1 ? 'saíram' : 'saiu'} dela num passo anterior` : ''}. Só sobra o ${p.d}.`;
      case 'aponta': return `${Na(p.casa)}, o ${p.d} só pode estar ${na(p.linha)}. Seja qual for a casa, ${p.linha < 9 ? 'essa linha' : 'essa coluna'} já tem o seu ${p.d} dentro do bloco, então o ${p.d} sai do resto ${p.linha < 9 ? 'dela' : 'dela'}.`;
      case 'prende': return `${Na(p.casa)}, o ${p.d} só pode estar dentro do bloco ${BLOCO[p.bloco - 18]}. Então esse bloco já tem o seu ${p.d} ${p.casa < 9 ? 'nessa linha' : 'nessa coluna'}, e o ${p.d} sai das outras casas do bloco.`;
      case 'nu': return `Estas ${QUANTAS[p.n]} casas ${na(p.casa)} só aceitam ${e(p.dig)}. Esses números ficam com elas, então saem das outras casas ${da(p.casa)}.`;
      case 'oculto': return `${Na(p.casa)}, ${p.n === 2 ? 'o' : 'os'} ${e(p.dig)} só cabem nestas ${QUANTAS[p.n]} casas. Então elas ficam com esses números, e qualquer outro número sai delas.`;
      case 'peixe': {
        const L = p.linhas, bases = p.bases.map(h => (L ? h + 1 : h - 8)), cob = p.cobre.map(h => (L ? h - 8 : h + 1));
        return `${nome(p)}: nas ${L ? 'linhas' : 'colunas'} ${e(bases)}, o ${p.d} só cabe nas ${L ? 'colunas' : 'linhas'} ${e(cob)}. Cada uma dessas ${L ? 'linhas' : 'colunas'} precisa do seu ${p.d}, e elas usam justamente essas ${QUANTAS[p.n]} ${L ? 'colunas' : 'linhas'}. Então o ${p.d} sai do resto delas.`;
      }
      case 'asa': { const [x, y, z] = p.dig; return `Asa XY: a casa do meio aceita ${x} ou ${y}. Se for ${x}, uma ponta vira ${z}; se for ${y}, a outra ponta vira ${z}. De um jeito ou de outro, uma ponta tem o ${z}, então quem vê as duas pontas não pode ser ${z}.`; }
      case 'asa3': return `Asa XYZ: a casa do meio aceita ${e(p.dig)}, e cada ponta aceita o ${p.d} e mais um desses. Qualquer que seja o número do meio, o ${p.d} fica no meio ou numa das pontas. Quem vê as três casas não pode ser ${p.d}.`;
      case 'correnteX': return `Siga o ${p.d} pela corrente: em cada elo, uma das duas casas tem que ser ${p.d}, porque é o único lugar dele naquela região. Puxando de uma ponta até a outra, uma das duas pontas fica com o ${p.d}. Quem vê as duas pontas não pode ser ${p.d}.`;
      case 'correnteXY': return `Cada casa desta corrente aceita só dois números e passa o que sobra para a seguinte. Se a primeira ponta não for ${p.d}, a corrente vai virando casa por casa até a outra ponta ser ${p.d}. Então uma das pontas é ${p.d}, e quem vê as duas não pode ser ${p.d}.`;
    }
    return '';
  }

  const api = { gerar, avaliar, fase, diario, livre, faixa, pista, explicar, nome, contar, estado, REG, VIZ, VE, LI, CO, BL, bit, lista, alvo };

  // Dentro de um Worker: recebe o pedido, gera e devolve.
  if (typeof document === 'undefined' && typeof postMessage === 'function' && typeof importScripts === 'function') {
    onmessage = ({ data }) => postMessage({ id: data.id, p: gerar(data.cfg, data.semente) });
  }
  return api;
})();
if (typeof module === 'object') module.exports = Sudoku;
