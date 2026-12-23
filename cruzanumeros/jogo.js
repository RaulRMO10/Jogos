{
  const $ = id => document.getElementById(id);
  // nome, fundo, calda, texto sobre a calda, casa acertada, bola do sorvete, tinta
  const SABORES = [
    ['Morango', '#ffd3de', '#d63460', '#fff', '#ffbccd', '#ffa6bd', '#4d0f24'],
    ['Tangerina', '#ffdfbf', '#c74e08', '#fff', '#ffc48f', '#ffb06b', '#4a1f06'],
    ['Maracujá', '#fff0a6', '#ffc21a', '#4a3200', '#ffe066', '#ffd94a', '#4a3200'],
    ['Menta', '#c9f2e0', '#0b7f63', '#fff', '#97e2c8', '#86dcbf', '#053d30'],
    ['Mirtilo', '#cfe3ff', '#2f5fd0', '#fff', '#adcbff', '#98bdff', '#0e2250'],
    ['Uva', '#e8d9fb', '#7b3fc4', '#fff', '#d3b6f6', '#c7a3f2', '#2d1050'],
    ['Chocolate', '#eedccb', '#5a2f1c', '#fff', '#dfb795', '#c98f66', '#35180b'],
    ['Pistache', '#e6f0bd', '#55760f', '#fff', '#c9de83', '#b9d266', '#263604'],
  ];
  const saborDe = nivel => Math.floor((nivel - 1) / 5) % 8;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- memória ----------
  const guarda = {
    ler(k, padrao) { try { return JSON.parse(localStorage.getItem('cruzanumeros.' + k)) ?? padrao; } catch { return padrao; } },
    gravar(k, v) { try { localStorage.setItem('cruzanumeros.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  };
  const S = guarda.ler('progresso', { liberado: 1, estrelas: {}, som: true, livre: { tam: [3, 4, 5], tab: 'medio', dif: 'medio' } });
  const H = guarda.ler('historico', []);
  let J = guarda.ler('atual', null);
  if (J?.v !== 2) J = null; // jogo começado antes do modo às cegas
  const salvar = () => { guarda.gravar('progresso', S); guarda.gravar('atual', J); };

  // ---------- estado da tela ----------
  // O jogo é às cegas: a grade aceita o número certo e o errado do mesmo jeito.
  // J.dig guarda o que a pessoa pôs; fixas são os dígitos que vieram prontos ou de dica.
  let casas = [], por = [], fixas = {}, chips = {}, passado = [];
  let sel = null, mao = null, alvo = -1, arrasto = null, ignorarClique = false;

  const vaga = k => J.p.vagas[k];
  const digito = i => fixas[i] ?? J.dig[i];
  const lido = k => vaga(k).casas.map(i => digito(i) ?? ' ').join('');
  const naLista = num => num in chips;
  const fmt = s => {
    s = Math.round(s);
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
  };
  const estrela = acesa => `<svg viewBox="0 0 24 24" class="${acesa ? '' : 'apagada'}"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.1-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"/></svg>`;
  function pontuarEstrelas() {
    const livres = J.p.vagas.length - J.p.dadas.length, p = J.erros + 3 * J.dicas + (J.pistas || 0);
    return p <= Math.max(1, Math.round(livres * 0.1)) ? 3 : p <= Math.round(livres * 0.4) ? 2 : 1;
  }

  const INICIO = ['Comece pelos cruzamentos com o número que já veio pronto.', 'Procure o tamanho com menos números: é por ele que a lógica começa.', 'Sem pressa. Dá para resolver tudo na lógica, sem chutar.'];
  const SEM_PRONTO = ['Este vem sem nenhum número pronto. Comece pelo tamanho que tem menos números na lista.', 'Nada pronto desta vez: procure uma fileira em que só um tamanho de número cabe.'];
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const ROMANO = ['', '', ' II', ' III', ' IV', ' V', ' VI', ' VII', ' VIII', ' IX', ' X'];
  // Depois da fase 40 os sabores voltam, com um numeral: Morango II, Morango III...
  const nomeSabor = nivel => SABORES[saborDe(nivel)][0] + (ROMANO[Math.floor((nivel - 1) / 40) + 1] ?? ` ${Math.floor((nivel - 1) / 40) + 1}`);
  const hoje = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const diaDe = chave => { const [a, m, d] = chave.split('-').map(Number); return new Date(a, m - 1, d); };
  // Dias seguidos com o desafio feito, contando de hoje (ou de ontem, se hoje ainda falta).
  function sequencia() {
    const feitos = S.diario || {}, d = new Date();
    if (!feitos[hoje(d)]) d.setDate(d.getDate() - 1);
    let n = 0;
    while (feitos[hoje(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const comprimentos = p => [...new Set(p.vagas.map(v => v.num.length))].sort((a, b) => a - b);
  let vez = 0;
  let voltaHumor;
  function falar(texto, humor = 'normal') {
    $('fala').textContent = texto;
    $('mascote').dataset.humor = humor;
    clearTimeout(voltaHumor);
    if (humor !== 'normal') voltaHumor = setTimeout(() => { $('mascote').dataset.humor = 'normal'; }, 2200);
    if (!calmo.matches && humor === 'feliz') $('mascote').animate([{ translate: '0 0' }, { translate: '0 -12px' }, { translate: '0 0' }], { duration: 380, easing: 'ease-out' });
  }

  // ---------- som ----------
  let audio;
  function nota(f, quando = 0, dur = 0.16, tipo = 'triangle', vol = 0.13) {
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
  const toque = () => nota(620, 0, 0.09); // igual para certo e errado

  // ---------- começar um jogo ----------
  function comecar(modo, dados) {
    falar('Batendo os números no liquidificador...');
    setTimeout(() => {
      let cfg, extra;
      let semente;
      if (modo === 'fase') {
        cfg = Gerador.fase(dados);
        // Cada vitória puxa a próxima fase para cima da anterior.
        const antes = H.findLast(h => h.modo === 'fase' && h.nivel === dados - 1);
        if (antes) { cfg.piso = Math.min(antes.dif, cfg.alvo + 40); cfg.alvo = Math.max(cfg.alvo, Math.min(cfg.alvo + 30, antes.dif + 4)); }
        extra = { nivel: dados };
      } else if (modo === 'diario') {
        cfg = Gerador.diario(diaDe(dados));
        semente = cfg.semente;
        extra = { nivel: 0, dia: dados };
      } else {
        cfg = Gerador.livre(dados.tam, dados.tab, dados.dif);
        extra = { nivel: 0, dificuldade: dados.dif, tab: dados.tab };
      }
      const p = Gerador.gerar(cfg, semente);
      if (!p) { falar('Não consegui montar esse. Tente outra combinação de tamanhos.', 'triste'); return; }
      J = { v: 2, modo, ...extra, tam: cfg.tamanhos, p, fixos: p.vagas.map((v, k) => p.dadas.includes(k)), dig: {}, erros: 0, dicas: 0, pistas: 0, pista: -1, seg: 0, fim: false };
      montar();
      const vazio = !p.dadas.length;
      if (!S.escuro) { S.escuro = true; falar('Aqui é tudo no escuro: o número fica onde você soltar, certo ou errado. Só no fim você descobre!', 'feliz'); }
      else if (modo === 'diario') falar(`Desafio de ${DIAS[diaDe(dados).getDay()].toLowerCase()}: o mesmo jogo para o dia todo. ${diaDe(dados).getDay() === 1 ? 'Segunda é o mais leve da semana.' : diaDe(dados).getDay() ? 'A semana vai apertando até domingo.' : 'Domingo é o mais duro da semana!'}`, 'feliz');
      else if (modo === 'fase' && dados > 40 && dados % 40 === 1) falar(`Volta ${Math.floor(dados / 40) + 1}! Os sabores voltam com tabuleiros maiores, menos algarismos e nenhum número pronto.`, 'feliz');
      else if (modo === 'fase' && dados % 5 === 1 && dados > 1) falar(`Sabor novo: ${SABORES[saborDe(dados)][0]}! Números de ${faixa(comprimentos(p))} dígitos${vazio ? ', e nenhum vem pronto' : ''}.`, 'feliz');
      else falar(vazio ? SEM_PRONTO[vez++ % SEM_PRONTO.length] : INICIO[vez++ % INICIO.length]);
      salvar();
    }, 30);
  }

  function pintarSabor(k) {
    ['fundo', 'calda', 'sobre', 'casa', 'bola', 'tinta'].forEach((v, i) => document.documentElement.style.setProperty('--' + v, SABORES[k][i + 1]));
    // No maracujá o realce amarelo se confundiria com as casas preenchidas, então ele é azul.
    document.documentElement.style.setProperty('--luz', k === 2 ? '#cdeaff' : '#fff3a8');
    document.documentElement.style.setProperty('--mira', k === 2 ? '#8fd0ff' : '#ffd83d');
  }

  function fixar(k) { vaga(k).casas.forEach((i, p) => { fixas[i] = vaga(k).num[p]; delete J.dig[i]; }); }

  function montar() {
    const { linhas, colunas, vagas } = J.p;
    sel = null; mao = null; alvo = -1; fixas = {}; passado = []; desarmarTroca();
    pintarSabor(J.modo === 'fase' ? saborDe(J.nivel) : J.modo === 'diario' ? diaDe(J.dia).getDay() : Math.max(...J.tam) - 3);
    por = Array.from({ length: linhas * colunas }, () => [-1, -1]);
    vagas.forEach((v, k) => v.casas.forEach(i => { por[i][v.d] = k; }));
    J.fixos.forEach((f, k) => f && fixar(k));
    $('grade').style.setProperty('--cols', colunas);
    $('grade').innerHTML = por.map((x, i) => `<div class="${x[0] < 0 && x[1] < 0 ? 'v' : 'c'}" data-i="${i}"></div>`).join('');
    casas = [...$('grade').children];

    const grupos = {};
    vagas.forEach(v => (grupos[v.num.length] ??= []).push(v.num));
    $('lista').innerHTML = Object.keys(grupos).map(t => `<section><h3><b>${t}</b>dígitos</h3><div>${grupos[t].sort().map(n => `<button class="num" data-n="${n}">${n}</button>`).join('')}</div></section>`).join('');
    chips = Object.fromEntries([...$('lista').querySelectorAll('.num')].map(b => [b.dataset.n, b]));
    $('lista').scrollTop = 0;

    $('fase').textContent = J.modo === 'fase' ? `Fase ${J.nivel}` : J.modo === 'diario' ? 'Desafio do dia' : 'Jogo livre';
    const nums = `úmeros de ${faixa(comprimentos(J.p))} dígitos${J.p.dadas.length ? '' : ', nenhum pronto'}`;
    $('sabor').textContent = J.modo === 'fase' ? `${nomeSabor(J.nivel)}, n${nums}` : J.modo === 'diario' ? `${DIAS[diaDe(J.dia).getDay()]}, n${nums}` : 'N' + nums;
    $('dif').textContent = J.p.dif;
    medir(); pintar(); relogio();
  }

  // O maior tamanho de casa que cabe na tela.
  function medir() {
    if (!J) return;
    const caixa = $('palco'), folga = innerWidth > 820 ? 32 : 18, vao = 2, { linhas, colunas } = J.p;
    const larg = (caixa.clientWidth - folga - vao * colunas) / colunas;
    const alt = innerWidth > 820 ? (caixa.clientHeight - folga - 8 - vao * linhas) / linhas : 99;
    $('grade').style.setProperty('--c', Math.floor(Math.max(15, Math.min(larg, alt, 58))) + 'px');
  }

  // ---------- desenhar ----------
  // Casa colorida quer dizer "aqui há um número inteiro da lista", nunca "está certo".
  function pintar() {
    const inteira = J.p.vagas.map((v, k) => naLista(lido(k))), usados = new Set();
    inteira.forEach((x, k) => x && usados.add(lido(k)));
    const naMao = arrasto?.vivo ? arrasto.num : mao, origem = arrasto?.vivo ? arrasto.origem : -1;
    const linha = new Set(sel ? vaga(sel.v).casas : []), mira = new Set(naMao && alvo >= 0 ? vaga(alvo).casas : []), saindo = new Set(origem >= 0 ? vaga(origem).casas : []);
    // A pista some quando a fileira fica certa (pela pessoa ou por revelação).
    if (J.pista >= 0 && (J.fixos[J.pista] || lido(J.pista) === vaga(J.pista).num)) J.pista = -1;
    const pista = new Set(J.pista >= 0 ? vaga(J.pista).casas : []);
    casas.forEach((el, i) => {
      if (el.classList.contains('v')) return;
      const cheia = por[i].some(k => k >= 0 && inteira[k]);
      el.className = 'c' + (fixas[i] ? ' g' : cheia ? ' f' : J.dig[i] ? ' r' : '') + (linha.has(i) ? ' s' : '') +
        (sel?.i === i ? ' k' : '') + (mira.has(i) ? ' t' : '') + (saindo.has(i) && !fixas[i] ? ' o' : '') + (pista.has(i) ? ' p' : '');
      el.textContent = digito(i) ?? '';
    });
    for (const n in chips) {
      chips[n].className = 'num' + (usados.has(n) ? ' cortado' : '') + (naMao === n ? ' mao' : '');
      chips[n].setAttribute('aria-label', usados.has(n) ? `${n}, já está na grade` : n);
    }
    $('postos').textContent = `${usados.size} de ${J.p.vagas.length}`;
    $('b-desfazer').disabled = !passado.length;
    $('b-apagar').disabled = !sel || J.fixos[sel.v];
    $('b-dica').textContent = J.pista >= 0 ? 'Revelar' : 'Dica';
  }

  // Leva a lista até os números do tamanho da fileira escolhida.
  function mostrarGrupo() {
    const caixa = $('lista'), grupo = sel && chips[vaga(sel.v).num].closest('section');
    if (!grupo || caixa.scrollHeight <= caixa.clientHeight + 2) return;
    const g = grupo.getBoundingClientRect(), c = caixa.getBoundingClientRect();
    if (g.top < c.top || g.bottom > c.bottom) caixa.scrollBy({ top: g.top - c.top - 8, behavior: calmo.matches ? 'auto' : 'smooth' });
  }

  const relogio = () => { $('tempo').textContent = fmt(J.seg); };
  // O número que encaixa pula casa por casa, com uma mola: sobe, passa um pouco do tamanho e assenta.
  const pular = k => { if (!calmo.matches) vaga(k).casas.forEach((i, p) => casas[i].animate([{ scale: 1, translate: '0 0' }, { scale: 1.2, translate: '0 -4px', offset: 0.35 }, { scale: 0.95, translate: '0 0', offset: 0.7 }, { scale: 1, translate: '0 0' }], { duration: 380, delay: p * 30, easing: 'ease-out' })); };

  // ---------- jogadas ----------
  const lembrar = () => { passado.push({ ...J.dig }); if (passado.length > 300) passado.shift(); };
  function depois() {
    pintar(); salvar();
    if (J.p.vagas.every((v, k) => lido(k) === v.num)) vencer();
    else if (J.p.vagas.every((v, k) => !lido(k).includes(' '))) falar('A grade está cheia, mas ainda há número sem riscar na lista.');
  }
  // Os erros são contados em silêncio e só aparecem no fim.
  const contar = k => { if (lido(k) !== vaga(k).num) J.erros++; };

  // Só não entra o que é fisicamente impossível: tamanho diferente ou dígito fixo no caminho.
  const cabe = (k, num) => vaga(k).casas.length === num.length && vaga(k).casas.every((i, p) => !fixas[i] || fixas[i] === num[p]);

  function colocar(k, num, origem = -1) {
    if (J.fim || k === origem || !cabe(k, num)) return false;
    lembrar();
    if (origem >= 0) retirar(origem);
    vaga(k).casas.forEach((i, p) => { if (!fixas[i]) J.dig[i] = num[p]; });
    contar(k);
    sel = null; mao = null; alvo = -1;
    toque(); depois();
    if (!J.fim) pular(k);
    return true;
  }

  // Tira um número, deixando os dígitos que também pertencem a um número inteiro no cruzamento.
  function retirar(k) {
    const c = vaga(k).casas, num = lido(k), livres = c.filter(i => !fixas[i]);
    livres.forEach(i => { const o = por[i][1 - vaga(k).d]; if (o < 0 || !naLista(lido(o))) delete J.dig[i]; });
    if (lido(k) === num) livres.forEach(i => delete J.dig[i]);
  }

  function limparFileira() {
    if (!sel || J.fim || J.fixos[sel.v]) return;
    lembrar(); retirar(sel.v);
    sel.i = vaga(sel.v).casas[0];
    depois();
  }

  function desfazer() {
    if (!passado.length || J.fim) return;
    J.dig = passado.pop(); sel = null; mao = null;
    depois();
  }

  function digitar(d) {
    if (!sel) { falar('Clique em uma fileira da grade para digitar nela.'); return; }
    const c = vaga(sel.v).casas, ultima = c.findLastIndex(i => !fixas[i]);
    let p = c.indexOf(sel.i);
    if (fixas[c[p]]) {
      // Quem digita o número inteiro passa por cima dos dígitos já prontos.
      if (fixas[c[p]] === d) { if (p < c.length - 1) sel.i = c[p + 1]; pintar(); return; }
      p = c.findIndex((i, q) => q > p && !fixas[i]);
      if (p < 0) return;
    }
    const faltava = lido(sel.v).includes(' ');
    lembrar();
    J.dig[c[p]] = d;
    if (p < c.length - 1) sel.i = c[p + 1];
    if ((faltava || p === ultima) && naLista(lido(sel.v))) contar(sel.v);
    nota(700, 0, 0.05, 'sine', 0.05);
    depois();
  }

  function apagarDigito() {
    if (!sel) return;
    const c = vaga(sel.v).casas, p = c.indexOf(sel.i);
    if (!J.dig[sel.i] && p > 0) sel.i = c[p - 1];
    if (J.dig[sel.i]) { lembrar(); delete J.dig[sel.i]; }
    depois();
  }

  function selecionar(i) {
    if (sel && vaga(sel.v).casas.includes(i)) {
      const outra = por[i][1 - vaga(sel.v).d];
      if ((sel.i === i || sel.clique === i) && outra >= 0) sel = { v: outra, i: vaga(outra).casas[0], clique: i };
      else sel = { v: sel.v, i, clique: i };
    } else {
      const ops = por[i].filter(k => k >= 0), k = ops.find(x => vaga(x).casas[0] === i) ?? ops[0];
      sel = { v: k, i: vaga(k).casas[0], clique: i };
    }
    pintar(); mostrarGrupo();
  }

  function andar(dx, dy) {
    if (!sel) { proximaVaga(); return; }
    const { colunas, linhas } = J.p, d = dy ? 1 : 0;
    if (vaga(sel.v).d !== d && por[sel.i][d] >= 0) { sel = { v: por[sel.i][d], i: sel.i }; pintar(); return; }
    let l = Math.floor(sel.i / colunas) + dy, c = sel.i % colunas + dx;
    while (l >= 0 && c >= 0 && l < linhas && c < colunas) {
      const i = l * colunas + c, k = por[i][d] >= 0 ? por[i][d] : por[i][1 - d];
      if (k >= 0) { sel = { v: k, i }; break; }
      l += dy; c += dx;
    }
    pintar(); mostrarGrupo();
  }

  function proximaVaga() {
    const n = J.p.vagas.length;
    for (let k = 1; k <= n; k++) {
      const v = ((sel ? sel.v : -1) + k) % n;
      if (lido(v).includes(' ')) { sel = { v, i: vaga(v).casas[0] }; pintar(); mostrarGrupo(); return; }
    }
  }

  // A dica tem dois passos. O primeiro aponta uma fileira que a lógica já resolve
  // com o que está certo na grade e diz por quê. O segundo revela essa fileira e a trava.
  const PORQUE = {
    so: 'Com os dígitos que já cruzam esta fileira, só um número da lista cabe nela.',
    um: 'Tem um número da lista que só cabe nesta fileira, em nenhum outro lugar.',
    cruz: 'Compare as opções desta fileira com as das fileiras que a cortam: só uma combina com todos os cruzamentos.',
  };
  function dica() {
    if (!J || J.fim) return;
    if (J.pista >= 0) { revelar(J.pista); return; }
    const certas = J.p.vagas.map((v, k) => k).filter(k => J.fixos[k] || lido(k) === vaga(k).num);
    const r = Gerador.pista(J.p.vagas, certas);
    if (!r) { revelar(J.p.vagas.findIndex((v, k) => !certas.includes(k))); return; }
    // Prefere a fileira escolhida, depois uma que a cruza, depois uma ainda vazia.
    const cruza = k => sel && vaga(k).casas.some(i => vaga(sel.v).casas.includes(i));
    const peso = ([k, , tipo]) => (sel?.v === k ? 8 : 0) + (cruza(k) ? 3 : 0) + (lido(k).trim() ? 0 : 2) + (tipo === 'so' ? 1 : 0);
    const [k, , tipo] = r.certos.reduce((a, b) => (peso(b) > peso(a) ? b : a));
    const antes = sel && sel.v !== k && !J.fixos[sel.v] && lido(sel.v) !== vaga(sel.v).num;
    J.pista = k; J.pistas = (J.pistas || 0) + 1;
    sel = { v: k, i: vaga(k).casas[0] }; mao = null;
    nota(784, 0, 0.18, 'sine', 0.08);
    falar((antes ? 'A fileira escolhida ainda não sai. Olhe esta: ' : '') + PORQUE[r.cruzou ? 'cruz' : tipo] + ' Se precisar, clique em Revelar.');
    pintar(); mostrarGrupo(); salvar();
  }

  function revelar(k) {
    if (k < 0) return;
    const num = vaga(k).num;
    J.p.vagas.forEach((v, x) => { if (x !== k && !J.fixos[x] && lido(x) === num) retirar(x); });
    J.dicas++; J.fixos[k] = true; J.pista = -1;
    fixar(k);
    sel = null; mao = null; passado = [];
    nota(880, 0, 0.3, 'sine');
    falar(`Revelei o ${num}.`);
    depois();
    if (!J.fim) pular(k);
  }

  // ---------- arrastar ----------
  // A mira só diz sobre qual fileira o ponteiro está, seja qual for o tamanho dela.
  // Num cruzamento vale a direção em que a pessoa desliza.
  function alvoEm(x, y, num) {
    const r = $('grade').getBoundingClientRect(), passo = r.width / J.p.colunas;
    const cx = (x - r.left) / passo, cy = (y - r.top) / passo, c = Math.floor(cx), l = Math.floor(cy);
    if (c < 0 || l < 0 || c >= J.p.colunas || l >= J.p.linhas) return -1;
    let melhor = -1, menor = 9;
    por[l * J.p.colunas + c].forEach((k, d) => {
      if (k < 0) return;
      const n = Math.abs(d ? cx - c - 0.5 : cy - l - 0.5) - (k === alvo ? 0.25 : 0) + (vaga(k).casas.length === num.length ? 0 : 0.35);
      if (n < menor) { menor = n; melhor = k; }
    });
    return melhor;
  }

  let fantasma;
  function erguer(a) {
    a.vivo = true; mao = null; sel = null;
    fantasma = document.createElement('div');
    fantasma.className = 'fantasma';
    fantasma.textContent = a.num;
    document.body.append(fantasma);
    levar(a, a.x, a.y);
  }
  function levar(a, x, y) {
    a.x = x; a.y = y;
    alvo = alvoEm(x, y, a.num);
    const w = fantasma.offsetWidth, h = fantasma.offsetHeight;
    fantasma.style.transform = `translate(${x - w / 2}px, ${y - h - (a.toque ? 34 : 14)}px) rotate(-3deg)`;
    pintar();
  }
  function largar(solta) {
    const a = arrasto;
    clearTimeout(a?.espera);
    arrasto = null;
    if (!a?.vivo) return;
    fantasma.remove();
    ignorarClique = true; setTimeout(() => { ignorarClique = false; }, 0);
    const k = alvo;
    alvo = -1;
    if (solta && k >= 0 && colocar(k, a.num, a.origem)) return;
    const w = $('waffle').getBoundingClientRect(), fora = a.x < w.left || a.x > w.right || a.y < w.top || a.y > w.bottom;
    if (solta && a.origem >= 0 && fora) { lembrar(); retirar(a.origem); toque(); depois(); } else pintar();
  }
  function pegar(e, num, origem) {
    const a = { num, origem, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId, toque: e.pointerType === 'touch', vivo: false };
    if (a.toque) a.espera = setTimeout(() => erguer(a), 170); // deslizar rápido rola a página
    arrasto = a;
  }

  $('lista').addEventListener('pointerdown', e => {
    const b = e.target.closest('.num');
    if (b && !b.classList.contains('cortado') && !e.button && J && !J.fim) pegar(e, b.dataset.n, -1);
  });
  // Um número já posto pode ser arrastado para outra fileira ou para fora da grade.
  $('grade').addEventListener('pointerdown', e => {
    const el = e.target.closest('.c');
    if (!el || e.button || !J || J.fim || mao) return;
    const ops = por[+el.dataset.i].filter(k => k >= 0 && !J.fixos[k] && naLista(lido(k)));
    if (!ops.length) return;
    const k = sel && ops.includes(sel.v) ? sel.v : ops[0];
    pegar(e, lido(k), k);
  });
  addEventListener('pointermove', e => {
    const a = arrasto;
    if (a && a.id === e.pointerId) {
      if (a.vivo) { levar(a, e.clientX, e.clientY); return; }
      const d = Math.hypot(e.clientX - a.x0, e.clientY - a.y0);
      if (a.toque) { if (d > 10) largar(false); }
      else if (d > 5) { a.x = e.clientX; a.y = e.clientY; erguer(a); }
    } else if (mao) {
      const novo = alvoEm(e.clientX, e.clientY, mao);
      if (novo !== alvo) { alvo = novo; pintar(); }
    }
  });
  addEventListener('pointerup', e => { if (arrasto?.id === e.pointerId) largar(true); });
  addEventListener('pointercancel', () => largar(false));
  addEventListener('blur', () => largar(false));
  document.addEventListener('touchmove', e => { if (arrasto?.vivo) e.preventDefault(); }, { passive: false });
  document.querySelector('main').addEventListener('contextmenu', e => { if (e.target.closest('.num, .grade')) e.preventDefault(); });

  $('lista').addEventListener('click', e => {
    const b = e.target.closest('.num'), num = b?.dataset.n;
    if (!num || ignorarClique || J.fim) return;
    if (b.classList.contains('cortado')) { // mostra onde você pôs esse número
      const k = J.p.vagas.findIndex((v, x) => lido(x) === num);
      mao = null; sel = { v: k, i: vaga(k).casas[0] };
      pintar(); return;
    }
    if (sel && lido(sel.v).includes(' ') && colocar(sel.v, num)) return;
    mao = mao === num ? null : num; sel = null; alvo = -1;
    if (mao) falar(`Clique na fileira onde você quer pôr o ${num}.`);
    pintar();
  });
  $('grade').addEventListener('click', e => {
    if (!J || J.fim || ignorarClique) return;
    const el = e.target.closest('.c');
    if (mao) { const k = alvoEm(e.clientX, e.clientY, mao); if (k >= 0) colocar(k, mao); } else if (el) selecionar(+el.dataset.i);
  });

  document.addEventListener('keydown', e => {
    if (!J || J.fim || document.querySelector('dialog[open]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); desfazer(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const botao = document.activeElement?.tagName === 'BUTTON';
    const seta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (/^\d$/.test(e.key)) digitar(e.key);
    else if (seta) andar(...seta);
    else if (e.key === 'Backspace') apagarDigito();
    else if (e.key === 'Delete') limparFileira();
    else if (e.key === 'Escape') { largar(false); sel = null; mao = null; alvo = -1; pintar(); }
    else if (e.key === ' ' && !botao && sel) {
      const o = por[sel.i][1 - vaga(sel.v).d];
      if (o >= 0) { sel = { v: o, i: sel.i }; pintar(); }
    } else if (e.key === 'Enter' && !botao) proximaVaga();
    else return;
    e.preventDefault();
  });

  // ---------- fim de jogo e histórico ----------
  // 60% precisão + 40% ritmo, menos 10% por dica. O tempo esperado cresce com a dificuldade.
  function desempenho(colocados, erros, dicas, seg, dif, pistas = 0) {
    const precisao = colocados / Math.max(1, colocados + erros), esperado = colocados * (8 + dif * 0.04);
    return Math.round(1000 * (0.6 * precisao + 0.4 * Math.min(1, esperado / Math.max(1, seg))) * 0.9 ** dicas * 0.97 ** pistas);
  }

  function vencer() {
    J.fim = true;
    const total = J.p.vagas.length, colocados = Math.max(0, total - J.p.dadas.length - J.dicas), est = pontuarEstrelas(), seg = Math.round(J.seg);
    const h = { quando: Date.now(), modo: J.modo, nivel: J.nivel, dia: J.dia, tam: comprimentos(J.p), nums: total, seg, erros: J.erros, dicas: J.dicas, pistas: J.pistas || 0, est, dif: J.p.dif, des: desempenho(colocados, J.erros, J.dicas, seg, J.p.dif, J.pistas || 0) };
    const melhor = Math.max(0, ...H.map(x => x.des)), maisDificil = Math.max(0, ...H.map(x => x.dif)), primeira = !H.length;
    H.push(h);
    const gravou = guarda.gravar('historico', H);
    if (J.modo === 'fase') {
      S.estrelas[J.nivel] = Math.max(S.estrelas[J.nivel] || 0, est);
      S.liberado = Math.max(S.liberado, J.nivel + 1);
    }
    if (J.modo === 'diario') {
      S.diario ??= {};
      const antes = S.diario[J.dia];
      if (!antes || seg < antes.seg) S.diario[J.dia] = { seg, est, erros: J.erros };
    }
    salvar();
    pintar();
    falar('Tudo certo! Você resolveu no escuro.', 'feliz');
    [0, 2, 4, 5, 7].forEach((x, i) => nota(ESCALA[x], 0.15 + i * 0.11, 0.3));
    chover();
    $('b-trocar').textContent = 'Continuar';
    $('v-estrelas').innerHTML = [1, 2, 3].map(x => estrela(x <= est)).join('');
    $('t-vitoria').textContent = J.modo === 'fase' ? `Fase ${J.nivel} concluída!` : J.modo === 'diario' ? 'Desafio do dia concluído!' : 'Jogo concluído!';
    const seq = sequencia();
    $('v-frase').textContent = !gravou ? 'O navegador não deixou gravar este resultado no histórico.'
      : J.modo === 'diario' ? (seq > 1 ? `${seq} dias seguidos de desafio! Amanhã tem outro.` : 'Amanhã tem outro desafio. Volte para começar uma sequência!')
      : primeira ? 'Primeiro resultado gravado no seu histórico.'
      : h.des > melhor ? 'Seu melhor desempenho até hoje!'
      : h.dif > maisDificil ? 'O jogo mais difícil que você já venceu!'
      : 'Resultado gravado no seu histórico.';
    $('v-numeros').innerHTML = cartoes([['Tempo', fmt(seg), `${total} números`], ['Desempenho', h.des, 'de 1000'], ['Dificuldade', h.dif, 'de 1000'], ['Erros', h.erros, h.erros === 1 ? 'vez fora do lugar' : 'vezes fora do lugar']]);
    $('v-seguir').textContent = J.modo === 'fase' ? `Ir para a fase ${J.nivel + 1}` : J.modo === 'diario' ? `Voltar para a fase ${S.liberado}` : 'Mais um igual';
    rotuloDiario();
    setTimeout(() => { $('d-vitoria').showModal(); $('v-seguir').focus(); }, calmo.matches ? 200 : 900);
  }

  const COR = { des: '#2a78d6', dif: '#d6336c' };
  const titulo = h => (h.modo === 'fase' ? `Fase ${h.nivel}` : h.modo === 'diario' ? 'Desafio' : 'Livre');
  function faixa(t) {
    if (t.length === 1) return `${t[0]}`;
    return t.at(-1) - t[0] === t.length - 1 ? `${t[0]} a ${t.at(-1)}` : `${t.slice(0, -1).join(', ')} e ${t.at(-1)}`;
  }
  const cartoes = v => v.map(x => `<div><dt>${x[0]}</dt><dd>${x[1]}</dd><small>${x[2]}</small></div>`).join('');

  function abrirHistorico() {
    const caixa = $('historico');
    if (!H.length) caixa.innerHTML = '<p class="vazio">Ainda não há jogos vencidos. Termine o primeiro e aqui aparecem seu tempo, seu desempenho e a dificuldade de cada jogo.</p>';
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
        <div class="rolar" tabindex="0"><table><thead><tr>${['Data', 'Jogo', 'Dígitos', 'Tempo', 'Erros', 'Dicas', 'Desempenho', 'Dificuldade'].map(x => `<th>${x}</th>`).join('')}</tr></thead>
        <tbody>${H.toReversed().map(h => `<tr>${[new Date(h.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), titulo(h), faixa(h.tam), fmt(h.seg), h.erros, h.dicas, h.des, h.dif].map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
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
    const mostrar = i => {
      foco = Math.max(0, Math.min(v.length - 1, i));
      const h = v[foco];
      mira.setAttribute('d', `M${X(foco)} ${topo}V${A - base}`); mira.setAttribute('visibility', 'visible');
      balao.innerHTML = `${titulo(h)}, ${new Date(h.quando).toLocaleDateString('pt-BR')}<br><i style="background:#7db4f5"></i><b>${h.des}</b> desempenho<br><i style="background:#ff8fb3"></i><b>${h.dif}</b> dificuldade<br><b>${fmt(h.seg)}</b> de jogo`;
      balao.hidden = false;
      const w = balao.offsetWidth;
      balao.style.left = (X(foco) + 12 + w > W ? Math.max(0, X(foco) - 12 - w) : X(foco) + 12) + 'px';
    };
    const sumir = () => { balao.hidden = true; mira.setAttribute('visibility', 'hidden'); };
    cx.onpointermove = ev => {
      const x = ev.clientX - cx.getBoundingClientRect().left;
      mostrar(v.reduce((m, h, i) => (Math.abs(X(i) - x) < Math.abs(X(m) - x) ? i : m), 0));
    };
    cx.onpointerleave = sumir; cx.onblur = sumir;
    cx.onfocus = () => { if (cx.matches(':focus-visible')) mostrar(foco); };
    cx.onkeydown = ev => { const p = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; if (p) { mostrar(foco + p); ev.preventDefault(); } };
  }

  function baixar() {
    const dois = x => String(x).padStart(2, '0');
    const cab = ['data', 'hora', 'modo', 'fase', 'digitos', 'quantidade de numeros', 'tempo em segundos', 'erros', 'dicas', 'estrelas', 'desempenho (0 a 1000)', 'dificuldade (0 a 1000)'];
    const linhas = H.map(h => {
      const q = new Date(h.quando);
      return [`${dois(q.getDate())}/${dois(q.getMonth() + 1)}/${q.getFullYear()}`, `${dois(q.getHours())}:${dois(q.getMinutes())}`, h.modo, h.nivel || '', faixa(h.tam), h.nums, h.seg, h.erros, h.dicas, h.est, h.des, h.dif];
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + [cab, ...linhas].map(l => l.join(';')).join('\r\n')], { type: 'text/csv' }));
    a.download = 'cruzanumeros-historico.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // Chuva de confeitos na vitória.
  function chover() {
    if (calmo.matches) return;
    const cv = $('chuva'), g = cv.getContext('2d'), cores = ['#ff7a9c', '#ffc21a', '#4fb8e8', '#9b6be0', '#35b88f', '#ff9650'];
    cv.width = innerWidth; cv.height = innerHeight;
    const gotas = Array.from({ length: 170 }, (_, i) => ({ x: Math.random() * cv.width, y: -Math.random() * cv.height * 0.9 - 20, v: 3.5 + Math.random() * 4, a: Math.random() * 6, g: (Math.random() - 0.5) * 0.18, c: cores[i % 6] }));
    const inicio = performance.now();
    const quadro = t => {
      g.clearRect(0, 0, cv.width, cv.height);
      if (t - inicio > 4500) return;
      gotas.forEach(p => {
        p.y += p.v; p.a += p.g;
        g.save(); g.translate(p.x + Math.sin(p.y / 50) * 14, p.y); g.rotate(p.a);
        g.strokeStyle = p.c; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(-6, 0); g.lineTo(6, 0); g.stroke(); g.restore();
      });
      requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
  }

  // ---------- janelas e botões ----------
  function abrirMapa() {
    const quantos = Math.max(8, Math.ceil(S.liberado / 5));
    $('mapa').innerHTML = Array.from({ length: quantos }, (_, k) => {
      const s = SABORES[k % 8];
      const bts = [1, 2, 3, 4, 5].map(x => {
        const n = k * 5 + x, e = S.estrelas[n] || 0, atual = J?.modo === 'fase' && J.nivel === n && !J.fim;
        return `<button data-n="${n}" class="${atual ? 'agora' : ''}" ${n > S.liberado ? 'disabled' : ''} aria-label="Fase ${n}${n > S.liberado ? ', bloqueada' : e ? `, ${e} estrelas` : ''}">${n}<i>${estrela(1).repeat(e)}</i></button>`;
      }).join('');
      const c = Gerador.fase(k * 5 + 1);
      return `<div style="--f:${s[1]};--k:${s[2]};--o:${s[3]};--t:${s[6]}"><div><b>${nomeSabor(k * 5 + 1)}</b><small>${faixa(c.tamanhos)} dígitos${c.dadas ? '' : ' · nenhum pronto'}</small></div><span>${bts}</span></div>`;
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

  const opcoes = (id, tipo, itens, marcado) => { $(id).querySelector('.opcoes').innerHTML = itens.map(([v, t]) => `<label><input type="${tipo}" name="${id}" id="${id}-${v}" value="${v}" ${marcado(v) ? 'checked' : ''}><span>${t}</span></label>`).join(''); };
  $('b-livre').onclick = () => {
    opcoes('f-tam', 'checkbox', [3, 4, 5, 6, 7, 8, 9, 10].map(x => [x, x]), v => S.livre.tam.includes(v));
    opcoes('f-tab', 'radio', [['pequeno', 'Pequeno'], ['medio', 'Médio'], ['grande', 'Grande']], v => S.livre.tab === v);
    opcoes('f-dif', 'radio', [['facil', 'Fácil'], ['medio', 'Média'], ['dificil', 'Difícil']], v => S.livre.dif === v);
    $('aviso-livre').textContent = '';
    $('d-livre').showModal();
  };
  $('b-gerar').onclick = () => {
    const marc = id => [...$(id).querySelectorAll(':checked')].map(x => x.value), tam = marc('f-tam').map(Number);
    if (!tam.length) { $('aviso-livre').textContent = 'Escolha pelo menos um tamanho de número.'; return; }
    S.livre = { tam, tab: marc('f-tab')[0], dif: marc('f-dif')[0] };
    $('d-livre').close(); comecar('livre', S.livre);
  };

  const repetir = passo => (J.modo === 'fase' ? comecar('fase', J.nivel + passo) : J.modo === 'diario' ? comecar('fase', S.liberado) : comecar('livre', { tam: J.tam, tab: J.tab, dif: J.dificuldade }));
  // Trocar de jogo no meio perde o que foi feito, então pede um segundo clique.
  let armado;
  function desarmarTroca() { clearTimeout(armado); armado = 0; $('b-trocar').textContent = J?.modo === 'diario' ? 'Voltar às fases' : 'Sortear outro'; }
  $('b-trocar').onclick = () => {
    if (J.fim) { repetir(1); return; }
    const mexeu = J.dicas || J.pistas || Object.keys(J.dig).length;
    if (mexeu && !armado) { $('b-trocar').textContent = J.modo === 'diario' ? 'Largar o desafio?' : 'Perder este jogo?'; armado = setTimeout(desarmarTroca, 3500); return; }
    desarmarTroca(); repetir(0);
  };
  $('v-seguir').onclick = () => { $('d-vitoria').close(); repetir(1); };
  $('v-historico').onclick = () => { $('d-vitoria').close(); abrirHistorico(); };

  // O botão mostra a sequência de dias e se o de hoje já foi.
  function rotuloDiario() {
    const n = sequencia(), feito = S.diario?.[hoje()];
    $('b-diario').innerHTML = `Desafio do dia${n ? `<span class="selo" aria-label="${n} ${n > 1 ? 'dias seguidos' : 'dia'}${feito ? ', o de hoje já foi' : ''}">${feito ? '✓ ' : ''}${n}</span>` : ''}`;
  }
  $('b-diario').onclick = () => {
    const d = hoje(), feito = S.diario?.[d];
    if (J?.modo === 'diario' && J.dia === d && !J.fim) { falar('Você já está no desafio de hoje.'); return; }
    if (feito) {
      const n = sequencia();
      falar(`O desafio de hoje já foi, em ${fmt(feito.seg)}${n > 1 ? `, e são ${n} dias seguidos` : ''}. Amanhã tem outro!`, 'feliz');
      return;
    }
    comecar('diario', d);
  };

  const rotuloSom = () => { $('b-som').textContent = S.som ? 'Som ligado' : 'Som desligado'; $('b-som').setAttribute('aria-pressed', S.som); };
  $('b-som').onclick = () => { S.som = !S.som; rotuloSom(); nota(659); salvar(); };
  $('b-fases').onclick = abrirMapa;
  $('b-historico').onclick = abrirHistorico;
  $('b-ajuda').onclick = () => $('d-ajuda').showModal();
  $('b-dica').onclick = dica;
  $('b-desfazer').onclick = desfazer;
  $('b-apagar').onclick = limparFileira;
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d && d.id !== 'd-vitoria') d.close(); }));

  // O relógio só anda com o jogo à vista.
  let passos = 0;
  setInterval(() => {
    if (!J || J.fim || document.hidden || document.querySelector('dialog[open]')) return;
    J.seg++; relogio();
    if (++passos % 5 === 0) guarda.gravar('atual', J);
  }, 1000);
  addEventListener('pagehide', () => { if (J) salvar(); });
  const olho = new ResizeObserver(medir);
  olho.observe($('palco'));
  addEventListener('resize', () => { if ($('d-historico').open && H.length) grafico(); });

  rotuloSom(); rotuloDiario();
  if (J && !J.fim) { montar(); falar(J.seg ? 'Que bom que você voltou! Seu jogo está como você deixou.' : INICIO[0], 'feliz'); }
  else comecar('fase', S.liberado);
  // O atalho "Desafio do dia" da tela inicial chega com #desafio: abre direto nele (ou diz que o de hoje já foi).
  if (location.hash === '#desafio') { history.replaceState(null, '', location.pathname + location.search); $('b-diario').click(); }
}
