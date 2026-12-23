{
  const $ = id => document.getElementById(id);
  // nome, tinta, escura, clara, parede, esmalte, rejunte
  const CORES = [
    ['Cobalto', '#1f4fa8', '#0f2a5e', '#d6e2fb', '#eef1f7', '#fbf8f0', '#d9d2c0'],
    ['Verde-mar', '#137a63', '#06392d', '#cdeee3', '#ebf4f0', '#fbf9f1', '#d3d6c4'],
    ['Terracota', '#b4502a', '#4f1e0c', '#f8dccd', '#f6eee8', '#fdf8f1', '#dcccbb'],
    ['Ocre', '#a06c06', '#4a3200', '#f6e6b8', '#f6f1e2', '#fdfaf0', '#ddd2b4'],
    ['Vinho', '#8e2448', '#40081c', '#f6d3df', '#f5ecef', '#fdf8f4', '#dccbc7'],
    ['Ardósia', '#3d5a70', '#15232e', '#d6e2ea', '#edf1f3', '#fbfaf6', '#d2d2c8'],
    ['Violeta', '#5f3fb0', '#24124f', '#e2d9fb', '#f1eef8', '#fcf9f4', '#d8d0d0'],
    ['Turquesa', '#0b7b8f', '#033640', '#c9eef3', '#e9f4f5', '#fafaf3', '#cfd6cc'],
  ];
  const corDe = nivel => Math.floor((nivel - 1) / 5) % 8;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  const { VIZ, VE, REG, LI, CO, BL } = Sudoku;

  // ---------- memória ----------
  const guarda = {
    ler(k, padrao) { try { return JSON.parse(localStorage.getItem('sudoku.' + k)) ?? padrao; } catch { return padrao; } },
    gravar(k, v) { try { localStorage.setItem('sudoku.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  };
  const S = { liberado: 1, estrelas: {}, som: true, livre: 'medio', ...guarda.ler('progresso', {}) };
  const H = guarda.ler('historico', []);
  let J = guarda.ler('atual', null);
  if (J?.v !== 1) J = null;
  const salvar = () => { guarda.gravar('progresso', S); guarda.gravar('atual', J); };

  // ---------- estado da tela ----------
  // O jogo é às cegas: a grade aceita o número certo e o errado do mesmo jeito.
  // Só aparece em vermelho o que qualquer um vê: o mesmo número duas vezes na linha, na coluna ou no bloco.
  let casas = [], teclas = [], passado = [], revs = new Set();
  const conteudo = [];
  let sel = -1, pincel = 0, lapis = false;
  const val = i => J.p.g[i] || J.dig[i];
  const fixa = i => !!J.p.g[i] || revs.has(i);

  const fmt = s => {
    s = Math.round(s);
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
  };
  const estrela = acesa => `<svg viewBox="0 0 24 24" class="${acesa ? '' : 'apagada'}"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.1-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;
  const vazias = () => 81 - J.p.dadas;
  function pontuarEstrelas() {
    const p = J.erros + 3 * J.dicas + J.pistas;
    return p <= Math.max(1, Math.round(vazias() * 0.1)) ? 3 : p <= Math.round(vazias() * 0.4) ? 2 : 1;
  }

  const INICIO = ['Comece pelos blocos com mais números prontos: é lá que um número só cabe num lugar.', 'Escolha um número e procure onde ele ainda falta. Às vezes só sobra uma casa.', 'Sem pressa. Toda grade sai na lógica, sem chutar.', 'Travou? O lápis ajuda a ver o que ainda cabe em cada casa.'];
  const GERANDO = ['Pintando os azulejos...', 'Assentando os azulejos, um por um...', 'Procurando uma grade do seu tamanho...'];
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const ROMANO = ['', '', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
  const nomeCor = nivel => CORES[corDe(nivel)][0] + (ROMANO[Math.floor((nivel - 1) / 40) + 1] ?? ` ${Math.floor((nivel - 1) / 40) + 1}`);
  const hoje = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const diaDe = chave => { const [a, m, d] = chave.split('-').map(Number); return new Date(a, m - 1, d); };
  function sequencia() {
    const feitos = S.diario || {}, d = new Date();
    if (!feitos[hoje(d)]) d.setDate(d.getDate() - 1);
    let n = 0;
    while (feitos[hoje(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  let vez = 0, voltaHumor;
  // O texto pode ter um título em negrito: falar(['Título.', ' resto']).
  function falar(texto, humor = 'normal') {
    const f = document.createElement('span');
    if (Array.isArray(texto)) { const b = document.createElement('b'); b.textContent = texto[0]; f.append(b, texto[1]); } else f.textContent = texto;
    $('fala').replaceChildren(f);
    $('mascote').dataset.humor = humor;
    clearTimeout(voltaHumor);
    if (humor !== 'normal') voltaHumor = setTimeout(() => { $('mascote').dataset.humor = 'normal'; }, 2400);
    if (!calmo.matches && humor === 'feliz') $('mascote').animate([{ translate: '0 0' }, { translate: '0 -12px' }, { translate: '0 0' }], { duration: 380, easing: 'ease-out' });
  }

  // ---------- som ----------
  let audio;
  function nota(f, quando = 0, dur = 0.16, tipo = 'triangle', vol = 0.12) {
    if (!S.som) return;
    try {
      audio ??= new AudioContext();
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + quando;
      o.type = tipo; o.frequency.value = f;
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
    } catch { /* sem áudio, o jogo segue */ }
  }
  const ESCALA = [523, 587, 659, 784, 880, 1047, 1175, 1319];
  const toque = () => { nota(660, 0, 0.07, 'sine', 0.09); nota(1320, 0.005, 0.04, 'sine', 0.025); }; // igual para certo e errado
  const toqueLapis = () => nota(980, 0, 0.035, 'sine', 0.04);

  // ---------- gerar fora da tela ----------
  // Cada grade nova sai de um Worker próprio. Abrindo o arquivo direto (sem servidor) o navegador não deixa, e a grade sai aqui mesmo.
  function gerarLonge(cfg, semente) {
    const aqui = () => new Promise(ok => setTimeout(() => ok(Sudoku.gerar({ ...cfg, prazo: Math.min(cfg.prazo || 1500, 1500) }, semente)), 40));
    let w;
    try { w = new Worker('gerador.js'); } catch { return aqui(); }
    return new Promise(ok => {
      w.onmessage = ({ data }) => { w.terminate(); ok(data.p); };
      w.onerror = e => { e.preventDefault(); w.terminate(); aqui().then(ok); };
      w.postMessage({ id: 1, cfg, semente });
    });
  }

  function cfgDaFase(nivel, difAnterior) {
    const cfg = Sudoku.fase(nivel);
    // Cada vitória puxa a próxima fase para cima da anterior.
    if (difAnterior) { cfg.piso = Math.min(difAnterior, cfg.alvo + 40); cfg.alvo = Math.max(cfg.alvo, Math.min(cfg.alvo + 30, difAnterior + 4)); }
    return cfg;
  }
  // Enquanto você joga, a próxima fase já vai sendo montada.
  let preparando = 0;
  function prepararProxima() {
    if (J?.modo !== 'fase') return;
    const n = J.nivel + 1, ja = guarda.ler('proximo', null);
    if (ja?.nivel === n || preparando === n) return;
    preparando = n;
    const dif = J.p.dif;
    setTimeout(() => gerarLonge(cfgDaFase(n, dif)).then(p => { preparando = 0; if (p) guarda.gravar('proximo', { nivel: n, p }); }), 2500);
  }

  // ---------- começar um jogo ----------
  let pedido = 0;
  async function comecar(modo, dados) {
    const minha = ++pedido;
    let cfg, extra, semente, p = null;
    if (modo === 'fase') {
      const antes = H.findLast(h => h.modo === 'fase' && h.nivel === dados - 1);
      cfg = cfgDaFase(dados, antes?.dif);
      extra = { nivel: dados };
      const pronto = guarda.ler('proximo', null);
      if (pronto?.nivel === dados && pronto.p) { p = pronto.p; guarda.gravar('proximo', null); }
    } else if (modo === 'diario') {
      cfg = Sudoku.diario(diaDe(dados)); semente = cfg.semente;
      extra = { nivel: 0, dia: dados };
      const d = guarda.ler('dia', null);
      if (d?.dia === dados) p = d.p;
    } else {
      cfg = Sudoku.livre(dados);
      extra = { nivel: 0, dificuldade: dados };
    }
    if (!p) {
      esperar(true);
      falar(GERANDO[vez++ % GERANDO.length]);
      p = await gerarLonge(cfg, semente);
      if (minha !== pedido) return;
      esperar(false);
      if (!p) { falar('Não consegui montar essa grade. Tente de novo.', 'triste'); return; }
    }
    if (modo === 'diario') guarda.gravar('dia', { dia: dados, p });
    J = { v: 1, modo, ...extra, p, dig: Array(81).fill(0), notas: Array(81).fill(0), rev: [], tira: [], erros: 0, dicas: 0, pistas: 0, pista: null, seg: 0, fim: false };
    montar(true);
    const dia = modo === 'diario' ? diaDe(dados).getDay() : -1;
    if (!S.escuro) { S.escuro = true; falar('Aqui é tudo no escuro: o número fica onde você puser, certo ou errado. Só no fim você descobre!', 'feliz'); }
    else if (modo === 'diario') falar(`Desafio de ${DIAS[dia].toLowerCase()}: o mesmo Sudoku para o dia todo. ${dia === 1 ? 'Segunda é o mais leve da semana.' : dia ? 'A semana vai apertando até domingo.' : 'Domingo é o mais duro da semana!'}`, 'feliz');
    else if (modo === 'fase' && dados > 40 && dados % 40 === 1) falar(`Volta ${Math.floor(dados / 40) + 1}! As cores voltam, agora com grades sem simetria e mais duras.`, 'feliz');
    else if (modo === 'fase' && dados % 5 === 1 && dados > 1) falar(`Azulejo novo: ${CORES[corDe(dados)][0]}! A dificuldade sobe mais um degrau.`, 'feliz');
    else falar(INICIO[vez++ % INICIO.length]);
    salvar();
    prepararProxima();
  }

  // Enquanto a grade é montada, os azulejos ondulam.
  function esperar(sim) {
    if (sim && !casas.length) montarVazia();
    $('grade').classList.toggle('gerando', sim);
    for (const b of document.querySelectorAll('.acoes button, .teclado button')) b.disabled = sim;
  }

  function pintarCor(k) {
    ['tinta', 'escura', 'clara', 'parede', 'esmalte', 'rejunte'].forEach((v, i) => document.documentElement.style.setProperty('--' + v, CORES[k][i + 1]));
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', CORES[k][1]);
  }

  // A ordem dos índices no desenho: 9 blocos com 9 casas cada.
  const POSICAO = REG.slice(18).flat();
  function montarVazia() {
    $('grade').innerHTML = REG.slice(18).map(b => `<div class="bloco">${b.map(i => `<div class="casa" data-i="${i}" role="gridcell" style="--d:${Math.round(Math.hypot(LI[i] - 4, CO[i] - 4) * 45)}ms"></div>`).join('')}</div>`).join('');
    casas = []; conteudo.length = 0;
    for (const el of $('grade').querySelectorAll('.casa')) casas[+el.dataset.i] = el;
    medir();
  }

  function montar(entrada) {
    sel = -1; pincel = 0; passado = []; desarmarTroca();
    revs = new Set(J.rev);
    pintarCor(J.modo === 'fase' ? corDe(J.nivel) : J.modo === 'diario' ? diaDe(J.dia).getDay() : { facil: 1, medio: 0, dificil: 5, muito: 2, mestre: 4, lendario: 6 }[J.dificuldade] ?? 0);
    montarVazia();
    $('teclado').innerHTML = Array.from({ length: 9 }, (_, k) => `<button class="tecla" data-d="${k + 1}" aria-label="${k + 1}">${k + 1}<small></small></button>`).join('');
    teclas = [...$('teclado').children];
    $('fase').textContent = J.modo === 'fase' ? `Fase ${J.nivel}` : J.modo === 'diario' ? 'Desafio do dia' : 'Jogo livre';
    $('cor').textContent = J.modo === 'fase' ? `Azulejo ${nomeCor(J.nivel)}, ${J.p.dadas} números prontos` : J.modo === 'diario' ? `${DIAS[diaDe(J.dia).getDay()]}, ${J.p.dadas} números prontos` : `${J.p.dadas} números prontos`;
    $('dif').textContent = J.p.dif;
    $('faixa').textContent = Sudoku.faixa(J.p.dif);
    pintar(); relogio();
    if (entrada && !calmo.matches) {
      for (const el of casas) el.classList.add('entra');
      setTimeout(() => casas.forEach(el => el.classList.remove('entra')), 1100);
    }
  }

  // O maior tamanho de casa que cabe na tela.
  function medir() {
    const caixa = $('palco'), largo = innerWidth > 820;
    const sobra = largo ? 44 : 30, larg = (caixa.clientWidth - sobra) / 9, alt = largo ? (caixa.clientHeight - sobra - 10) / 9 : 99;
    $('grade').style.setProperty('--c', Math.floor(Math.max(26, Math.min(larg, alt, 70))) + 'px');
  }

  // ---------- a dica na grade ----------
  function marcasDa(p) {
    const m = { regiao: new Set(), base: new Set(), ve: new Set(), alvo: -1, tira: new Map(), mira: new Set() };
    if (!p) return m;
    const regs = [];
    if (p.t === 'sobra' || p.t === 'escondido') { regs.push(p.casa); m.alvo = p.i; (p.ve || []).forEach(k => m.ve.add(k)); }
    else if (p.t === 'sozinho') { m.alvo = p.i; regs.push(LI[p.i], 9 + CO[p.i], 18 + BL[p.i]); }
    else if (p.t === 'peixe') regs.push(...p.bases);
    else if (p.casa !== undefined) regs.push(p.casa);
    regs.forEach(h => REG[h].forEach(i => m.regiao.add(i)));
    (p.base || []).forEach(i => m.base.add(i));
    (p.tira || []).forEach(([i, d]) => { if (!m.tira.has(i)) m.tira.set(i, new Set()); m.tira.get(i).add(d); });
    (p.dig || [p.d]).forEach(d => m.mira.add(d));
    return m;
  }

  // ---------- desenhar ----------
  const notasHtml = (lista, acesa, risco, mira) => `<span class="notas">${Array.from({ length: 9 }, (_, k) => {
    const d = k + 1;
    if (!lista.includes(d)) return '<i></i>';
    return `<i class="${risco?.has(d) ? 'risco' : mira?.has(d) ? 'mira' : d === acesa ? 'acesa' : ''}">${d}</i>`;
  }).join('')}</span>`;
  function pintar() {
    const alvo = pincel || (sel >= 0 ? val(sel) : 0), p = J.pista, m = marcasDa(p);
    const rep = new Set();
    for (let i = 0; i < 81; i++) { const d = val(i); if (d) for (const j of VIZ[i]) if (val(j) === d) { rep.add(i); break; } }
    for (let i = 0; i < 81; i++) {
      const el = casas[i], d = val(i), emPista = m.base.has(i) || m.tira.has(i);
      el.className = 'casa' + (J.p.g[i] ? ' dada' : revs.has(i) ? ' revelada' : d ? ' minha' : '') +
        (sel >= 0 && sel !== i && VE[sel][i] ? ' area' : '') + (alvo && d === alvo ? ' igual' : '') + (sel === i ? ' sel' : '') + (rep.has(i) ? ' repetido' : '') +
        (m.regiao.has(i) ? ' h-regiao' : '') + (m.base.has(i) ? ' h-base' : '') + (m.ve.has(i) ? ' h-ve' : '') + (m.alvo === i ? ' h-alvo' : '') + (m.tira.has(i) ? ' h-tira' : '');
      let html = '';
      if (d) html = `<b>${d}</b>`;
      else if (emPista && p.cand?.[i]) html = notasHtml(J.notas[i] ? Sudoku.lista(J.notas[i]) : p.cand[i], 0, m.tira.get(i), m.base.has(i) ? m.mira : null);
      else if (J.notas[i]) html = notasHtml(Sudoku.lista(J.notas[i]), alvo);
      if (conteudo[i] !== html) { el.innerHTML = html; conteudo[i] = html; }
      const nome = `Linha ${LI[i] + 1}, coluna ${CO[i] + 1}: ${d ? d + (J.p.g[i] ? ', pronto' : '') : J.notas[i] ? 'lápis ' + Sudoku.lista(J.notas[i]).join(' ') : 'vazia'}`;
      el.setAttribute('aria-label', nome);
    }
    const conta = Array(10).fill(0);
    for (let i = 0; i < 81; i++) conta[val(i)]++;
    teclas.forEach((t, k) => {
      const d = k + 1, resta = 9 - conta[d];
      t.className = 'tecla' + (pincel === d ? ' pincel' : '') + (resta <= 0 ? ' feita' : '');
      t.querySelector('small').textContent = resta > 0 ? resta : '✓';
      t.setAttribute('aria-label', `${d}, ${resta > 0 ? `faltam ${resta}` : 'todos postos'}`);
    });
    document.body.classList.toggle('lapis-ligado', lapis);
    $('b-lapis').setAttribute('aria-pressed', lapis);
    $('postos').textContent = `${conta.slice(1).reduce((a, b) => a + b, 0)} de 81`;
    $('b-desfazer').disabled = !passado.length;
    $('b-apagar').disabled = !(sel >= 0 && !fixa(sel) && (J.dig[sel] || J.notas[sel]));
    $('t-dica').textContent = J.pista ? 'Mostrar' : 'Dica';
    $('b-dica').classList.toggle('mostrar', !!J.pista);
  }

  const relogio = () => { $('tempo').textContent = fmt(J.seg); };
  // O número que entra assenta com uma mola.
  const assentar = i => { if (!calmo.matches) casas[i].animate([{ scale: 1.32, rotate: '-6deg' }, { scale: 0.94, rotate: '1deg', offset: 0.55 }, { scale: 1, rotate: '0deg' }], { duration: 380, easing: 'ease-out' }); };
  // Uma região completa (sem repetidos) brilha de ponta a ponta. Isso não diz se está certa, só que está cheia.
  function brilharCompletas(i) {
    if (calmo.matches) return;
    let alguma = false;
    for (const h of [LI[i], 9 + CO[i], 18 + BL[i]]) {
      const ds = REG[h].map(val);
      if (ds.includes(0) || new Set(ds).size !== 9) continue;
      alguma = true;
      REG[h].forEach((j, k) => casas[j].animate([{ scale: 1, filter: 'brightness(1)' }, { scale: 1.08, filter: 'brightness(1.13) saturate(1.2)', offset: 0.35 }, { scale: 1, filter: 'brightness(1)' }], { duration: 560, delay: k * 34, easing: 'ease-out' }));
    }
    if (alguma) [0, 2, 4].forEach((x, k) => nota(ESCALA[x], 0.05 + k * 0.07, 0.18, 'sine', 0.06));
  }

  // ---------- jogadas ----------
  const lembrar = () => { passado.push({ dig: J.dig.slice(), notas: J.notas.slice() }); if (passado.length > 400) passado.shift(); };
  function depois() {
    // A dica de pôr um número some quando a casa fica certa; a de riscar, quando a grade muda.
    if (J.pista && !J.pista.tira && val(J.pista.i) === J.pista.d) J.pista = null;
    pintar(); salvar();
    if (J.p.sol.every((d, i) => val(i) === d)) vencer();
    else if (J.dig.every((d, i) => d || J.p.g[i])) falar('A grade está cheia, mas tem número repetido em alguma linha, coluna ou bloco. Procure o vermelho.');
  }

  function tirarDosVizinhos(i, d) { for (const j of VIZ[i]) J.notas[j] &= ~Sudoku.bit(d); }

  function por(i, d) {
    if (J.fim || fixa(i)) return;
    if (lapis) {
      if (J.dig[i]) return;
      lembrar();
      J.notas[i] ^= Sudoku.bit(d);
      toqueLapis(); depois();
      return;
    }
    lembrar();
    if (J.dig[i] === d) { J.dig[i] = 0; toque(); depois(); return; } // o mesmo número de novo apaga
    J.dig[i] = d; J.notas[i] = 0;
    if (d !== J.p.sol[i]) J.erros++; // contado em silêncio, só aparece no fim
    tirarDosVizinhos(i, d);
    if (J.pista?.tira) J.pista = null;
    toque(); depois();
    if (!J.fim) { assentar(i); brilharCompletas(i); }
  }

  function apagar() {
    if (sel < 0 || fixa(sel) || J.fim) return;
    if (!J.dig[sel] && !J.notas[sel]) return;
    lembrar();
    if (J.dig[sel]) J.dig[sel] = 0; else J.notas[sel] = 0;
    nota(420, 0, 0.06, 'sine', 0.05);
    depois();
  }

  function desfazer() {
    if (!passado.length || J.fim) return;
    ({ dig: J.dig, notas: J.notas } = passado.pop());
    depois();
  }

  function anotarTudo() {
    if (!J || J.fim) return;
    lembrar();
    const tiradas = new Set(J.tira.map(([i, d]) => i * 10 + d));
    for (let i = 0; i < 81; i++) {
      if (val(i)) continue;
      let m = 511;
      for (const j of VIZ[i]) if (val(j)) m &= ~Sudoku.bit(val(j));
      for (let d = 1; d <= 9; d++) if (tiradas.has(i * 10 + d)) m &= ~Sudoku.bit(d);
      J.notas[i] = m;
    }
    nota(880, 0, 0.12, 'sine', 0.06);
    falar('Anotei no lápis tudo o que ainda cabe em cada casa, pelo que está na grade agora.');
    depois();
    if (!calmo.matches) casas.forEach(el => { if (el.querySelector('.notas')) el.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 420, delay: (LI[+el.dataset.i] + CO[+el.dataset.i]) * 18 }); });
  }

  function escolher(i) {
    if (pincel) { por(i, pincel); return; }
    sel = sel === i ? -1 : i;
    pintar();
  }

  function andar(dx, dy) {
    if (sel < 0) sel = 40;
    else sel = ((LI[sel] + dy + 9) % 9) * 9 + (CO[sel] + dx + 9) % 9;
    pincel = 0;
    pintar();
  }

  // ---------- a dica ----------
  // Dois passos, como no Cruzanúmeros: o primeiro aponta o próximo passo que a lógica já resolve
  // (com o que está certo na grade) e explica por quê; o segundo faz o passo.
  function dica() {
    if (!J || J.fim) return;
    if (J.pista) { mostrar(); return; }
    const certos = J.p.g.map((x, i) => x || (J.dig[i] === J.p.sol[i] ? J.dig[i] : 0));
    const ocupadas = J.dig.map((d, i) => (d && d !== J.p.sol[i] ? i : -1)).filter(i => i >= 0);
    const p = Sudoku.pista(certos, J.tira, { escolhida: sel, ocupadas });
    if (!p) { const i = J.p.sol.findIndex((d, k) => val(k) !== d); if (i >= 0) revelar(i); return; }
    J.pista = p; J.pistas++;
    pincel = 0; sel = p.i ?? -1;
    nota(784, 0, 0.18, 'sine', 0.07);
    falar([Sudoku.nome(p) + '. ', Sudoku.explicar(p) + ' Se precisar, clique em Mostrar.']);
    pintar(); salvar();
  }

  function mostrar() {
    const p = J.pista;
    J.pista = null;
    if (p.tira) {
      const ja = new Set(J.tira.map(([i, d]) => i * 10 + d));
      for (const [i, d] of p.tira) { if (!ja.has(i * 10 + d)) J.tira.push([i, d]); J.notas[i] &= ~Sudoku.bit(d); }
      const casasTiradas = new Set(p.tira.map(([i]) => i)).size, ds = [...new Set(p.tira.map(([, d]) => d))];
      const semLapis = !J.notas.some(Boolean);
      falar(`Risquei o ${ds.join(' e o ')} de ${casasTiradas} ${casasTiradas > 1 ? 'casas' : 'casa'}.${semLapis ? ' Para ver os números que ainda cabem, use Anotar tudo.' : ''} Peça outra dica para o próximo passo.`);
      nota(523, 0, 0.12, 'sine', 0.06); nota(392, 0.08, 0.16, 'sine', 0.06);
      passado = [];
      depois();
      return;
    }
    revelar(p.i);
  }

  function revelar(i) {
    const d = J.p.sol[i];
    J.dig[i] = d; J.notas[i] = 0; J.rev.push(i); revs.add(i); J.dicas++;
    tirarDosVizinhos(i, d);
    if (sel === i) sel = -1;
    passado = [];
    nota(880, 0, 0.3, 'sine');
    falar(`Mostrei o ${d}.`);
    depois();
    if (!J.fim) { assentar(i); brilharCompletas(i); }
  }

  // ---------- mouse, toque e teclado ----------
  $('grade').addEventListener('click', e => {
    const el = e.target.closest('.casa');
    if (el && J && !J.fim) escolher(+el.dataset.i);
  });
  $('teclado').addEventListener('click', e => {
    const b = e.target.closest('.tecla');
    if (!b || !J || J.fim) return;
    const d = +b.dataset.d;
    if (sel >= 0 && !fixa(sel) && !pincel) { por(sel, d); return; }
    // Sem casa escolhida, o número vira um pincel.
    pincel = pincel === d ? 0 : d; sel = -1;
    if (pincel) falar(`Clique nas casas que vão receber o ${d}${lapis ? ' no lápis' : ''}. Clique no ${d} de novo para soltar o pincel.`);
    pintar();
  });

  document.addEventListener('keydown', e => {
    if (!J || J.fim || document.querySelector('dialog[open]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); desfazer(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const botao = document.activeElement?.tagName === 'BUTTON';
    const seta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const num = /^(Digit|Numpad)([1-9])$/.exec(e.code)?.[2];
    if (num && sel >= 0) {
      if (e.shiftKey && !lapis) { lapis = true; por(sel, +num); lapis = false; pintar(); } else por(sel, +num);
    } else if (seta) andar(...seta);
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') apagar();
    else if (e.key.toLowerCase() === 'l' || (e.key === ' ' && !botao)) { lapis = !lapis; pintar(); }
    else if (e.key === 'Escape') { sel = -1; pincel = 0; pintar(); }
    else return;
    e.preventDefault();
  });

  // ---------- fim de jogo e histórico ----------
  // 60% precisão + 40% ritmo, menos 10% por número mostrado e 3% por dica. O tempo esperado cresce com a dificuldade.
  function desempenho(colocados, erros, dicas, seg, dif, pistas) {
    const precisao = colocados / Math.max(1, colocados + erros), esperado = colocados * (8 + dif * 0.04);
    return Math.round(1000 * (0.6 * precisao + 0.4 * Math.min(1, esperado / Math.max(1, seg))) * 0.9 ** dicas * 0.97 ** pistas);
  }

  function vencer() {
    J.fim = true; J.pista = null; sel = -1; pincel = 0;
    const colocados = Math.max(0, vazias() - J.dicas), est = pontuarEstrelas(), seg = Math.round(J.seg);
    const h = { quando: Date.now(), modo: J.modo, nivel: J.nivel, dia: J.dia, dadas: J.p.dadas, seg, erros: J.erros, dicas: J.dicas, pistas: J.pistas, est, dif: J.p.dif, des: desempenho(colocados, J.erros, J.dicas, seg, J.p.dif, J.pistas) };
    const melhor = Math.max(0, ...H.map(x => x.des)), maisDificil = Math.max(0, ...H.map(x => x.dif)), primeira = !H.length;
    H.push(h);
    const gravou = guarda.gravar('historico', H);
    if (J.modo === 'fase') { S.estrelas[J.nivel] = Math.max(S.estrelas[J.nivel] || 0, est); S.liberado = Math.max(S.liberado, J.nivel + 1); }
    if (J.modo === 'diario') { S.diario ??= {}; const antes = S.diario[J.dia]; if (!antes || seg < antes.seg) S.diario[J.dia] = { seg, est, erros: J.erros }; }
    salvar(); pintar();
    falar('Tudo certo! Você resolveu no escuro.', 'feliz');
    [0, 2, 4, 5, 7].forEach((x, i) => nota(ESCALA[x], 0.15 + i * 0.11, 0.3));
    if (!calmo.matches) casas.forEach(el => { const i = +el.dataset.i; el.style.setProperty('--d', `${Math.round(Math.hypot(LI[i] - 4, CO[i] - 4) * 70)}ms`); el.classList.add('vitoria'); });
    setTimeout(chover, calmo.matches ? 0 : 500);
    $('t-trocar').textContent = 'Continuar';
    $('v-estrelas').innerHTML = [1, 2, 3].map(x => estrela(x <= est)).join('');
    $('t-vitoria').textContent = J.modo === 'fase' ? `Fase ${J.nivel} concluída!` : J.modo === 'diario' ? 'Desafio do dia concluído!' : 'Sudoku concluído!';
    const seq = sequencia();
    $('v-frase').textContent = !gravou ? 'O navegador não deixou gravar este resultado no histórico.'
      : J.modo === 'diario' ? (seq > 1 ? `${seq} dias seguidos de desafio! Amanhã tem outro.` : 'Amanhã tem outro desafio. Volte para começar uma sequência!')
      : primeira ? 'Primeiro resultado gravado no seu histórico.'
      : h.des > melhor ? 'Seu melhor desempenho até hoje!'
      : h.dif > maisDificil ? 'O Sudoku mais difícil que você já venceu!'
      : 'Resultado gravado no seu histórico.';
    $('v-numeros').innerHTML = cartoes([['Tempo', fmt(seg), `${vazias()} casas a preencher`], ['Desempenho', h.des, 'de 1000'], ['Dificuldade', h.dif, Sudoku.faixa(h.dif)], ['Erros', h.erros, h.erros === 1 ? 'número fora do lugar' : 'números fora do lugar']]);
    $('v-seguir').textContent = J.modo === 'fase' ? `Ir para a fase ${J.nivel + 1}` : J.modo === 'diario' ? `Voltar para a fase ${S.liberado}` : 'Mais um igual';
    rotuloDiario();
    setTimeout(() => { $('d-vitoria').showModal(); $('v-seguir').focus(); }, calmo.matches ? 200 : 1500);
  }

  const COR = { des: '#2a78d6', dif: '#d6336c' };
  const titulo = h => (h.modo === 'fase' ? `Fase ${h.nivel}` : h.modo === 'diario' ? 'Desafio' : 'Livre');
  const cartoes = v => v.map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}</dd><small>${x[2]}</small></div>`).join('');

  function abrirHistorico() {
    const caixa = $('historico');
    if (!H.length) caixa.innerHTML = '<p class="vazio">Ainda não há Sudokus vencidos. Termine o primeiro e aqui aparecem seu tempo, seu desempenho e a dificuldade de cada jogo.</p>';
    else {
      const soma = H.reduce((s, h) => s + h.seg, 0), top = H.reduce((a, b) => (b.dif > a.dif ? b : a)), ult = H.slice(-10);
      const perfeitos = H.filter(h => h.est === 3).length;
      caixa.innerHTML = `<dl class="numeros">${cartoes([
        ['Jogos vencidos', H.length, `${perfeitos} com três estrelas`],
        ['Tempo jogado', fmt(soma), `média de ${fmt(soma / H.length)}`],
        ['Desempenho médio', Math.round(ult.reduce((s, h) => s + h.des, 0) / ult.length), ult.length > 1 ? `nos últimos ${ult.length} jogos` : 'em 1 jogo'],
        ['Maior dificuldade', top.dif, `${titulo(top)}, em ${fmt(top.seg)}`]])}</dl>
        <div class="legenda"><span><i style="background:${COR.des}"></i>Desempenho</span><span><i style="background:${COR.dif}"></i>Dificuldade</span><span>${H.length > 40 ? 'Últimos 40 jogos' : 'Todos os jogos'}, de 0 a 1000</span></div>
        <div class="grafico" id="grafico" tabindex="0" role="img" aria-label="Evolução do desempenho e da dificuldade. Os valores estão na tabela abaixo."></div>
        <div class="rolar" tabindex="0"><table><thead><tr>${['Data', 'Jogo', 'Faixa', 'Tempo', 'Erros', 'Dicas', 'Desempenho', 'Dificuldade'].map(x => `<th>${x}</th>`).join('')}</tr></thead>
        <tbody>${H.toReversed().map(h => `<tr>${[new Date(h.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), titulo(h), Sudoku.faixa(h.dif), fmt(h.seg), h.erros, h.dicas, h.des, h.dif].map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <div class="acoes"><button id="b-csv">Baixar para o Excel (CSV)</button></div>`;
      $('b-csv').onclick = baixar;
    }
    $('d-historico').showModal();
    if (H.length) grafico();
  }

  function grafico() {
    const cx = $('grafico'), v = H.slice(-40), W = cx.clientWidth, A = 210, e = 38, d = 14, topo = 12, base = 26;
    const X = i => (v.length === 1 ? (W + e - d) / 2 : e + 24 + i * (W - e - d - 48) / (v.length - 1)), Y = n => topo + (1 - n / 1000) * (A - topo - base);
    const linhas = [0, 250, 500, 750, 1000].map(n => `<path d="M${e} ${Y(n)}H${W - d}" stroke="currentColor" stroke-opacity="${n ? 0.12 : 0.4}"/><text x="${e - 8}" y="${Y(n) + 4}" text-anchor="end">${n}</text>`).join('');
    const pulo = Math.ceil(v.length / Math.max(2, Math.floor(W / 80)));
    const eixo = v.map((h, i) => ((v.length - 1 - i) % pulo ? '' : `<text x="${X(i)}" y="${A - 6}" text-anchor="middle">${titulo(h)}</text>`)).join('');
    const serie = c => `<path d="${v.map((h, i) => `${i ? 'L' : 'M'}${X(i)} ${Y(h[c])}`).join('')}" fill="none" stroke="${COR[c]}" stroke-width="2" stroke-linejoin="round"/>` +
      v.map((h, i) => (v.length <= 20 || i === v.length - 1 ? `<circle cx="${X(i)}" cy="${Y(h[c])}" r="4.5" fill="${COR[c]}" stroke="#fffdf8" stroke-width="2"/>` : '')).join('');
    cx.innerHTML = `<svg viewBox="0 0 ${W} ${A}">${linhas}${eixo}${serie('dif')}${serie('des')}<path class="mira" stroke="currentColor" stroke-opacity=".5" visibility="hidden"/></svg><div class="dica" hidden></div>`;
    const balao = cx.querySelector('.dica'), mira = cx.querySelector('.mira');
    let foco = v.length - 1;
    const mostrarPonto = i => {
      foco = Math.max(0, Math.min(v.length - 1, i));
      const h = v[foco];
      mira.setAttribute('d', `M${X(foco)} ${topo}V${A - base}`); mira.setAttribute('visibility', 'visible');
      balao.innerHTML = `${titulo(h)}, ${new Date(h.quando).toLocaleDateString('pt-BR')}<br><i style="background:#7db4f5"></i><b>${h.des}</b> desempenho<br><i style="background:#ff8fb3"></i><b>${h.dif}</b> dificuldade<br><b>${fmt(h.seg)}</b> de jogo`;
      balao.hidden = false;
      const w = balao.offsetWidth;
      balao.style.left = (X(foco) + 12 + w > W ? Math.max(0, X(foco) - 12 - w) : X(foco) + 12) + 'px';
    };
    const sumir = () => { balao.hidden = true; mira.setAttribute('visibility', 'hidden'); };
    cx.onpointermove = ev => { const x = ev.clientX - cx.getBoundingClientRect().left; mostrarPonto(v.reduce((m, h, i) => (Math.abs(X(i) - x) < Math.abs(X(m) - x) ? i : m), 0)); };
    cx.onpointerleave = sumir; cx.onblur = sumir;
    cx.onfocus = () => { if (cx.matches(':focus-visible')) mostrarPonto(foco); };
    cx.onkeydown = ev => { const p = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (p) { mostrarPonto(foco + p); ev.preventDefault(); } };
  }

  function baixar() {
    const dois = x => String(x).padStart(2, '0');
    const cab = ['data', 'hora', 'modo', 'fase', 'numeros prontos', 'tempo em segundos', 'erros', 'numeros mostrados', 'dicas', 'estrelas', 'desempenho (0 a 1000)', 'dificuldade (0 a 1000)'];
    const linhas = H.map(h => {
      const q = new Date(h.quando);
      return [`${dois(q.getDate())}/${dois(q.getMonth() + 1)}/${q.getFullYear()}`, `${dois(q.getHours())}:${dois(q.getMinutes())}`, h.modo, h.nivel || '', h.dadas, h.seg, h.erros, h.dicas, h.pistas, h.est, h.des, h.dif];
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [cab, ...linhas].map(l => l.join(';')).join('\r\n')], { type: 'text/csv' }));
    a.download = 'sudoku-historico.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // Chuva de azulejinhos na vitória.
  function chover() {
    if (calmo.matches) return;
    const cv = $('chuva'), g = cv.getContext('2d'), k = J.modo === 'fase' ? corDe(J.nivel) : 0;
    const cores = [CORES[k][1], CORES[k][3], '#ffc21a', '#ffffff', CORES[(k + 3) % 8][1], CORES[(k + 5) % 8][1]];
    cv.width = innerWidth; cv.height = innerHeight;
    const pecas = Array.from({ length: 150 }, (_, i) => ({ x: Math.random() * cv.width, y: -Math.random() * cv.height * 0.9 - 20, v: 3 + Math.random() * 4, a: Math.random() * 6, g: (Math.random() - 0.5) * 0.16, t: 7 + Math.random() * 7, c: cores[i % cores.length] }));
    const inicio = performance.now();
    const quadro = t => {
      g.clearRect(0, 0, cv.width, cv.height);
      if (t - inicio > 4800) return;
      for (const p of pecas) {
        p.y += p.v; p.a += p.g;
        g.save(); g.translate(p.x + Math.sin(p.y / 60) * 16, p.y); g.rotate(p.a); g.scale(Math.cos(p.y / 30), 1);
        g.fillStyle = p.c; g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1;
        g.beginPath(); g.roundRect(-p.t / 2, -p.t / 2, p.t, p.t, 2); g.fill(); g.stroke(); g.restore();
      }
      requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
  }

  // ---------- janelas e botões ----------
  function abrirMapa() {
    const quantos = Math.max(8, Math.ceil(S.liberado / 5));
    $('mapa').innerHTML = Array.from({ length: quantos }, (_, k) => {
      const c = CORES[k % 8];
      const bts = [1, 2, 3, 4, 5].map(x => {
        const n = k * 5 + x, e = S.estrelas[n] || 0, atual = J?.modo === 'fase' && J.nivel === n && !J.fim;
        return `<button data-n="${n}" class="${atual ? 'agora' : ''}" ${n > S.liberado ? 'disabled' : ''} aria-label="Fase ${n}${n > S.liberado ? ', bloqueada' : e ? `, ${e} estrelas` : ''}">${n}<i>${estrela(1).repeat(e)}</i></button>`;
      }).join('');
      const de = Sudoku.faixa(Sudoku.alvo(k * 5 + 1)), ate = Sudoku.faixa(Sudoku.alvo(k * 5 + 5));
      return `<div style="--f:${c[3]};--k:${c[1]};--t:${c[2]}"><div><b>${nomeCor(k * 5 + 1)}</b><small>${de === ate ? de : `${de} a ${ate.toLowerCase()}`}</small></div><span>${bts}</span></div>`;
    }).join('');
    $('d-fases').showModal();
    $('mapa').querySelector('.agora')?.focus();
  }
  $('mapa').onclick = e => {
    const n = +e.target.closest('button')?.dataset.n;
    if (!n) return;
    $('d-fases').close();
    if (!(J?.modo === 'fase' && J.nivel === n && !J.fim)) comecar('fase', n);
  };

  const LIVRE = [['facil', 'Fácil', 'Só olhando onde cada número cabe.'], ['medio', 'Médio', 'Com blocos que apontam para fora.'], ['dificil', 'Difícil', 'Com pares e trios à vista e escondidos.'],
    ['muito', 'Muito difícil', 'X-Wing, asas e correntes curtas.'], ['mestre', 'Mestre', 'Correntes, peixes e muitos passos difíceis.'], ['lendario', 'Lendário', 'O mais duro que o gerador achar. Pode levar alguns segundos para montar.']];
  $('b-livre').onclick = () => {
    $('f-dif').querySelector('.opcoes').innerHTML = LIVRE.map(([v, t]) => `<label><input type="radio" name="f-dif" value="${v}" ${S.livre === v ? 'checked' : ''}><span>${t}</span></label>`).join('');
    const nota = () => { $('nota-livre').textContent = LIVRE.find(x => x[0] === ($('f-dif').querySelector(':checked')?.value))?.[2] || ''; };
    $('f-dif').onchange = nota; nota();
    $('d-livre').showModal();
  };
  $('b-gerar').onclick = () => {
    S.livre = $('f-dif').querySelector(':checked')?.value || 'medio';
    $('d-livre').close(); comecar('livre', S.livre);
  };

  const repetir = passo => (J.modo === 'fase' ? comecar('fase', J.nivel + passo) : J.modo === 'diario' ? comecar('fase', S.liberado) : comecar('livre', J.dificuldade));
  // Trocar de jogo no meio perde o que foi feito, então pede um segundo clique.
  let armado;
  function desarmarTroca() { clearTimeout(armado); armado = 0; $('t-trocar').textContent = J?.modo === 'diario' ? 'Voltar às fases' : 'Sortear outro'; }
  $('b-trocar').onclick = () => {
    if (!J) return;
    if (J.fim) { repetir(1); return; }
    const mexeu = J.dicas || J.pistas || J.dig.some(Boolean);
    if (mexeu && !armado) { $('t-trocar').textContent = J.modo === 'diario' ? 'Largar o desafio?' : 'Perder este jogo?'; armado = setTimeout(desarmarTroca, 3500); return; }
    desarmarTroca(); repetir(0);
  };
  $('v-seguir').onclick = () => { $('d-vitoria').close(); repetir(1); };
  $('v-historico').onclick = () => { $('d-vitoria').close(); abrirHistorico(); };

  function rotuloDiario() {
    const n = sequencia(), feito = S.diario?.[hoje()];
    $('b-diario').innerHTML = `Desafio do dia${n ? `<span class="selo" aria-label="${n} ${n > 1 ? 'dias seguidos' : 'dia'}${feito ? ', o de hoje já foi' : ''}">${feito ? '✓ ' : ''}${n}</span>` : ''}`;
  }
  $('b-diario').onclick = () => {
    const d = hoje(), feito = S.diario?.[d];
    if (J?.modo === 'diario' && J.dia === d && !J.fim) { falar('Você já está no desafio de hoje.'); return; }
    if (feito) { const n = sequencia(); falar(`O desafio de hoje já foi, em ${fmt(feito.seg)}${n > 1 ? `, e são ${n} dias seguidos` : ''}. Amanhã tem outro!`, 'feliz'); return; }
    comecar('diario', d);
  };

  const rotuloSom = () => { $('b-som').textContent = S.som ? 'Som ligado' : 'Som desligado'; $('b-som').setAttribute('aria-pressed', S.som); };
  $('b-som').onclick = () => { S.som = !S.som; rotuloSom(); nota(659); salvar(); };
  $('b-fases').onclick = abrirMapa;
  $('b-historico').onclick = abrirHistorico;
  $('b-ajuda').onclick = () => $('d-ajuda').showModal();
  $('b-dica').onclick = dica;
  $('b-desfazer').onclick = desfazer;
  $('b-apagar').onclick = apagar;
  $('b-anotar').onclick = anotarTudo;
  $('b-lapis').onclick = () => { lapis = !lapis; pintar(); falar(lapis ? 'Lápis ligado: os números entram pequenos, como anotação.' : 'Lápis desligado.'); };
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d && d.id !== 'd-vitoria') d.close(); }));

  // O relógio só anda com o jogo à vista.
  let passos = 0;
  setInterval(() => {
    if (!J || J.fim || document.hidden || document.querySelector('dialog[open]') || $('grade').classList.contains('gerando')) return;
    J.seg++; relogio();
    if (++passos % 5 === 0) guarda.gravar('atual', J);
  }, 1000);
  addEventListener('pagehide', () => { if (J) salvar(); });
  new ResizeObserver(medir).observe($('palco'));
  addEventListener('resize', () => { if ($('d-historico').open && H.length) grafico(); });

  rotuloSom(); rotuloDiario();
  if (J && !J.fim) { montar(true); falar(J.seg ? 'Que bom que você voltou! Seu Sudoku está como você deixou.' : INICIO[0], 'feliz'); prepararProxima(); }
  else comecar('fase', S.liberado);
  // O atalho do desafio chega com #desafio: abre direto nele (ou diz que o de hoje já foi).
  if (location.hash === '#desafio') { history.replaceState(null, '', location.pathname + location.search); $('b-diario').click(); }
}
