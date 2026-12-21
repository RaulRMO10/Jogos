// Gerador de jogos: desenha a grade, sorteia os dígitos e só aceita jogos que
// se resolvem por lógica pura (o que também garante que a solução é única).
const Gerador = (() => {
  const sorteio = semente => () => {
    semente = (semente + 0x6D2B79F5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const embaralhar = (r, v) => {
    for (let i = v.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [v[i], v[j]] = [v[j], v[i]];
    }
    return v;
  };

  // Sequências de casas vizinhas, na horizontal (d = 0) e na vertical (d = 1).
  function corridas(g, n) {
    const saida = [];
    for (let d = 0; d < 2; d++) for (let a = 0; a < n; a++) {
      let atual = [];
      for (let b = 0; b <= n; b++) {
        const i = d ? b * n + a : a * n + b;
        if (b < n && g[i]) atual.push(i);
        else { if (atual.length > 1) saida.push({ d, casas: atual }); atual = []; }
      }
    }
    return saida;
  }

  function conectada(g, n) {
    const inicio = g.indexOf(1), visto = new Set([inicio]), fila = [inicio];
    while (fila.length) {
      const i = fila.pop(), c = i % n;
      for (const j of [i - n, i + n, c ? i - 1 : -1, c < n - 1 ? i + 1 : -1])
        if (j >= 0 && j < n * n && g[j] && !visto.has(j)) { visto.add(j); fila.push(j); }
    }
    return visto.size === g.reduce((s, x) => s + x, 0);
  }

  // Num bloco 3x3 cheio toda casa é cruzamento, e ao soltar um número ali não
  // dá para saber se a pessoa quis a fileira deitada ou em pé.
  function temBloco(g, n) {
    for (let l = 0; l + 3 <= n; l++) for (let c = 0; c + 3 <= n; c++) {
      let cheio = true;
      for (let k = 0; k < 9 && cheio; k++) cheio = !!g[(l + Math.floor(k / 3)) * n + c + (k % 3)];
      if (cheio) return true;
    }
    return false;
  }

  function desenhar(r, n, tamanhos, alvo) {
    const ok = new Set(tamanhos), maior = Math.max(...tamanhos);
    const giro = r() < 0.5; // simetria: meia-volta ou espelho
    const par = i => {
      const l = Math.floor(i / n), c = i % n;
      return giro ? (n - 1 - l) * n + n - 1 - c : l * n + n - 1 - c;
    };
    if (maior > n) return null;
    let g = new Array(n * n).fill(0), usados = {};
    const por = (l, c, d, t) => {
      if (l < 0 || c < 0 || (d ? l + t : l + 1) > n || (d ? c + 1 : c + t) > n) return false;
      const novo = g.slice();
      for (let k = 0; k < t; k++) {
        const i = d ? (l + k) * n + c : l * n + c + k;
        novo[i] = novo[par(i)] = 1;
      }
      if (novo.every((x, i) => x === g[i])) return false;
      const cs = corridas(novo, n);
      if (cs.some(s => !ok.has(s.casas.length)) || temBloco(novo, n)) return false;
      g = novo; usados = {};
      for (const s of cs) usados[s.casas.length] = (usados[s.casas.length] || 0) + 1;
      return true;
    };
    for (let k = 0; k < 200 && !g.includes(1); k++) {
      const d = r() < 0.5 ? 1 : 0, lado = Math.floor(r() * n), ini = Math.floor(r() * (n - maior + 1));
      d ? por(ini, lado, 1, maior) : por(lado, ini, 0, maior);
    }
    if (!g.includes(1)) return null;
    let cheias = 0, emVao = 0;
    while (emVao < 250 && cheias < alvo * n * n) {
      const brancas = [];
      g.forEach((x, i) => x && brancas.push(i));
      const i = brancas[Math.floor(r() * brancas.length)], d = r() < 0.5 ? 1 : 0;
      const pesos = tamanhos.map(t => 1 / (1 + (usados[t] || 0)));
      let x = r() * pesos.reduce((a, b) => a + b, 0), q = 0;
      while (q < pesos.length - 1 && (x -= pesos[q]) > 0) q++;
      const t = tamanhos[q], rec = Math.floor(r() * t), l = Math.floor(i / n), c = i % n;
      if (d ? por(l - rec, c, 1, t) : por(l, c - rec, 0, t)) {
        cheias = g.reduce((s, v) => s + v, 0);
        emVao = 0;
      } else emVao++;
    }
    return conectada(g, n) ? g : null;
  }

  function preencher(r, g, vagas, variedade) {
    const digitos = embaralhar(r, [...'0123456789']).slice(0, variedade);
    const semZero = digitos.filter(x => x !== '0');
    const inicios = new Set(vagas.map(v => v.casas[0]));
    for (let k = 0; k < 60; k++) {
      const val = g.map((x, i) => {
        if (!x) return null;
        const de = inicios.has(i) ? semZero : digitos;
        return de[Math.floor(r() * de.length)];
      });
      const nums = vagas.map(v => v.casas.map(i => val[i]).join(''));
      if (new Set(nums).size === nums.length) return nums;
    }
    return null;
  }

  // Joga como uma pessoa: primeiro o que só cabe em um lugar, depois cruza os
  // candidatos entre vagas. Devolve null se travar; senão, o quanto deu trabalho.
  function resolver(vagas, nums, dadas) {
    const casa = {}, cruz = vagas.map(() => []);
    vagas.forEach((v, k) => v.casas.forEach((i, p) => {
      if (casa[i]) { const [t, q] = casa[i]; cruz[k].push([p, t, q]); cruz[t].push([q, k, p]); }
      else casa[i] = [k, p];
    }));
    const cand = vagas.map(v => nums.map((x, i) => i).filter(i => nums[i].length === v.casas.length));
    const posto = new Array(vagas.length).fill(-1), sabido = {};
    let falta = vagas.length, rodadas = 0, cruzadas = 0, opcoes = 0;
    const colocar = (k, n) => {
      if (posto[k] >= 0) return;
      posto[k] = n; cand[k] = [n]; falta--;
      vagas[k].casas.forEach((i, p) => { sabido[i] = nums[n][p]; });
      cand.forEach((c, j) => { if (j !== k) cand[j] = c.filter(x => x !== n); });
    };
    dadas.forEach(k => colocar(k, k));
    while (falta) {
      vagas.forEach((v, k) => {
        if (posto[k] < 0) cand[k] = cand[k].filter(n => v.casas.every((i, p) => !sabido[i] || sabido[i] === nums[n][p]));
      });
      const certos = [];
      cand.forEach((c, k) => { if (posto[k] < 0 && c.length === 1) certos.push([k, c[0]]); });
      const onde = {};
      cand.forEach((c, k) => { if (posto[k] < 0) c.forEach(n => (onde[n] = onde[n] || []).push(k)); });
      for (const n in onde) if (onde[n].length === 1) certos.push([onde[n][0], +n]);
      if (certos.length) {
        rodadas++; opcoes += certos.length;
        certos.forEach(([k, n]) => colocar(k, n));
        continue;
      }
      let mudou = false;
      cand.forEach((c, k) => {
        if (posto[k] >= 0) return;
        for (const [p, t, q] of cruz[k]) {
          const pode = new Set(cand[t].map(n => nums[n][q]));
          const novo = cand[k].filter(n => pode.has(nums[n][p]));
          if (novo.length < cand[k].length) { cand[k] = novo; mudou = true; }
        }
      });
      if (!mudou) return null;
      cruzadas++;
    }
    return { nota: rodadas + cruzadas * 4, rodadas, cruzadas };
  }

  // Dificuldade de 0 a 1000, medida no jogo pronto: quantas opções cada vaga tem
  // no começo, quanto raciocínio encadeado ele exige e o quanto os números se parecem.
  function medir(vagas, nums, dadas, nota) {
    const livres = nums.filter((x, k) => !dadas.includes(k)), grupo = {};
    livres.forEach(x => { grupo[x.length] = (grupo[x.length] || 0) + 1; });
    const busca = livres.reduce((s, x) => s + Math.log2(1 + grupo[x.length]) * (0.7 + 0.06 * x.length), 0);
    const digitos = new Set(nums.join('')).size;
    const esforco = busca * (1 + Math.min(nota, 25) / 40) * (1 + (10 - digitos) * 0.06);
    return Math.round(1000 * (1 - Math.exp(-esforco / 130)));
  }

  // Escolhe os números que já vêm preenchidos. porte 0 = o mais curto, 1 = o mais longo.
  function sortearDadas(r, vagas, quantas, porte) {
    const ordem = embaralhar(r, vagas.map((v, k) => k)).sort((a, b) => vagas[a].casas.length - vagas[b].casas.length);
    const saida = [];
    while (saida.length < quantas && ordem.length) saida.push(ordem.splice(Math.round(porte * (ordem.length - 1)), 1)[0]);
    return saida;
  }

  function umJogo(r, cfg) {
    const base = Math.max(cfg.n, Math.max(...cfg.tamanhos) + 1);
    let g = null, vagas = [], n = base;
    // Fica com a grade mais cheia de algumas tentativas. Certos tamanhos só
    // fecham com lado par ou ímpar, por isso tenta também o vizinho.
    for (const lado of [base, base + 1, base - 1]) {
      for (let k = 0, boas = 0; k < 30 && boas < 4; k++) {
        const novo = desenhar(r, lado, cfg.tamanhos, cfg.densidade);
        if (!novo) continue;
        const cs = corridas(novo, lado);
        boas++;
        if (cs.length > vagas.length) { g = novo; vagas = cs; n = lado; }
      }
      if (vagas.length >= 6) break;
    }
    if (vagas.length < 4) return null;
    for (let extra = 0; extra < 8; extra++) for (let k = 0; k < 3; k++) {
      const nums = preencher(r, g, vagas, Math.min(10, cfg.variedade + extra));
      if (!nums) continue;
      const dadas = sortearDadas(r, vagas, cfg.dadas + extra * Math.ceil(vagas.length / 40), cfg.porte);
      if (dadas.length > vagas.length / 2) return null;
      const res = resolver(vagas, nums, dadas);
      if (res) return { n, vagas, nums, dadas, dif: medir(vagas, nums, dadas, res.nota) };
    }
    return null;
  }

  // Corta as bordas vazias e deixa o jogo pronto para ir à tela e ao salvamento.
  function aparar(j) {
    const todas = j.vagas.flatMap(v => v.casas), L = todas.map(i => Math.floor(i / j.n)), C = todas.map(i => i % j.n);
    const l0 = Math.min(...L), c0 = Math.min(...C), linhas = Math.max(...L) - l0 + 1, colunas = Math.max(...C) - c0 + 1;
    const conv = i => (Math.floor(i / j.n) - l0) * colunas + (i % j.n) - c0;
    return {
      linhas, colunas, dadas: j.dadas, dif: j.dif,
      vagas: j.vagas.map((v, k) => ({ d: v.d, casas: v.casas.map(conv), num: j.nums[k] })),
    };
  }

  // Sorteia vários jogos e fica com o de dificuldade mais próxima do alvo da fase.
  function gerar(cfg, semente = Math.floor(Math.random() * 2 ** 31)) {
    const r = sorteio(semente), opcoes = [], fim = Date.now() + (cfg.prazo || 800);
    const erro = j => Math.abs(j.dif - cfg.alvo) + (j.dif > (cfg.piso || 0) ? 0 : 1000);
    let densidade = cfg.alvo ? 0.42 + cfg.alvo / 5000 : cfg.densidade;
    for (let k = 0; k < 80 && opcoes.length < (cfg.alvo ? 24 : 7); k++) {
      const j = umJogo(r, { ...cfg, densidade });
      if (j) opcoes.push(j);
      // Saiu fácil demais, enche mais a grade; saiu difícil demais, esvazia.
      if (j && cfg.alvo) densidade = Math.min(0.66, Math.max(0.36, densidade + (cfg.alvo - j.dif) / 2500 + (r() - 0.5) * 0.03));
      if (opcoes.length && (Date.now() > fim || (cfg.alvo && j && erro(j) <= 6))) break;
    }
    if (!opcoes.length) return null;
    opcoes.sort((a, b) => (cfg.alvo ? erro(a) - erro(b) : a.dif - b.dif));
    return aparar(opcoes[cfg.alvo ? 0 : Math.round(cfg.exigencia * (opcoes.length - 1))]);
  }

  const intervalo = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k);

  // menor e maior número de dígitos, variedade de algarismos (menos = números mais parecidos), lados das 5 fases
  const SABORES = [
    [3, 6, 10, [12, 12, 13, 13, 13]], [3, 7, 9, [14, 14, 14, 14, 14]], [3, 8, 8, [15, 15, 15, 15, 16]], [3, 9, 7, [16, 16, 16, 16, 17]],
    [3, 10, 7, [17, 17, 18, 18, 18]], [4, 10, 6, [19, 19, 19, 19, 19]], [4, 10, 5, [19, 19, 19, 20, 20]], [5, 10, 4, [20, 20, 20, 20, 20]],
  ];

  const CURVA = [[1, 480], [5, 570], [10, 620], [15, 660], [20, 700], [25, 735], [30, 765], [35, 795], [40, 820], [80, 880]];
  function alvo(nivel) {
    for (let k = 1; k < CURVA.length; k++) {
      const [a, da] = CURVA[k - 1], [b, db] = CURVA[k];
      if (nivel <= b) return Math.round(da + (db - da) * (nivel - a) / (b - a));
    }
    return 880;
  }

  // 8 sabores de 5 fases, com tabuleiros e números cada vez maiores. Depois da 40, segue sem fim.
  function fase(nivel) {
    const [menor, maior, variedade, lados] = SABORES[Math.min(7, Math.floor((nivel - 1) / 5))];
    return {
      n: nivel > 40 ? 20 : lados[(nivel - 1) % 5],
      tamanhos: intervalo(menor, maior),
      variedade: nivel > 55 ? 3 : variedade,
      dadas: 1,
      porte: Math.max(0, 1 - nivel / 35),
      alvo: alvo(nivel),
      prazo: nivel > 20 ? 1300 : 900,
    };
  }

  function livre(tamanhos, tabuleiro, dificuldade) {
    const x = { facil: 0, medio: 0.5, dificil: 1 }[dificuldade];
    return {
      // Só números curtos num tabuleiro grande demora demais para gerar, por isso o teto.
      n: Math.min({ pequeno: 13, medio: 16, grande: 19 }[tabuleiro], { 3: 11, 4: 15 }[Math.max(...tamanhos)] || 19),
      tamanhos: [...tamanhos].sort((a, b) => a - b),
      densidade: 0.6, variedade: [10, 8, 6][x * 2], dadas: x ? 1 : 2, porte: 1 - x, exigencia: x,
    };
  }

  return { gerar, fase, livre };
})();
if (typeof module !== 'undefined') module.exports = Gerador;
