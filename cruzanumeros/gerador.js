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
  // Com primeiro = true, para na primeira rodada que tem jogada certa e conta quais são (é a dica).
  function resolver(vagas, nums, dadas, primeiro = false) {
    const casa = {}, cruz = vagas.map(() => []);
    vagas.forEach((v, k) => v.casas.forEach((i, p) => {
      if (casa[i]) { const [t, q] = casa[i]; cruz[k].push([p, t, q]); cruz[t].push([q, k, p]); }
      else casa[i] = [k, p];
    }));
    const cand = vagas.map(v => nums.map((x, i) => i).filter(i => nums[i].length === v.casas.length));
    const posto = new Array(vagas.length).fill(-1), sabido = {};
    let falta = vagas.length, rodadas = 0, cruzadas = 0, esforco = 0, cruzou = false;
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
      // Quanto há para olhar: todas as opções de todas as fileiras abertas.
      let olhar = 0;
      cand.forEach((c, k) => { if (posto[k] < 0) olhar += c.length; });
      const certos = [], visto = new Set();
      cand.forEach((c, k) => { if (posto[k] < 0 && c.length === 1) { certos.push([k, c[0], 'so']); visto.add(k); } });
      const onde = {};
      cand.forEach((c, k) => { if (posto[k] < 0) c.forEach(n => (onde[n] = onde[n] || []).push(k)); });
      for (const n in onde) if (onde[n].length === 1 && !visto.has(onde[n][0])) { certos.push([onde[n][0], +n, 'um']); visto.add(onde[n][0]); }
      if (certos.length) {
        if (primeiro) return { certos, cruzou };
        // Achar a primeira jogada certa custa olhar / quantas há; achar todas, olhar × (1 + 1/2 + ... + 1/n).
        let h = 0;
        for (let x = 1; x <= certos.length; x++) h += 1 / x;
        esforco += olhar * h;
        rodadas++;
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
      // Sem jogada direta: comparar os cruzamentos é bem mais trabalhoso.
      esforco += 3 * olhar;
      cruzadas++; cruzou = true;
    }
    return primeiro ? null : { rodadas, cruzadas, esforco };
  }

  // Dificuldade de 0 a 1000, a partir do esforço do resolvedor. Algarismos repetidos
  // deixam os números parecidos e pesam um pouco mais. A escala nunca chega a 1000.
  function medir(nums, res) {
    const digitos = new Set(nums.join('')).size;
    const e = res.esforco * (1 + (10 - digitos) * 0.04);
    return Math.round(1000 * (1 - Math.exp(-((e / 1900) ** 0.45))));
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
      if (res) return { n, vagas, nums, dadas, dif: medir(nums, res), cruzadas: res.cruzadas };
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
  // Fases altas preferem jogos que obrigam a cruzar opções (cfg.cruzar vezes, no mínimo).
  // Com cfg.fixo o relógio não entra na conta: a mesma semente dá sempre o mesmo jogo.
  function gerar(cfg, semente = Math.floor(Math.random() * 2 ** 31)) {
    const r = sorteio(semente), opcoes = [], fim = Date.now() + (cfg.prazo || 800);
    const erro = j => Math.abs(j.dif - cfg.alvo) + (j.dif > (cfg.piso || 0) ? 0 : 1000) + Math.max(0, (cfg.cruzar || 0) - j.cruzadas) * 12;
    let densidade = cfg.alvo ? 0.4 + cfg.alvo / 5000 : cfg.densidade;
    for (let k = 0; k < 80 && opcoes.length < (cfg.alvo ? 24 : 7); k++) {
      const j = umJogo(r, { ...cfg, densidade });
      if (j) opcoes.push(j);
      // Saiu fácil demais, enche mais a grade; saiu difícil demais, esvazia.
      if (j && cfg.alvo) densidade = Math.min(0.68, Math.max(0.34, densidade + (cfg.alvo - j.dif) / 2500 + (r() - 0.5) * 0.03));
      if (opcoes.length && ((!cfg.fixo && Date.now() > fim) || (cfg.alvo && j && erro(j) <= 6))) break;
    }
    if (!opcoes.length) return null;
    opcoes.sort((a, b) => (cfg.alvo ? erro(a) - erro(b) : a.dif - b.dif));
    return aparar(opcoes[cfg.alvo ? 0 : Math.round(cfg.exigencia * (opcoes.length - 1))]);
  }

  // Para a dica: com as fileiras que já estão certas, quais a lógica resolve agora.
  function pista(vagas, certas) {
    return resolver(vagas, vagas.map(v => v.num), certas, true);
  }

  const intervalo = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k);

  // O que mais pesa não é o tamanho dos números, e sim quantos números do mesmo
  // tamanho disputam cada fileira. Por isso os sabores alternam faixas largas com
  // faixas estreitas (muitos números parecidos) e vão tirando as portas de entrada.
  // tamanhos, variedade de algarismos, lados das 5 fases, números prontos, porte do pronto, cruzamentos exigidos
  const SABORES = [
    [[3, 6], 10, [12, 12, 13, 13, 13], 1, 1, 0],
    [[3, 7], 9, [13, 14, 14, 14, 14], 1, 0.8, 0],
    [[4, 6], 8, [14, 14, 15, 15, 15], 1, 0.5, 1],
    [[3, 8], 7, [15, 16, 16, 16, 16], 1, 0.3, 1],
    [[5, 7], 6, [16, 16, 17, 17, 17], 1, 0, 2],
    [[4, 9], 5, [17, 18, 18, 18, 18], 1, 0, 2],
    [[4, 6], 5, [18, 18, 18, 19, 19], 0, 0, 3],
    [[4, 8], 4, [19, 19, 20, 20, 20], 0, 0, 3],
  ];

  // Dificuldade-alvo por fase. Sobe rápido no começo e continua subindo sem teto.
  const CURVA = [[1, 430], [5, 500], [10, 580], [15, 640], [20, 690], [25, 735], [30, 775], [35, 810], [40, 840],
    [60, 885], [80, 915], [120, 945], [200, 970], [400, 985]];
  function alvo(nivel) {
    for (let k = 1; k < CURVA.length; k++) {
      const [a, da] = CURVA[k - 1], [b, db] = CURVA[k];
      if (nivel <= b) return Math.round(da + (db - da) * (nivel - a) / (b - a));
    }
    return 985;
  }

  // 8 sabores de 5 fases. Depois da 40 os sabores voltam (volta 2, 3...) com tabuleiros
  // maiores, menos algarismos, nenhum número pronto e mais cruzamentos.
  function fase(nivel) {
    const [faixa, variedade, lados, dadas, porte, cruzar] = SABORES[Math.floor((nivel - 1) / 5) % 8];
    const volta = Math.floor((nivel - 1) / 40);
    return {
      n: volta ? Math.min(21, 18 + volta + (nivel % 5 > 2)) : lados[(nivel - 1) % 5],
      tamanhos: intervalo(...faixa),
      variedade: volta ? Math.max(3, 5 - volta) : variedade,
      dadas: volta ? 0 : dadas,
      porte: volta ? 0 : porte,
      cruzar: volta ? 3 + volta : cruzar,
      alvo: alvo(nivel),
      prazo: nivel > 80 ? 2000 : nivel > 20 ? 1400 : 900,
    };
  }

  // Desafio do dia: o mesmo jogo para o dia inteiro, mais fácil na segunda e mais duro no domingo.
  const SEMANA = [ // domingo primeiro, como o getDay()
    [[4, 6], 3, 20, 0, 960, 4], [[3, 7], 8, 14, 1, 640, 1], [[4, 6], 7, 15, 1, 720, 1], [[3, 8], 6, 16, 1, 780, 2],
    [[5, 7], 5, 17, 1, 830, 2], [[4, 7], 4, 18, 0, 880, 3], [[4, 6], 4, 19, 0, 925, 3],
  ];
  function diario(data) {
    const [faixa, variedade, n, dadas, meta, cruzar] = SEMANA[data.getDay()];
    return { n, tamanhos: intervalo(...faixa), variedade, dadas, porte: 0, alvo: meta, cruzar, fixo: true,
      semente: data.getFullYear() * 10000 + (data.getMonth() + 1) * 100 + data.getDate() };
  }

  function livre(tamanhos, tabuleiro, dificuldade) {
    const x = { facil: 0, medio: 1, dificil: 2 }[dificuldade];
    return {
      // Só números curtos num tabuleiro grande demora demais para gerar, por isso o teto.
      n: Math.min({ pequeno: 13, medio: 16, grande: 19 }[tabuleiro], { 3: 11, 4: 15 }[Math.max(...tamanhos)] || 19),
      tamanhos: [...tamanhos].sort((a, b) => a - b),
      variedade: [10, 8, 5][x], dadas: [2, 1, 0][x], porte: [1, 0.5, 0][x], cruzar: [0, 1, 3][x],
      alvo: [450, 680, 900][x], prazo: 1200,
    };
  }

  return { gerar, fase, livre, diario, pista };
})();
if (typeof module !== 'undefined') module.exports = Gerador;
