// Pôquer (Texas Hold'em) contra bots: a tela inicial, a mesa, as fichas voando, os lances, o
// showdown, o painel de ensino (o modo aprendiz e as dicas) e as regras. As regras do jogo ficam
// em motor.js e os bots em bots.js; o baralho desenhado e os sons vêm da Caxeta.
'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const criarEl = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const PK = Poquer, B = PoquerBots;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const escapar = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sortear = v => v[Math.floor(Math.random() * v.length)];
  const fmt = x => Math.round(x).toLocaleString('pt-BR');
  const pct = x => `${Math.round(x * 100)}%`;
  const nome = c => Desenho.nome(c);
  const nomes = cs => cs.map(nome).join(' ');
  const EU = 0;

  // ---------- Guardado no navegador ----------
  const CHAVE = 'poquer.partida.v1', CHAVE_PREF = 'poquer.preferencias.v1', CHAVE_NUM = 'poquer.numeros.v1';
  const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço: segue na memória */ } };

  // Os mesmos personagens da Caxeta e do Truco, mais o Nico.
  const ROSTOS = [
    { nome: 'Juca', cor: '#3b82f6', nivel: 'medio' },
    { nome: 'Dona Cida', cor: '#ec4899', nivel: 'dificil' },
    { nome: 'Tião', cor: '#22c55e', nivel: 'facil' },
    { nome: 'Bia', cor: '#a855f7', nivel: 'medio' },
    { nome: 'Nico', cor: '#14b8a6', nivel: 'dificil' },
  ];
  const COR_EU = '#f97316';
  const PREF = Object.assign({ estrutura: 'torneio', ritmo: 'normal', qtd: 3, nome: 'Você', aprendiz: true, dicas: true, som: true, rapido: false, painel: true, bots: [] }, ler(CHAVE_PREF, {}));
  PREF.bots = ROSTOS.map((r, i) => ({ ...r, ...(PREF.bots[i] || {}) }));
  if (!PK.ESTRUTURAS[PREF.estrutura]) PREF.estrutura = 'torneio';
  if (!PK.RITMOS[PREF.ritmo]) PREF.ritmo = 'normal';
  PREF.qtd = Math.max(1, Math.min(5, PREF.qtd | 0 || 3));
  const salvarPref = () => gravar(CHAVE_PREF, PREF);
  Som.ligado = PREF.som;

  const NUM_VAZIO = {
    torneios: 0, vitorias: 0, lugares: 0, melhorLugar: null,
    livre: { maos: 0, saldo: 0, compras: 0 },
    maos: 0, ganhas: 0, semShow: 0, show: 0, showGanhos: 0, desistiu: 0, maiorPote: 0, melhorMao: null,
    contra: { facil: { p: 0, v: 0 }, medio: { p: 0, v: 0 }, dificil: { p: 0, v: 0 } },
  };
  const NUM = Object.assign(JSON.parse(JSON.stringify(NUM_VAZIO)), ler(CHAVE_NUM, {}));
  const salvarNum = () => gravar(CHAVE_NUM, NUM);

  // ---------- Estado da tela ----------
  let P = null;            // a partida (motor.js)
  let bots = [];
  let conselheiro = null;  // um bot difícil que só observa: dá a chance, a dica e a leitura da mesa
  let vezResolver = null, perguntaResolver = null, seguirResolver = null;
  let ocupado = false;
  let distribuindo = null; // quantas cartas cada um já tem na tela, durante a distribuição
  let mesaVisivel = 0;     // cartas da mesa já mostradas
  let recolhido = false;   // as apostas da rodada já foram para o pote
  let poteNaTela = null;   // durante a entrega do pote: quanto ainda está no meio
  let destaque = null;     // { cinco: Set, principais: Set } no showdown
  let vencedores = new Set();
  let jaVirados = new Set();
  let valorAposta = 0;
  let geracao = 0, laco = -1;
  const baloes = {};
  const CANCELADO = Symbol('cancelado');

  // Sala com amigos. modoSala: null (contra o computador), 'mesa' (criei a sala: a partida roda aqui e eu sou o juiz)
  // ou 'conv' (entrei com o código: recebo a mesa pronta, virada para o meu lugar e só com as cartas que posso ver).
  let modoSala = null;
  let reserva = [];          // na mesa: o bot que joga por quem caiu da conexão
  let evN = 0;               // recados da partida: na mesa, quantos saíram; no convidado, o último que entrou
  let fila = [];             // no convidado: recados que ainda vão para a tela
  const CHAVE_SALA = 'poquer.sala.partida.v1';
  const CORES_AMIGOS = [COR_EU, '#38bdf8', '#a3e635', '#f472b6', '#facc15', '#c084fc'];
  const contar = () => !modoSala; // os números do jogo são só das partidas contra o computador

  const M = () => P.mao;
  // fora da mão o jogo anda mais depressa (só contra o computador: na sala o ritmo é o de todos); quem entrou
  // na sala e ficou para trás acelera as animações até alcançar a mesa
  const vel = () => (PREF.rapido ? 0.55 : 1) * (!modoSala && P && P.mao && P.mao.estado[EU] !== 'ativo' && P.mao.estado[EU] !== 'allin' ? 0.6 : 1) * (modoSala === 'conv' && fila.length > 1 ? 0.5 : 1);
  const quem = i => (i === EU ? 'Você' : P.jogadores[i].nome);
  const visaoEu = () => PK.visao(P, EU);
  const aprendiz = () => P && P.aprendiz;
  const dicas = () => P && P.dicas;
  async function pausa(ms) { const g = geracao; await espera(ms); if (g !== geracao) throw CANCELADO; }
  async function aguardar(pr) { const g = geracao; const r = await pr; if (g !== geracao) throw CANCELADO; return r; }
  const salvar = () => { if (P && modoSala !== 'conv') gravar(modoSala ? CHAVE_SALA : CHAVE, P); };

  // ---------- Falas ----------
  const FALAS = {
    mesa: ['Mesa.', 'Passo.', 'Mesa pra mim.'],
    paga: ['Pago.', 'Pago pra ver.', 'Tô dentro.', 'Vou junto.'],
    aposta: v => sortear([`Aposto ${v}.`, `${v}.`, `Vai ${v}.`]),
    aumenta: v => sortear([`Aumento pra ${v}!`, `Subo pra ${v}.`, `${v}!`]),
    tudo: ['All-in!', 'Vou com tudo!', 'Tudo!'],
    desiste: ['Tô fora.', 'Desisto.', 'Larguei.', 'Essa não.'],
    blefe: ['Era blefe!', 'Peguei vocês.', 'Não tinha nada!', 'Blefe, gente.'],
    tinha: ['Tinha mão!', 'Não era blefe.', 'Fizeram bem em largar.'],
  };

  // ---------- Memória das contas do painel (refazer só quando a mão muda) ----------
  let memoChave = '', memo = {};
  function lembrar(nomeMemo, f) {
    const m = M();
    const k = `${P.numero}|${m.eventos.length}|${m.mesa.length}|${m.fase}|${mesaVisivel}`;
    if (k !== memoChave) { memoChave = k; memo = {}; }
    if (!(nomeMemo in memo)) memo[nomeMemo] = f();
    return memo[nomeMemo];
  }
  const minhaVivo = () => P && P.mao && (M().estado[EU] === 'ativo' || M().estado[EU] === 'allin');
  const minhaChance = () => lembrar('chance', () => conselheiro.chance(visaoEu(), 900));
  const meuConselho = () => lembrar('conselho', () => (M().vez === EU && M().fase === 'apostas' ? B.conselho(visaoEu(), conselheiro) : null));
  const minhaMelhor = () => lembrar('melhor', () => (M().cartas[EU] ? PK.melhorMao([...M().cartas[EU], ...M().mesa.slice(0, mesaVisivel)]) : null));
  const oQuePodeVir = () => lembrar('vir', () => PK.chancesDeFechar(M().cartas[EU], M().mesa.slice(0, mesaVisivel), Math.random, 6000));
  const meusOuts = () => lembrar('outs', () => PK.outs(M().cartas[EU], M().mesa.slice(0, mesaVisivel)));
  // Com as cartas de todos abertas e só o river por vir: quantas cartas te dão o pote (ou o empate).
  const cartasQueGanham = () => lembrar('ganham' + mesaVisivel, () => {
    const m = M(), outros = m.estado.map((e, k) => k).filter(k => k !== EU && (m.estado[k] === 'ativo' || m.estado[k] === 'allin'));
    const mesa = m.mesa.slice(0, mesaVisivel), usadas = new Set([...mesa, ...m.cartas[EU]]);
    outros.forEach(k => m.cartas[k].forEach(c => usadas.add(c)));
    let ganha = 0, empata = 0;
    for (let c = 0; c < 52; c++) {
      if (usadas.has(c)) continue;
      const eu = PK.pontuar([...m.cartas[EU], ...mesa, c]), deles = Math.max(...outros.map(k => PK.pontuar([...m.cartas[k], ...mesa, c])));
      if (eu > deles) ganha++; else if (eu === deles) empata++;
    }
    return { ganha, empata, total: 52 - usadas.size };
  });
  // Com as cartas de todos abertas (all-in): a chance de cada um, como na televisão.
  const chancesAbertas = () => lembrar('abertas' + mesaVisivel, () => {
    const m = M(), vivos = m.estado.map((e, k) => k).filter(k => m.estado[k] === 'ativo' || m.estado[k] === 'allin');
    const mesa = m.mesa.slice(0, mesaVisivel), usadas = new Set(mesa);
    vivos.forEach(k => m.cartas[k].forEach(c => usadas.add(c)));
    const resto = [];
    for (let c = 0; c < 52; c++) if (!usadas.has(c)) resto.push(c);
    const pts = Array(P.n).fill(0), faltam = 5 - mesa.length;
    let total = 0;
    const conta = extra => {
      const tabua = [...mesa, ...extra];
      const sc = vivos.map(k => PK.pontuar([...m.cartas[k], ...tabua]));
      const melhor = Math.max(...sc), g = vivos.filter((k, q) => sc[q] === melhor);
      g.forEach(k => { pts[k] += 1 / g.length; });
      total++;
    };
    if (faltam === 0) conta([]);
    else if (faltam === 1) resto.forEach(a => conta([a]));
    else if (faltam === 2) { for (let i = 0; i < resto.length; i++) for (let j = i + 1; j < resto.length; j++) conta([resto[i], resto[j]]); }
    else {
      const r = resto.slice();
      for (let s = 0; s < 2500; s++) { for (let k = 0; k < faltam; k++) { const j = k + Math.floor(Math.random() * (r.length - k)); [r[k], r[j]] = [r[j], r[k]]; } conta(r.slice(0, faltam)); }
    }
    return pts.map(x => x / total);
  });

  // ---------- Tamanhos ----------
  let movel = false;
  function medir() {
    const vw = innerWidth, vh = innerHeight, raiz = document.documentElement.style;
    movel = vw <= 760;
    let cw, cc, cs;
    if (movel) {
      cw = Math.max(54, Math.min(78, vw * 0.19, vh * 0.1));
      cc = Math.max(40, Math.min(60, (vw - 40) / 5.6, vh * 0.075));
      cs = 26;
    } else {
      cw = Math.max(64, Math.min(104, vh * 0.125, vw * 0.075));
      cc = Math.max(54, Math.min(86, vh * 0.1, vw * 0.058));
      cs = vw < 1150 ? 30 : 36;
    }
    raiz.setProperty('--cw', Math.round(cw) + 'px');
    raiz.setProperty('--cc', Math.round(cc) + 'px');
    raiz.setProperty('--cs', cs + 'px');
    raiz.setProperty('--cc-mesa', Math.round(cc) + 'px');
  }
  addEventListener('resize', () => { medir(); if (P && P.mao && !$('#mesa').hidden) render(); });

  // ---------- Lugares na mesa ----------
  // Você fica embaixo; os outros, em volta, no sentido horário (a vez anda para a esquerda).
  // No celular (em pé) a mesa é estreita: os adversários ficam todos no alto, em lugares fixos
  // para cada tamanho de mesa (x em %, topo do lugar em px), e as cartas da mesa ficam no espaço
  // que sobra embaixo deles. As apostas de cada um aparecem no próprio lugar, não na mesa.
  const LUGARES_MOVEL = {
    1: [[50, 6]],
    2: [[22, 30], [78, 30]],
    3: [[14, 64], [50, 6], [86, 64]],
    4: [[14, 110], [26, 40], [74, 40], [86, 110]],
    5: [[14, 124], [20, 56], [50, 6], [80, 56], [86, 124]],
  };
  const MESA_MOVEL = { 1: 76, 2: 100, 3: 134, 4: 180, 5: 194 }; // de onde as cartas da mesa podem começar (px)
  const alturaFeltro = () => $('#feltro').clientHeight || 400;
  function angulo(i) { return ((90 + (i * 360) / P.n) * Math.PI) / 180; }
  function pontoLugar(i) {
    if (i === EU) return { x: 50, y: 100 };
    if (movel) { const [x, y] = LUGARES_MOVEL[P.n - 1][i - 1]; return { x, y: (y / alturaFeltro()) * 100 }; }
    const a = angulo(i);
    return { x: 50 + 42 * Math.cos(a), y: 49 + 39 * Math.sin(a) };
  }
  function pontoAposta(i) {
    if (i === EU) return { x: 50, y: movel ? 100 - (17 / alturaFeltro()) * 100 : 79 };
    if (movel) { const p = pontoLugar(i); return { x: p.x, y: p.y + (20 / alturaFeltro()) * 100 }; }
    const p = pontoLugar(i), f = 0.6;
    return { x: 50 + (p.x - 50) * f, y: 47 + (p.y - 49) * f + (p.y < 30 ? 4 : 0) };
  }
  // No celular, o tamanho das cartas da mesa e a altura delas dependem do espaço que sobrou.
  function ajustarMovel() {
    const c = $('#centro');
    if (!movel) { c.style.top = ''; document.documentElement.style.removeProperty('--cc-mesa'); return; }
    const H = alturaFeltro(), topo = MESA_MOVEL[P.n - 1], baixo = H - 34;
    const base = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cc')) || 56;
    const cc = Math.round(Math.max(34, Math.min(base, (baixo - topo - 32) / 1.4)));
    document.documentElement.style.setProperty('--cc-mesa', cc + 'px');
    const h = cc * 1.4 + 32;
    c.style.top = Math.round(topo + Math.max(0, (baixo - topo - h) / 2)) + 'px';
  }
  function pontoDealer(i) {
    if (i === EU) return movel ? null : { x: 40, y: 86 };  // no celular, o "Botão" já aparece no seu quadro
    const p = pontoLugar(i), a = angulo(i);
    // no celular não sobra espaço na mesa: o botão vira um selo no canto de cima do lugar
    const q = movel && document.querySelector(`.lugar[data-i="${i}"]`);
    if (q) {
      const f = $('#feltro').getBoundingClientRect(), r = q.getBoundingClientRect();
      if (f.width && r.width) return { x: (((p.x < 50 ? r.right + 4 : r.left - 4) - f.left) / f.width) * 100, y: ((r.top + 12 - f.top) / f.height) * 100 };
    }
    const lado = p.y < 22 ? 7.5 : 5.5;
    return { x: 50 + (p.x - 50) * 0.74 + lado * Math.cos(a - Math.PI / 2), y: 48 + (p.y - 49) * 0.74 + lado * Math.sin(a - Math.PI / 2) };
  }
  function rectPonto(pt, w = 40, h = 40) {
    const r = $('#feltro').getBoundingClientRect();
    const x = r.left + (r.width * pt.x) / 100, y = r.top + (r.height * pt.y) / 100;
    return { left: x - w / 2, top: y - h / 2, width: w, height: h };
  }
  const rectDe = el => el.getBoundingClientRect();
  const rectLugar = i => rectDe(i === EU ? $('#eu') : document.querySelector(`.lugar[data-i="${i}"]`) || $('#feltro'));

  // ---------- Início ----------
  function montarInicio() {
    const capa = $('#leque-capa');
    capa.innerHTML = '';
    [['10♠', -28], ['J♠', -14], ['Q♠', 0], ['K♠', 14], ['A♠', 28]].forEach(([t, ang], k) => {
      const c = Desenho.carta(PK.deTexto(t));
      c.style.transform = `translateX(-50%) rotate(${ang}deg)`;
      c.style.animationDelay = `${k * 0.07}s`;
      capa.append(c);
    });
    [[18, 168, 'f1000'], [40, 186, 'f100'], [262, 178, 'f25']].forEach(([x, y, cls], k) => {
      const p = pilhaFichas(cls === 'f1000' ? 3200 : cls === 'f100' ? 420 : 105);
      p.classList.add('pilha-capa');
      p.style.left = x + 'px'; p.style.top = y + 'px';
      p.style.animationDelay = `${0.35 + k * 0.08}s`;
      capa.append(p);
    });

    const est = $('#estruturas');
    est.innerHTML = '';
    for (const [k, e] of Object.entries(PK.ESTRUTURAS)) {
      const b = criarEl('button', 'modo', `<b>${e.nome}</b><small>${e.resumo}</small>`);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', PREF.estrutura === k);
      b.onclick = () => { PREF.estrutura = k; salvarPref(); montarInicio(); };
      est.append(b);
    }
    const ritmos = $('#ritmos');
    ritmos.innerHTML = '';
    $('#campo-ritmo').hidden = PREF.estrutura !== 'torneio';
    for (const [k, r] of Object.entries(PK.RITMOS)) {
      const b = criarEl('button', '', `${r.nome}<small>a cada ${r.maos} mãos</small>`);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', PREF.ritmo === k);
      b.onclick = () => { PREF.ritmo = k; salvarPref(); montarInicio(); };
      ritmos.append(b);
    }
    const qtd = $('#qtd');
    qtd.innerHTML = '';
    for (let q = 1; q <= 5; q++) {
      const b = criarEl('button', '', String(q));
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', PREF.qtd === q);
      b.setAttribute('aria-label', `${q} ${q === 1 ? 'adversário' : 'adversários'}`);
      b.onclick = () => { PREF.qtd = q; salvarPref(); montarInicio(); };
      qtd.append(b);
    }
    const lista = $('#jogadores');
    lista.innerHTML = '';
    PREF.bots.slice(0, PREF.qtd).forEach((a, idx) => {
      const linha = criarEl('div', 'adversario');
      linha.style.animationDelay = `${idx * 0.04}s`;
      const av = criarEl('span', 'avatar p', escapar(a.nome.trim()[0]?.toUpperCase() || '?'));
      av.style.setProperty('--cor', a.cor);
      const ent = criarEl('input', 'entrada');
      ent.value = a.nome; ent.maxLength = 14; ent.setAttribute('aria-label', `Nome do adversário ${idx + 1}`);
      ent.oninput = () => { a.nome = ent.value; av.textContent = ent.value.trim()[0]?.toUpperCase() || '?'; salvarPref(); };
      const seg = criarEl('div', 'segmentos nivel');
      seg.setAttribute('role', 'radiogroup');
      for (const [nv, p] of Object.entries(B.PERFIS)) {
        const bt = criarEl('button', '', p.nome);
        bt.dataset.v = nv;
        bt.setAttribute('role', 'radio');
        bt.setAttribute('aria-checked', a.nivel === nv);
        bt.onclick = () => { a.nivel = nv; salvarPref(); seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x === bt)); };
        seg.append(bt);
      }
      linha.append(av, ent, seg);
      lista.append(linha);
    });
    const meu = $('#meu-nome');
    meu.value = PREF.nome;
    meu.oninput = () => { PREF.nome = meu.value; salvarPref(); };
    const ap = $('#aprendiz');
    ap.checked = PREF.aprendiz;
    ap.onchange = () => { PREF.aprendiz = ap.checked; salvarPref(); };
    const dc = $('#dicas');
    dc.checked = PREF.dicas;
    dc.onchange = () => { PREF.dicas = dc.checked; salvarPref(); };

    const cont = $('#continuar');
    cont.innerHTML = '';
    const salva = ler(CHAVE, null);
    if (salva && salva.versao === 1 && salva.campeao === null && salva.mao && !salva.jogadores[EU].fora) {
      const box = criarEl('div', 'continuar', `<p><b>Partida em andamento</b> · ${salva.estrutura === 'livre' ? 'mesa livre' : 'torneio'} com ${salva.n} na mesa, mão ${salva.numero}.<br>Você tem <b>${fmt(salva.jogadores[EU].fichas)}</b> fichas.</p>`);
      const linha = criarEl('div', 'linha-botoes');
      const b1 = criarEl('button', 'botao botao-ouro', 'Continuar partida');
      b1.onclick = () => continuar(salva);
      const b2 = criarEl('button', 'botao botao-fantasma', 'Abandonar');
      b2.onclick = () => { localStorage.removeItem(CHAVE); montarInicio(); };
      linha.append(b1, b2);
      box.append(linha);
      cont.append(box);
    }
    Salao.montarInicio($('.painel.preparo'));
  }

  function mostrar(tela) {
    $('#inicio').hidden = tela !== 'inicio';
    $('#mesa').hidden = tela !== 'mesa';
    if ($('#salao')) $('#salao').hidden = true;
    $('#topo-info').innerHTML = '';
    $('#b-painel').hidden = tela !== 'mesa';
    if (tela === 'inicio') { document.title = 'Pôquer'; montarInicio(); }
  }

  // ---------- Começar e continuar ----------
  function criarBots() {
    bots = P.jogadores.map(j => (j.humano ? null : B.criar(j.nivel, Math.random, j.temperamento)));
    conselheiro = B.criar('dificil', Math.random);
  }
  // A mesa limpa, sem nada da partida de antes.
  function limparMesa() {
    for (const id of ['lugares', 'apostas', 'pote', 'comunitarias', 'rua-nome', 'eu', 'mao', 'aviso', 'info-mesa', 'minha-mao', 'aula']) { const e = $('#' + id); if (!e) continue; e.innerHTML = ''; delete e.dataset.k; delete e.dataset.html; }
    $('#botao-dealer').hidden = true;
    $('#faixa').hidden = true;
  }
  function novaPartida() {
    abandonar();
    modoSala = null;
    limparMesa();
    const eu = { nome: PREF.nome.trim() || 'Você', humano: true, cor: COR_EU };
    const outros = PREF.bots.slice(0, PREF.qtd).map((b, i) => ({ nome: b.nome.trim() || ROSTOS[i].nome, cor: b.cor, nivel: b.nivel, temperamento: B.sortearTemperamento() }));
    P = PK.criar({ jogadores: [eu, ...outros], estrutura: PREF.estrutura, ritmo: PREF.ritmo });
    P.aprendiz = PREF.aprendiz; P.dicas = PREF.dicas;
    P.registro = [];
    criarBots();
    salvar();
    mostrar('mesa');
    medir();
    ajustarPainel();
    jogar();
  }
  function continuar(salva) {
    abandonar();
    modoSala = null;
    limparMesa();
    P = salva;
    P.registro = P.registro || [];
    criarBots();
    mostrar('mesa');
    medir();
    ajustarPainel();
    const m = M();
    mesaVisivel = m.mesa.length;
    jaVirados = new Set();
    render();
    jogar();
  }
  function abandonar() {
    geracao++;
    for (const r of [vezResolver, perguntaResolver, seguirResolver]) if (r) r(null);
    vezResolver = perguntaResolver = seguirResolver = null;
    $('#faixa').hidden = true;
    $('#grito').innerHTML = '';
    $('#voos').innerHTML = '';
    for (const k in baloes) delete baloes[k];
    distribuindo = null; mesaVisivel = 0; recolhido = false; poteNaTela = null; destaque = null; vencedores = new Set(); jaVirados = new Set(); ocupado = false;
    cancelarEsperas();
    acorda();
    $('#b-painel').hidden = true; // sem partida não há aula (a mesa mostra de novo quando começar)
    P = null;
  }

  // ---------- O laço da partida ----------
  async function jogar() {
    if (laco === geracao) return;
    const minha = (laco = geracao);
    try {
      while (P) {
        if (!P.mao || P.mao.fase === 'fim') {
          if (P.mao && P.mao.fase === 'fim') await fimDeMao();
          // na sala, quem cai do torneio assiste até o fim: a partida acaba quando sobra um
          if (P.campeao !== null || (!modoSala && P.jogadores[EU].fora)) { await fimDePartida(); break; }
          // na sala, na mesa livre, quem quebra compra de novo sozinho: a mesa não para por ninguém
          if (P.estrutura === 'livre' && modoSala) P.jogadores.forEach((j, k) => { if (j.humano && j.fichas === 0 && PK.recomprar(P, k)) avisar(`${k === EU ? 'Você comprou' : `<b>${escapar(j.nome)}</b> comprou`} mais ${fmt(P.fichasIniciais)} fichas.`); });
          if (P.estrutura === 'livre' && P.jogadores[EU].fichas === 0) {
            const compra = await pedirRecompra();
            if (!compra) { await fimDePartida(); break; }
            PK.recomprar(P, EU);
            if (contar()) { NUM.livre.compras++; salvarNum(); }
          }
          await iniciarMao();
          continue;
        }
        const m = M();
        if (m.fase === 'entre') await entreRuas();
        else if (m.vez === EU) await vezHumano();
        else if (P.jogadores[m.vez].remoto) await vezRemota(m.vez);
        else await vezBot(m.vez);
        if (laco !== geracao) throw CANCELADO;
      }
    } catch (e) {
      if (e !== CANCELADO) { console.error(e); avisar('Algo deu errado nesta jogada. A partida foi salva; recarregue a página para seguir.'); }
    } finally {
      if (laco === minha) laco = -1;
    }
  }

  async function iniciarMao() {
    PK.novaMao(P);
    bots.forEach(b => b && b.novaMao());
    reserva.forEach(b => b && b.novaMao());
    anunciar({ tipo: 'mao' });
    await maoNaTela();
  }
  // A mão nova na tela: as cartas voando e os blinds.
  async function maoNaTela() {
    conselheiro.novaMao();
    const m = M();
    mesaVisivel = 0; recolhido = false; poteNaTela = null; destaque = null; vencedores = new Set(); jaVirados = new Set();
    for (const k in baloes) delete baloes[k];
    P.registro = [];
    registrar(`<b>Mão ${m.numero}</b> · blinds ${fmt(m.pb)}/${fmt(m.gb)} · botão: ${escapar(quem(m.dealer))}`, 'cabeca');
    salvar();
    await distribuir();
    if (m.subiu) await gritar('Os blinds subiram', `agora ${fmt(m.pb)}/${fmt(m.gb)}`, true);
    registrar(`${escapar(quem(m.sb))} põe o small blind (${fmt(m.pb)}) e ${escapar(quem(m.bb))} o big blind (${fmt(m.gb)}).`);
  }

  // ---------- Distribuição ----------
  async function distribuir() {
    const m = M();
    distribuindo = Array(P.n).fill(0);
    render();
    Som.embaralha();
    await pausa(800 * vel());
    const de = rectPonto({ x: 50, y: 47 }, 40, 56);
    const voos = m.entrega.map((j, k) => espera(k * 60 * vel()).then(async () => {
      const para = j === EU ? rectDe($('#mao')) : rectLugar(j);
      const alvo = j === EU ? { left: para.left + para.width / 2 - 30 + (distribuindo[j] ? 34 : -34), top: para.top + 10, width: 60, height: 84 } : { left: para.left + para.width / 2 - 14, top: para.top + 4, width: 28, height: 40 };
      Som.desliza();
      const v = await voar({ de, para: alvo, carta: null, dur: 300 * vel(), rot0: 90, rot1: 0 });
      distribuindo[j]++;
      renderLugares(); renderMao();
      v.remove();
    }));
    await aguardar(Promise.all(voos));
    distribuindo = null;
    render();
    document.querySelectorAll('#mao .carta').forEach((c, k) => c.animate([{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(0)' }], { duration: 260, delay: k * 70, easing: 'ease-out', fill: 'backwards' }));
    // os blinds vão para a frente de quem pôs
    for (const k of [m.sb, m.bb]) voarFichas(rectLugar(k), rectPonto(pontoAposta(k)), m.apostas[k]);
    Som.ficha(); Som.ficha(0.08);
    await pausa(380 * vel());
  }

  // ---------- Animações ----------
  function voar({ de, para, carta = null, virar = false, dur = 380, rot0 = 0, rot1 = 0, atraso = 0 }) {
    const w = para.width, h = para.height;
    const v = criarEl('div', 'voo');
    v.style.width = w + 'px'; v.style.height = h + 'px';
    const mk = c => { const e = c === null ? Desenho.verso() : Desenho.carta(c); e.style.setProperty('--w', w + 'px'); return e; };
    if (virar) {
      const f = criarEl('div', 'face'), b = criarEl('div', 'costas');
      f.append(mk(carta)); b.append(mk(null));
      v.append(f, b);
    } else v.append(mk(carta));
    const pos = (r, s, rot, ry) => `translate(${r.left + r.width / 2 - w / 2}px, ${r.top + r.height / 2 - h / 2}px) perspective(900px) rotateY(${ry}deg) rotate(${rot}deg) scale(${s})`;
    const ry0 = virar ? 180 : 0;
    v.style.transform = pos(de, de.width / w, rot0, ry0);
    $('#voos').append(v);
    const anim = v.animate(Movimento.trajeto({ de, para, w, h, rot0, rot1, ry0, ry1: 0 }), { duration: dur, delay: atraso, easing: 'cubic-bezier(.3,.62,.25,1)', fill: 'both' });
    return anim.finished.then(() => v, () => v);
  }
  // fichas voando de um ponto a outro (o valor decide a cor e a altura da pilha)
  function voarFichas(de, para, valor, { dur = 420, atraso = 0 } = {}) {
    if (!valor) return Promise.resolve();
    const p = pilhaFichas(valor);
    p.classList.add('voando');
    $('#voos').append(p);
    const x0 = de.left + de.width / 2 - 14, y0 = de.top + de.height / 2 - 14, x1 = para.left + para.width / 2 - 14, y1 = para.top + para.height / 2 - 14;
    const quadros = Movimento.arco(x0, y0, x1, y1, { passos: 10 }).pts.map(({ t, x, y, sobe }) => ({ offset: t, transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(1 + 0.12 * sobe).toFixed(3)})`, opacity: 0.4 + 0.6 * t }));
    const a = p.animate(quadros, { duration: dur * vel(), delay: atraso, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
    return a.finished.then(() => p.remove(), () => p.remove());
  }
  const CORES_FICHA = [[5000, 'f5000'], [1000, 'f1000'], [500, 'f500'], [100, 'f100'], [25, 'f25'], [5, 'f5']];
  function pilhaFichas(valor) {
    const el = criarEl('div', 'pilha');
    let r = valor, k = 0;
    for (const [d, cls] of CORES_FICHA) while (r >= d && k < 7) { const f = criarEl('i', 'ficha ' + cls); f.style.setProperty('--k', k); el.append(f); r -= d; k++; }
    if (!k) { const f = criarEl('i', 'ficha f5'); f.style.setProperty('--k', 0); el.append(f); }
    el.style.setProperty('--altura', k || 1);
    return el;
  }

  // Grito no meio da mesa (all-in, blinds subindo).
  async function gritar(texto, sub = '', calmo = false) {
    const g = $('#grito');
    g.innerHTML = '';
    g.append(criarEl('div', 'g' + (calmo ? ' calmo' : ''), `${escapar(texto)}${sub ? `<small>${escapar(sub)}</small>` : ''}`));
    if (calmo) Som.vez(); else { Som.bate(); const mesa = $('#mesa'); mesa.classList.remove('treme'); void mesa.offsetWidth; mesa.classList.add('treme'); }
    await pausa(1300 * vel());
    g.innerHTML = '';
    $('#mesa').classList.remove('treme');
  }

  // ---------- Balões ----------
  function balao(i, html, tipo = '', ms = 1800) {
    baloes[i] = { html, tipo, ate: html === 'pensando' ? Infinity : Date.now() + ms };
    renderBaloes();
    if (html !== 'pensando') setTimeout(() => { if (baloes[i] && Date.now() >= baloes[i].ate) { delete baloes[i]; if (P) renderBaloes(); } }, ms + 30);
  }

  // ---------- Os lances ----------
  function textoLance(ev, curto = false) {
    const v = ev.valor !== undefined ? fmt(ev.valor) : '';
    switch (ev.tipo) {
      case 'blind': return ev.qual === 'sb' ? `Small blind ${v}` : `Big blind ${v}`;
      case 'mesa': return 'Mesa';
      case 'paga': return ev.tudo ? `All-in ${fmt(ev.total)}` : `Pagou ${v}`;
      case 'aposta': return ev.tudo ? `All-in ${v}` : `Apostou ${v}`;
      case 'aumenta': return ev.tudo ? `All-in ${v}` : curto ? `Aumentou p/ ${v}` : `Aumentou para ${v}`;
      case 'desiste': return 'Desistiu';
      case 'mostrou': return 'Mostrou';
      default: return '';
    }
  }
  function falaDe(ev) {
    if (ev.tudo) return sortear(FALAS.tudo);
    if (ev.tipo === 'aposta') return FALAS.aposta(fmt(ev.valor));
    if (ev.tipo === 'aumenta') return FALAS.aumenta(fmt(ev.valor));
    return sortear(FALAS[ev.tipo] || ['']);
  }

  async function executar(i, d) {
    const antes = M().apostas[i];
    const ev = PK.agir(P, i, d.acao, d.para);
    if (!ev) return false;
    salvar();
    anunciar({ tipo: 'lance', j: i });
    await animarLance(i, ev, antes);
    return ev;
  }
  // O lance na tela: as fichas, o balão e o registro. `antes`: o que `i` tinha apostado na rodada.
  async function animarLance(i, ev, antes) {
    const m = M();
    delete baloes[i];
    const pos = rectPonto(pontoAposta(i));
    if (ev.tipo === 'desiste') {
      registrar(`${escapar(quem(i))} desistiu.`);
      if (i !== EU) {
        balao(i, sortear(FALAS.desiste), '', 1300 * vel());
        const r = rectLugar(i);
        Som.desliza();
        voar({ de: { left: r.left + r.width / 2 - 14, top: r.top + 4, width: 28, height: 40 }, para: rectPonto({ x: 50, y: 47 }, 30, 42), carta: null, dur: 320 * vel(), rot1: 40 }).then(v => v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.then(() => v.remove()));
      } else Som.tique();
    } else {
      const colocou = m.apostas[i] - antes;
      if (colocou > 0) { Som.ficha(); if (colocou > m.gb * 4) Som.ficha(0.07); voarFichas(rectLugar(i), pos, colocou); }
      else Som.tique();
      if (i !== EU) balao(i, escapar(falaDe(ev)), ev.tudo || ev.tipo === 'aumenta' ? 'forte' : '', 1500 * vel());
      registrar(`${escapar(quem(i))}: ${textoLance(ev).toLowerCase().replace(/^all-in/, 'all-in de')}.`);
    }
    render();
    if (ev.tudo && ev.tipo !== 'paga') await gritar('ALL-IN!', `${quem(i)} foi com tudo`);
    else await pausa(420 * vel());
  }

  // ---------- A minha vez ----------
  async function vezHumano() {
    Som.vez();
    const o = PK.opcoes(P, EU);
    valorAposta = valorPadrao(o);
    while (true) {
      const pr = new Promise(r => { vezResolver = r; });
      render();
      const acao = await aguardar(pr);
      vezResolver = null;
      if (!acao) return;
      ocupado = true;
      try { if (await executar(EU, acao)) return; } finally { ocupado = false; }
    }
  }
  const minhaVez = () => P && P.mao && M().fase === 'apostas' && M().vez === EU && vezResolver && !ocupado;
  const unidade = () => { const bb = M().gb; return bb >= 400 ? 100 : bb >= 100 ? 25 : bb >= 40 ? 10 : 5; };
  function arredondar(x, o) { const u = unidade(); return Math.max(o.min, Math.min(o.max, Math.round(x / u) * u)); }
  function valorPadrao(o) {
    if (!o.podeAumentar) return o.max;
    const m = M();
    if (dicas()) { const c = meuConselho(); if (c && c.acao === 'aumenta') return arredondar(c.para, o); }
    if (m.rua === 'preflop') return arredondar(m.maior === m.gb ? m.gb * 2.5 : m.maior * 3, o);
    return arredondar(o.deve + (PK.soma(m.investido) + o.deve) * 0.5 + m.apostas[EU], o);
  }
  function atalhos(o) {
    const m = M(), pote = PK.soma(m.investido), base = o.deve + m.apostas[EU];
    const lista = m.rua === 'preflop' && m.maior === m.gb
      ? [['2,5 BB', m.gb * 2.5], ['3 BB', m.gb * 3], ['4 BB', m.gb * 4]]
      : [['½ pote', base + (pote + o.deve) * 0.5], ['¾ pote', base + (pote + o.deve) * 0.75], ['Pote', base + pote + o.deve]];
    return [['Mín', o.min], ...lista.map(([t, x]) => [t, arredondar(x, o)]), ['All-in', o.max]];
  }

  // ---------- A vez de um bot ----------
  async function vezBot(i, cerebro = bots[i]) {
    balao(i, 'pensando');
    render();
    const v = PK.visao(P, i);
    const d = cerebro.decidir(v);
    const dificil = d.acao === 'aumenta' || (v.opcoes.deve > M().gb * 4);
    await pausa((650 + Math.random() * 700 + (dificil ? 450 : 0)) * vel());
    delete baloes[i];
    ocupado = true;
    try { if (!(await executar(i, d))) await executar(i, { acao: PK.opcoes(P, i).deve > 0 ? 'desiste' : 'mesa' }); } finally { ocupado = false; }
  }

  // ---------- A vez de quem está na sala (na mesa de quem criou) ----------
  async function vezRemota(k) {
    balao(k, 'pensando');
    render();
    const w = await aguardar(esperarDe([k], ['lance']));
    if (!w) return;
    if (w.bot) { delete baloes[k]; await vezBot(k, reserva[k]); return; }
    ocupado = true;
    try { if (!(await executar(k, { acao: String(w.x.acao), para: +w.x.para || 0 }))) mandarEstado(k); } finally { ocupado = false; }
  }

  // ---------- Entre as rodadas: recolhe, abre a próxima carta ----------
  async function recolherApostas() {
    const m = M();
    if (recolhido) return;
    const alvo = rectDe($('#pote'));
    const voos = [];
    m.apostas.forEach((x, k) => { if (x > 0) voos.push(voarFichas(rectPonto(pontoAposta(k)), alvo, x, { dur: 380, atraso: k * 40 })); });
    recolhido = true;
    render();
    if (voos.length) { Som.ficha(); Som.ficha(0.1); await aguardar(Promise.all(voos)); }
    render();
  }

  async function entreRuas() {
    const m = M();
    await recolherApostas();
    // ninguém mais aposta: as mãos de quem está all-in aparecem antes das cartas que faltam
    if (m.aberta) await revelar();
    const antes = m.mesa.length;
    PK.seguir(P);
    recolhido = false;
    salvar();
    anunciar({ tipo: 'seguir' });
    await ruaNaTela(antes);
  }
  // As cartas novas da mesa (flop, turn ou river) na tela.
  async function ruaNaTela(antes) {
    const m = M();
    if (m.fase === 'fim') return;
    await abrirCartas(antes);
    const rua = PK.NOME_RUA[m.rua];
    registrar(`<b>${rua}</b>: ${nomes(m.mesa)}`, 'rua');
    if (m.aberta) await pausa(900 * vel());
  }

  async function abrirCartas(antes) {
    const m = M();
    render();
    const deck = rectPonto({ x: 50, y: 47 }, 40, 56);
    for (let k = antes; k < m.mesa.length; k++) {
      const slot = document.querySelectorAll('#comunitarias .lugar-carta')[k];
      const para = slot ? rectDe(slot) : deck;
      Som.desliza();
      const v = await aguardar(voar({ de: deck, para, carta: m.mesa[k], virar: true, dur: 380 * vel(), atraso: 0 }));
      Som.vira();
      mesaVisivel = k + 1;
      render();
      v.remove();
      if (m.mesa.length - antes === 3) await pausa(110 * vel());
    }
    await pausa(300 * vel());
  }

  // vira as cartas que passaram a estar à mostra
  async function revelar() {
    const v = visaoEu();
    const novas = v.abertas.map((c, k) => (c && !jaVirados.has(k) ? k : -1)).filter(k => k > 0);
    if (!novas.length) return;
    novas.forEach(k => jaVirados.add(k));
    Som.vira();
    render();
    document.querySelectorAll(novas.map(k => `.lugar[data-i="${k}"] .cartas-lugar .carta`).join(',')).forEach((c, q) => c.animate([{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(0)' }], { duration: 300, delay: q * 60, easing: 'ease-out', fill: 'backwards' }));
    await pausa(700 * vel());
  }

  // ---------- Fim da mão ----------
  // `dec`: no convidado, o que a mesa decidiu (se quem ganhou sem showdown mostrou as cartas, e se era blefe).
  async function fimDeMao(dec = null) {
    const m = M(), r = m.resultado;
    if (!dec) {
      // quem ganhou sem showdown mostra as cartas? (às vezes, para zombar do blefe)
      dec = {};
      const w = r.potes[0].ganhadores[0];
      if (r.tipo !== 'show' && bots[w] && !m.mostradas[w] && bots[w].mostra(PK.visao(P, w))) {
        PK.mostrar(P, w);
        dec.f = w;
        dec.blefe = bots[w].foiBlefe();
        dec.fala = sortear(dec.blefe ? FALAS.blefe : FALAS.tinha);
        salvar();
      }
      anunciar({ tipo: 'fimMao', f: dec.f, blefe: dec.blefe, fala: dec.fala });
    }
    await recolherApostas();
    mesaVisivel = m.mesa.length;
    const pote = PK.soma(m.investido);
    if (!m.contado && contar()) contarNumeros();
    // os bots aprendem com o que ficou à vista
    if (r.tipo === 'show') {
      await revelar();
      await pausa(500 * vel());
      for (let q = 0; q < r.potes.length; q++) await mostrarPote(q);
    } else {
      const w = r.potes[0].ganhadores[0];
      poteNaTela = pote;
      vencedores = new Set([w]);
      const blefe = !!dec.blefe;
      if (dec.f === w && dec.fala) {
        await revelar();
        balao(w, escapar(dec.fala), blefe ? 'forte' : '', 2600 * vel());
      }
      render();
      const sub = aprendiz()
        ? (w === EU ? 'Todo mundo desistiu: o pote é seu sem mostrar as cartas.' : `Todo mundo desistiu da aposta de ${escapar(quem(w))}. Sem showdown, quem ganha não precisa mostrar as cartas${m.mostradas[w] ? ' (mas desta vez mostrou!)' : ''}.`)
        : 'Todos desistiram.';
      let extra = '';
      if (m.mostradas[w]) {
        const mm = PK.melhorMao([...m.cartas[w], ...m.mesa]);
        extra = `<p class="mostrou">${escapar(quem(w))} mostrou ${nomes(m.cartas[w])}${m.mesa.length >= 3 ? `: ${escapar(mm.descricao.toLowerCase())}` : ''}. ${blefe ? '<b>Era blefe!</b> Apostou com mão fraca e todo mundo largou.' : 'Tinha mão mesmo.'}</p>`;
      }
      registrar(`${escapar(quem(w))} leva ${fmt(pote)} sem showdown.${m.mostradas[w] ? ` Mostrou ${nomes(m.cartas[w])}${blefe ? ' (blefe)' : ''}.` : ''}`, 'fim');
      await faixa(`<h3 class="${w === EU ? 'nos' : 'eles'}">${w === EU ? 'O pote é seu!' : `${escapar(quem(w))} leva o pote`}</h3><p>+${fmt(pote)} fichas. ${sub}</p>${extra}`, async () => {
        await voarFichas(rectDe($('#pote')), rectLugar(w), pote, { dur: 560 });
        poteNaTela = 0;
        if (w === EU) Som.premio();
        render();
      });
    }
    bots.forEach((b, j) => b && b.aprender(PK.visao(P, j)));
    reserva.forEach((b, j) => b && b.aprender(PK.visao(P, j)));
    conselheiro.aprender(visaoEu());
    salvar();
    // no convidado a faixa fica até a mesa dar a próxima mão
    if (modoSala === 'conv') return;
    await esperarSeguir();
    $('#faixa').hidden = true;
    destaque = null; vencedores = new Set(); poteNaTela = null;
  }

  // Um pote do showdown: quem levou, com que mão e por quê.
  async function mostrarPote(q) {
    const m = M(), r = m.resultado, p = r.potes[q];
    const g = p.ganhadores, mao = r.maos[g[0]];
    destaque = { cinco: new Set(mao.cinco), principais: new Set(mao.principais), dono: g[0] };
    vencedores = new Set(g);
    if (poteNaTela === null) poteNaTela = PK.soma(m.investido);
    render();
    const nomePote = r.potes.length > 1 ? (q === 0 ? 'Pote principal' : `Pote paralelo${r.potes.length > 2 ? ' ' + q : ''}`) : 'Pote';
    const quemLeva = g.length > 1 ? `${g.map(k => escapar(quem(k))).join(' e ')} dividem` : g[0] === EU ? 'Você leva' : `${escapar(quem(g[0]))} leva`;
    // por que ganhou: contra a melhor mão que perdeu (a minha, se eu estava nesse pote)
    let porque = '';
    const perdedores = p.elegiveis.filter(k => !g.includes(k));
    if (perdedores.length) {
      const contra = perdedores.includes(EU) ? EU : perdedores.reduce((a, b) => (r.maos[b].score > r.maos[a].score ? b : a));
      const txt = PK.porQueGanhou(mao.score, r.maos[contra].score);
      porque = `<p class="porque">${contra === EU ? `Sua mão: <b>${escapar(r.maos[EU].descricao)}</b>. ` : ''}${escapar(txt)}</p>`;
    } else if (g.length > 1) porque = '<p class="porque">As mãos empataram: cada um leva a sua parte.</p>';
    else if (p.elegiveis.length === 1) porque = `<p class="porque">Ninguém mais cobriu essa parte das apostas: as fichas voltam para ${g[0] === EU ? 'você' : escapar(quem(g[0]))}.</p>`;
    const ganho = Math.floor(p.valor / g.length);
    registrar(`${nomePote}: ${g.map(k => escapar(quem(k))).join(' e ')} ${g.length > 1 ? 'dividem' : 'leva'} ${fmt(p.valor)} com ${escapar(mao.descricao.toLowerCase())}.`, 'fim');
    const nos = g.includes(EU);
    if (nos) Som.premio(); else if (minhaVivo() && p.elegiveis.includes(EU)) Som.erro();
    await faixa(`<span class="rot-pote">${nomePote} · ${fmt(p.valor)}</span><h3 class="${nos ? 'nos' : 'eles'}">${quemLeva}</h3><p class="com">com <b>${escapar(mao.descricao)}</b></p>${porque}`, async () => {
      await Promise.all(g.map((k, z) => voarFichas(rectDe($('#pote')), rectLugar(k), ganho, { dur: 600, atraso: z * 80 })));
      poteNaTela = Math.max(0, poteNaTela - p.valor);
      render();
    }, q < r.potes.length - 1);
  }

  // A faixa no meio da mesa. Com o modo aprendiz, espera o "Próxima mão"; sem ele, segue sozinha.
  let faixaAcao = null;
  async function faixa(html, depois = null, intermediaria = false) {
    const fx = $('#faixa');
    fx.innerHTML = html;
    fx.hidden = false;
    fx.classList.remove('entra'); void fx.offsetWidth; fx.classList.add('entra');
    if (depois) { await pausa(500 * vel()); await depois(); }
    if (intermediaria) await pausa(1800 * vel());
  }
  function esperarSeguir() {
    const fx = $('#faixa');
    if (fx.hidden) return pausa(400);
    const fimPartida = P.campeao !== null || (!modoSala && P.jogadores[EU].fora) || (P.estrutura === 'livre' && P.jogadores[EU].fichas === 0);
    const b = criarEl('button', 'botao botao-ouro seguir', fimPartida ? 'Continuar' : 'Próxima mão <kbd>Enter</kbd>');
    fx.append(b);
    b.focus({ preventScroll: true });
    // na sala a próxima mão vem sozinha (todos esperam por quem criou), com um pouco mais de tempo para ler
    const auto = (!aprendiz() || modoSala) && !fimPartida;
    return aguardar(new Promise(resolve => {
      let feito = false;
      const ok = () => { if (feito) return; feito = true; seguirResolver = null; resolve(); };
      seguirResolver = ok;
      b.onclick = ok;
      if (auto) setTimeout(ok, (modoSala ? 4200 : 3200) * vel());
    }));
  }

  function contarNumeros() {
    const m = M(), r = m.resultado;
    m.contado = true;
    if (m.estado[EU] === 'fora') return;
    const ganhei = r.ganhos[EU], pus = m.investido[EU];
    const pote = PK.soma(m.investido);
    NUM.maos++;
    if (ganhei > 0) { NUM.ganhas++; NUM.maiorPote = Math.max(NUM.maiorPote, ganhei); }
    if (m.estado[EU] === 'desistiu') NUM.desistiu++;
    if (r.tipo === 'sem-show' && ganhei > 0) NUM.semShow++;
    if (r.tipo === 'show' && r.maos[EU]) {
      NUM.show++;
      if (ganhei > 0) NUM.showGanhos++;
      const mm = r.maos[EU];
      if (!NUM.melhorMao || mm.score > NUM.melhorMao.score) NUM.melhorMao = { score: mm.score, descricao: mm.descricao, cinco: mm.cinco };
    }
    if (P.estrutura === 'livre') { NUM.livre.maos++; NUM.livre.saldo += ganhei - pus; }
    salvarNum();
    salvar();
    void pote;
  }

  // ---------- Fim da partida ----------
  function terminarSemMim() {
    for (let guarda = 0; P.campeao === null && guarda < 5000; guarda++) {
      PK.novaMao(P);
      bots.forEach(b => b && b.novaMao());
      for (let passos = 0; P.mao.fase !== 'fim' && passos < 400; passos++) {
        const m = P.mao;
        if (m.fase === 'entre') { PK.seguir(P); continue; }
        const i = m.vez, d = bots[i].decidir(PK.visao(P, i));
        if (!PK.agir(P, i, d.acao, d.para)) PK.agir(P, i, PK.opcoes(P, i).deve > 0 ? 'desiste' : 'mesa');
      }
      bots.forEach((b, j) => b && b.aprender(PK.visao(P, j)));
    }
  }

  async function fimDePartida() {
    if (modoSala) {
      anunciar({ tipo: 'fimPartida' });
      localStorage.removeItem(CHAVE_SALA);
      const j = abrirJanela(`${htmlFimPartida()}
        <div class="rodape"><button class="botao botao-fantasma" data-a="sala">Voltar para a sala</button><button class="botao botao-ouro" data-a="denovo">Jogar de novo</button></div>`, { fechar: false });
      await aguardar(new Promise(resolve => {
        j.querySelector('[data-a="denovo"]').onclick = () => { fecharJanela(); resolve(); Salao.comecar(); };
        j.querySelector('[data-a="sala"]').onclick = () => { fecharJanela(); resolve(); abandonar(); modoSala = null; Salao.voltarSala(); };
      }));
      return;
    }
    const torneio = P.estrutura === 'torneio';
    const eu = P.jogadores[EU];
    // você caiu: os bots terminam o torneio entre eles na hora, para a classificação sair inteira
    const caiuNa = P.numero;
    if (torneio && P.campeao === null && eu.fora) terminarSemMim();
    const lugar = torneio ? (P.campeao === EU ? 1 : eu.lugar || P.n) : null;
    if (!P.contado) {
      P.contado = true;
      if (torneio) {
        NUM.torneios++;
        NUM.lugares += lugar;
        if (lugar === 1) NUM.vitorias++;
        NUM.melhorLugar = NUM.melhorLugar ? Math.min(NUM.melhorLugar, lugar) : lugar;
        const niveis = P.jogadores.filter(j => !j.humano).map(j => j.nivel);
        const forte = niveis.includes('dificil') ? 'dificil' : niveis.includes('medio') ? 'medio' : 'facil';
        NUM.contra[forte].p++;
        if (lugar === 1) NUM.contra[forte].v++;
      }
      salvarNum();
    }
    localStorage.removeItem(CHAVE);
    const venci = lugar === 1;
    if (venci) { Som.vitoria(); confete(); } else if (torneio) Som.perdeu();
    let titulo, sub, tabela;
    const ordem = P.jogadores.map((j, k) => k).sort((a, b) => (P.jogadores[a].lugar || (P.jogadores[a].fora ? 99 : 0)) - (P.jogadores[b].lugar || (P.jogadores[b].fora ? 99 : 0)) || P.jogadores[b].fichas - P.jogadores[a].fichas);
    if (torneio) {
      titulo = venci ? 'Você <span class="ouro">ganhou o torneio</span>!' : `Você terminou em ${lugar}º`;
      const camp = P.campeao !== null ? P.jogadores[P.campeao] : null;
      sub = venci ? `Ficou com todas as ${fmt(P.fichasIniciais * P.n)} fichas em ${P.numero} mãos.`
        : `Ficou sem fichas na mão ${caiuNa}.${camp && P.numero > caiuNa ? ` Sem você, a mesa jogou mais ${P.numero - caiuNa} ${P.numero - caiuNa === 1 ? 'mão' : 'mãos'} e ${escapar(camp.nome)} ganhou o torneio.` : ''}`;
      tabela = tabelaTorneio(ordem);
    } else {
      const lucro = eu.fichas - eu.compras * P.fichasIniciais;
      titulo = lucro >= 0 ? `Você saiu com <span class="ouro">+${fmt(lucro)}</span>` : `Você saiu com ${fmt(lucro)}`;
      sub = `${P.numero} mãos na mesa livre, ${eu.compras} ${eu.compras === 1 ? 'compra' : 'compras'} de ${fmt(P.fichasIniciais)} fichas.`;
      tabela = ordem.map(k => { const j = P.jogadores[k], l = j.fichas - j.compras * P.fichasIniciais; return `<div class="linha-num${k === EU ? ' eu-linha' : ''}"><span>${escapar(j.nome)}</span><b>${l >= 0 ? '+' : ''}${fmt(l)}</b></div>`; }).join('');
    }
    const j = abrirJanela(`<h2 class="titulo-fim">${titulo}</h2><p class="sub">${sub}</p><h3>${torneio ? 'Classificação' : 'Resultado de cada um'}</h3><div class="linhas">${tabela}</div>
      <div class="rodape"><button class="botao botao-fantasma" data-a="mudar">Mudar a mesa</button><button class="botao botao-ouro" data-a="denovo">Jogar de novo</button></div>`, { fechar: false });
    await aguardar(new Promise(resolve => {
      j.querySelector('[data-a="denovo"]').onclick = () => { fecharJanela(); resolve(); novaPartida(); };
      j.querySelector('[data-a="mudar"]').onclick = () => { fecharJanela(); resolve(); abandonar(); mostrar('inicio'); };
    }));
  }

  const tabelaTorneio = ordem => ordem.map(k => { const j = P.jogadores[k]; return `<div class="linha-num${k === EU ? ' eu-linha' : ''}"><span>${j.lugar ? j.lugar + 'º' : '—'} · ${escapar(j.nome)}${j.humano ? '' : ` <small>${B.PERFIS[j.nivel].nome.toLowerCase()}</small>`}</span><b>${j.fora ? 'saiu' : fmt(j.fichas) + ' fichas'}</b></div>`; }).join('');
  // O resultado de uma partida na sala, do jeito que cada um vê (quem criou e quem entrou).
  function htmlFimPartida() {
    const torneio = P.estrutura === 'torneio', eu = P.jogadores[EU];
    const ordem = P.jogadores.map((j, k) => k).sort((a, b) => (P.jogadores[a].lugar || (P.jogadores[a].fora ? 99 : 0)) - (P.jogadores[b].lugar || (P.jogadores[b].fora ? 99 : 0)) || P.jogadores[b].fichas - P.jogadores[a].fichas);
    let titulo, sub, tabela;
    if (torneio) {
      const lugar = P.campeao === EU ? 1 : eu.lugar || P.n, camp = P.campeao !== null ? P.jogadores[P.campeao] : null;
      if (lugar === 1) { Som.vitoria(); confete(); } else Som.perdeu();
      titulo = lugar === 1 ? 'Você <span class="ouro">ganhou o torneio</span>!' : `Você terminou em ${lugar}º`;
      sub = lugar === 1 ? `Ficou com todas as ${fmt(P.fichasIniciais * P.n)} fichas em ${P.numero} mãos.` : `${camp ? `${escapar(camp.nome)} ganhou o torneio` : 'O torneio acabou'} em ${P.numero} mãos.`;
      tabela = tabelaTorneio(ordem);
    } else {
      const lucro = eu.fichas - eu.compras * P.fichasIniciais;
      titulo = lucro >= 0 ? `Você saiu com <span class="ouro">+${fmt(lucro)}</span>` : `Você saiu com ${fmt(lucro)}`;
      sub = `${P.numero} mãos na mesa livre, ${eu.compras} ${eu.compras === 1 ? 'compra' : 'compras'} de ${fmt(P.fichasIniciais)} fichas.`;
      tabela = ordem.map(k => { const j = P.jogadores[k], l = j.fichas - j.compras * P.fichasIniciais; return `<div class="linha-num${k === EU ? ' eu-linha' : ''}"><span>${escapar(j.nome)}</span><b>${l >= 0 ? '+' : ''}${fmt(l)}</b></div>`; }).join('');
    }
    return `<h2 class="titulo-fim">${titulo}</h2><p class="sub">${sub}</p><h3>${torneio ? 'Classificação' : 'Resultado de cada um'}</h3><div class="linhas">${tabela}</div>`;
  }

  function pedirRecompra() {
    const j = abrirJanela(`<h2>Você ficou sem fichas</h2><p class="sub">Na mesa livre dá para comprar de novo: mais ${fmt(P.fichasIniciais)} fichas. O seu saldo conta cada compra.</p>
      <div class="rodape"><button class="botao botao-fantasma" data-a="sair">Sair da mesa</button><button class="botao botao-ouro" data-a="comprar">Comprar ${fmt(P.fichasIniciais)}</button></div>`, { fechar: false, estreita: true });
    return aguardar(new Promise(resolve => {
      perguntaResolver = resolve;
      j.querySelector('[data-a="comprar"]').onclick = () => { fecharJanela(); perguntaResolver = null; resolve(true); };
      j.querySelector('[data-a="sair"]').onclick = () => { fecharJanela(); perguntaResolver = null; resolve(false); };
    }));
  }

  function confete() {
    const box = criarEl('div', 'confete');
    const cores = ['#f2c14e', '#ff6b7d', '#6fe0a6', '#7dd3fc', '#c084fc', '#fff'];
    for (let k = 0; k < 90; k++) {
      const i = criarEl('i');
      i.style.left = Math.random() * 100 + 'vw';
      i.style.background = cores[k % cores.length];
      i.style.animationDuration = 2.4 + Math.random() * 2.2 + 's';
      i.style.animationDelay = Math.random() * 0.8 + 's';
      i.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.append(i);
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 5500);
  }

  // ---------- O registro da mão (no painel) ----------
  function registrar(html, tipo = '') {
    if (!P) return;
    P.registro = P.registro || [];
    P.registro.push({ html, tipo });
    if (P.registro.length > 60) P.registro.shift();
    renderRegistro();
  }

  // ---------- Desenho da mesa ----------
  function render() {
    if (!P || !P.mao) return;
    renderTopo();
    renderInfo();
    ajustarMovel();
    renderLugares();
    renderApostas();
    renderCentro();
    renderDealer();
    renderEu();
    renderMao();
    renderAcoes();
    renderAviso();
    renderAula();
  }

  function renderTopo() {
    const m = M();
    document.title = `Pôquer · ${fmt(P.jogadores[EU].fichas)} fichas`;
    $('#topo-info').innerHTML = `<span>Mão <b>${m.numero}</b> · ${P.estrutura === 'livre' ? 'mesa livre' : 'torneio'} · ${P.jogadores.filter(j => !j.fora).length} na mesa${modoSala && Salao.S ? ` · sala <b>${escapar(Salao.S.codigo)}</b>` : ''}</span>`;
  }

  function renderInfo() {
    const m = M(), box = $('#info-mesa');
    const falta = PK.faltamParaSubir(P);
    const prox = PK.proximoBlind(P);
    const html = `<div class="rot">Blinds</div><div class="blinds">${fmt(m.pb)}<span>/</span>${fmt(m.gb)}</div>${P.estrutura === 'torneio' ? (falta !== null ? `<div class="sobe">sobem para ${fmt(prox[0])}/${fmt(prox[1])} ${falta <= 0 ? 'na próxima mão' : `em ${falta + 1} ${falta + 1 === 1 ? 'mão' : 'mãos'}`}</div>` : '<div class="sobe">no máximo</div>') : '<div class="sobe">fixos (mesa livre)</div>'}`;
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }

  function ultimoLance(i) {
    const m = M();
    for (let k = m.eventos.length - 1; k >= 0; k--) {
      const e = m.eventos[k];
      if (e.j !== i || e.tipo === 'mostrou') continue;
      if (e.tipo === 'desiste' || e.tudo) return e;
      return e.rua === m.rua && !recolhido ? e : null;
    }
    return null;
  }

  function renderLugares() {
    const box = $('#lugares'), m = M(), v = visaoEu();
    const fim = m.fase === 'fim';
    for (let i = 1; i < P.n; i++) {
      let el = box.querySelector(`.lugar[data-i="${i}"]`);
      if (!el) { el = criarEl('div', 'lugar'); el.dataset.i = i; box.append(el); }
      const pt = pontoLugar(i);
      el.style.left = pt.x + '%'; el.style.top = pt.y + '%';
      el.classList.toggle('lado-esq', pt.x < 35); el.classList.toggle('lado-dir', pt.x > 65); el.classList.toggle('em-cima', pt.y < 30);
      el.classList.toggle('no-alto', pt.y < 22);
      const j = P.jogadores[i], est = m.estado[i];
      el.classList.toggle('fora', est === 'fora');
      el.classList.toggle('desistiu', est === 'desistiu');
      el.classList.toggle('da-vez', m.fase === 'apostas' && m.vez === i);
      el.classList.toggle('venceu', vencedores.has(i));
      el.classList.toggle('sem-sinal', foraDaSala.has(i));
      const qtd = est === 'fora' || est === 'desistiu' ? 0 : distribuindo ? distribuindo[i] : 2;
      const abertas = v.abertas[i] && jaVirados.has(i) ? v.abertas[i] : null;
      const lance = ultimoLance(i);
      const status = est === 'fora' ? (j.fora ? `${j.lugar}º lugar` : 'Sem fichas') : est === 'allin' ? 'All-in' : lance ? textoLance(lance, true) : '';
      const leitura = aprendiz() && !j.humano ? B.estilo(j.temperamento) : '';
      const mm = abertas && mesaVisivel >= 3 && (fim || m.aberta) ? PK.melhorMao([...abertas, ...m.mesa.slice(0, mesaVisivel)]) : null;
      const chA = abertas && m.aberta && !fim && (P.dicas || P.aprendiz) ? chancesAbertas()[i] : null;
      const k = JSON.stringify([j.nome, j.fichas, qtd, abertas, status, est, mm && mm.descricao, destaque && [...destaque.cinco], leitura, j.fora, chA, foraDaSala.has(i)]);
      if (el.dataset.k !== k) {
        el.dataset.k = k;
        const cartas = criarEl('div', 'cartas-lugar' + (abertas ? ' abertas' : ''));
        if (abertas) abertas.forEach(c => { const e = Desenho.carta(c); marcarDestaque(e, c); cartas.append(e); });
        else for (let q = 0; q < qtd; q++) cartas.append(Desenho.verso({ pequena: true }));
        el.innerHTML = '';
        el.append(cartas);
        el.insertAdjacentHTML('beforeend', `<div class="quem"><span class="avatar p" style="--cor:${j.cor}">${escapar(j.nome.trim()[0]?.toUpperCase() || '?')}</span><span class="quem-nome"><b>${escapar(j.nome)}</b><span class="fichas-lugar">${j.fora ? '—' : fmt(j.fichas)}</span></span></div>
          <div class="tag-lugar">${foraDaSala.has(i) ? '<small class="caiu">Caiu</small>' : j.humano ? '<small class="amigo">Amigo</small>' : `<small class="nivel-${j.nivel}">${B.PERFIS[j.nivel].nome}</small>`}${leitura ? `<small class="estilo">${leitura}</small>` : ''}</div>
          ${status ? `<div class="status${est === 'allin' ? ' allin' : ''}">${escapar(status)}</div>` : ''}${mm ? `<div class="mao-lugar">${escapar(mm.descricao)}</div>` : ''}${chA !== null ? `<div class="chance-lugar">${pct(chA)}</div>` : ''}`);
      }
    }
    box.querySelectorAll('.lugar').forEach(e => { if (+e.dataset.i >= P.n) e.remove(); });
    renderBaloes();
  }

  function marcarDestaque(e, c) {
    if (!destaque) return;
    if (destaque.principais.has(c)) e.classList.add('brilha');
    else if (destaque.cinco.has(c)) e.classList.add('meio-brilha');
    else e.classList.add('apagada');
  }

  function renderBaloes() {
    if (!P) return;
    for (let i = 0; i < P.n; i++) {
      const alvo = i === EU ? $('#eu') : document.querySelector(`.lugar[data-i="${i}"]`);
      if (!alvo) continue;
      let b = alvo.querySelector(':scope > .balao');
      const st = baloes[i];
      const vivo = st && Date.now() < st.ate;
      if (!vivo) { if (b) b.remove(); continue; }
      const html = st.html === 'pensando' ? '<span class="pensando"><i></i><i></i><i></i></span>' : st.html;
      if (!b) { b = criarEl('div', 'balao'); alvo.append(b); }
      b.className = 'balao' + (st.tipo ? ' ' + st.tipo : '');
      if (b.dataset.html !== html) { b.innerHTML = html; b.dataset.html = html; }
    }
  }

  function renderApostas() {
    const box = $('#apostas'), m = M();
    const vals = m.apostas.map(x => (recolhido || m.fase === 'fim' ? 0 : x));
    const k = JSON.stringify([vals, P.n, movel, movel && alturaFeltro()]);
    if (box.dataset.k === k) return;
    box.dataset.k = k;
    // Cada aposta fica e só troca as fichas quando o valor dela muda: refazer todas a cada lance fazia as outras piscarem.
    const ja = new Map([...box.children].map(el => [+el.dataset.i, el]));
    vals.forEach((x, i) => {
      let el = ja.get(i);
      ja.delete(i);
      if (!x) { el?.remove(); return; }
      if (!el) { el = criarEl('div', 'aposta'); el.dataset.i = i; box.append(el); }
      if (el.dataset.v !== String(x)) { el.dataset.v = x; el.replaceChildren(pilhaFichas(x), criarEl('span', 'valor', fmt(x))); }
      const pt = pontoAposta(i);
      el.style.left = pt.x + '%'; el.style.top = pt.y + '%';
    });
    for (const el of ja.values()) el.remove();
  }

  function renderCentro() {
    const m = M();
    const naMesa = recolhido || m.fase === 'fim' ? 0 : PK.soma(m.apostas);
    const pote = poteNaTela !== null ? poteNaTela : PK.soma(m.investido) - naMesa;
    const pb = $('#pote');
    const hp = pote > 0 ? `<div class="pilha-pote"></div><span class="pote-rot">Pote <b>${fmt(pote)}</b></span>${naMesa ? `<span class="pote-total">com as apostas: ${fmt(pote + naMesa)}</span>` : ''}` : '<span class="pote-rot vazio">Pote</span>';
    if (pb.dataset.html !== hp + pote) {
      pb.dataset.html = hp + pote;
      pb.innerHTML = hp;
      const lugar = pb.querySelector('.pilha-pote');
      if (lugar) lugar.append(pilhaFichas(pote));
    }
    const cm = $('#comunitarias');
    const k = JSON.stringify([m.mesa.slice(0, mesaVisivel), destaque && [...destaque.cinco], m.numero]);
    if (cm.dataset.k !== k) {
      cm.dataset.k = k;
      cm.innerHTML = '';
      for (let q = 0; q < 5; q++) {
        const slot = criarEl('div', 'lugar-carta');
        if (q < mesaVisivel) { const e = Desenho.carta(m.mesa[q]); marcarDestaque(e, m.mesa[q]); slot.append(e); }
        cm.append(slot);
      }
    }
    const rn = $('#rua-nome');
    const nomeRua = mesaVisivel === 0 ? 'Pré-flop' : mesaVisivel === 3 ? 'Flop' : mesaVisivel === 4 ? 'Turn' : 'River';
    const txt = m.fase === 'fim' && m.resultado.tipo === 'show' ? 'Showdown' : nomeRua;
    if (rn.textContent !== txt) rn.textContent = txt;
  }

  function renderDealer() {
    const m = M(), el = $('#botao-dealer');
    const pt = pontoDealer(m.dealer);
    el.hidden = !pt;
    if (pt) { el.style.left = pt.x + '%'; el.style.top = pt.y + '%'; }
  }

  function posicaoNome(i) {
    const m = M();
    if (i === m.dealer && i === m.sb) return 'Botão e small blind';
    if (i === m.dealer) return 'Botão';
    if (i === m.sb) return 'Small blind';
    if (i === m.bb) return 'Big blind';
    return '';
  }

  function renderEu() {
    const box = $('#eu'), m = M(), eu = P.jogadores[EU];
    box.classList.toggle('da-vez', m.fase === 'apostas' && m.vez === EU);
    box.classList.toggle('venceu', vencedores.has(EU));
    box.classList.toggle('desistiu', m.estado[EU] === 'desistiu');
    const pos = posicaoNome(EU);
    const lance = ultimoLance(EU);
    let chance = '';
    if (m.aberta && minhaVivo() && m.fase !== 'fim' && (P.dicas || P.aprendiz)) chance = `<span class="chance">chance<b>${pct(chancesAbertas()[EU])}</b></span>`;
    else if (dicas() && minhaVivo() && !distribuindo && m.fase !== 'fim') chance = `<span class="chance">chance<b>${pct(minhaChance())}</b></span>`;
    const html = `<span class="avatar" style="--cor:${eu.cor}">${escapar(eu.nome.trim()[0]?.toUpperCase() || 'V')}</span><span class="quem-nome"><b>${escapar(eu.nome)}</b><span class="fichas-eu">${fmt(eu.fichas)} <small>fichas</small></span>${pos ? `<small class="pos">${pos}</small>` : ''}${m.estado[EU] === 'allin' ? '<small class="pos allin">All-in</small>' : lance && lance.tipo !== 'blind' ? `<small class="pos">${escapar(textoLance(lance, true))}</small>` : ''}</span>${chance}`;
    const atual = box.querySelector(':scope > .balao');
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; if (atual) box.append(atual); }
    renderBaloes();
  }

  function renderMao() {
    const box = $('#mao'), m = M();
    const cartas = m.cartas[EU] ? (distribuindo ? m.cartas[EU].slice(0, distribuindo[EU]) : m.cartas[EU]) : [];
    const desistiu = m.estado[EU] === 'desistiu';
    const mm = !distribuindo && cartas.length === 2 && !destaque && mesaVisivel >= 3 && !desistiu ? minhaMelhor() : null;
    const k = JSON.stringify([cartas, desistiu, destaque && [...destaque.cinco], mm && mm.principais, m.numero]);
    if (box.dataset.k === k) return;
    box.dataset.k = k;
    box.innerHTML = '';
    cartas.forEach(c => {
      const e = Desenho.carta(c);
      if (destaque) marcarDestaque(e, c);
      else if (mm && mm.principais.includes(c)) e.classList.add('no-jogo');
      box.append(e);
    });
    for (let q = cartas.length; q < 2; q++) { const f = Desenho.verso(); f.style.visibility = 'hidden'; box.append(f); }
    box.classList.toggle('desistiu', desistiu);
  }

  function renderMinhaMao() {
    const box = $('#minha-mao'), m = M();
    let html = '';
    if (m.cartas[EU] && !distribuindo && m.estado[EU] !== 'fora') {
      if (mesaVisivel === 0) {
        const [a, b] = m.cartas[EU];
        html = `<span>${escapar(nomeInicial(a, b))}</span>`;
      } else {
        const mm = minhaMelhor();
        html = `<span><b>${escapar(mm.descricao)}</b></span>`;
      }
      if (m.estado[EU] === 'desistiu') html = `<span class="apagado">Você desistiu desta mão</span>`;
    }
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }

  function renderAcoes() {
    const m = M();
    const pode = !!minhaVez();
    const o = m.fase === 'apostas' && m.vez === EU ? PK.opcoes(P, EU) : null;
    const bd = $('#b-desiste'), bp = $('#b-paga'), ba = $('#b-aumenta'), lv = $('#linha-valor');
    $('#acoes').classList.toggle('espera', !pode);
    const sug = pode && dicas() ? meuConselho() : null;
    [bd, bp, ba].forEach(b => b.classList.remove('sugerida'));
    if (!o) {
      bd.disabled = bp.disabled = ba.disabled = true;
      bp.textContent = 'Mesa'; ba.textContent = 'Apostar';
      lv.classList.add('escondida');
      renderMinhaMao();
      return;
    }
    bd.disabled = !pode || o.deve === 0;
    bp.disabled = !pode;
    bp.innerHTML = o.deve === 0 ? 'Mesa' : o.paga >= P.jogadores[EU].fichas ? `All-in <b>${fmt(o.paga)}</b>` : `Pagar <b>${fmt(o.paga)}</b>`;
    bp.title = o.deve === 0 ? 'Mesa (M): passa a vez sem apostar. Só dá quando ninguém apostou nesta rodada.' : 'Pagar (M): iguala a aposta para continuar na mão.';
    ba.disabled = !pode || !o.podeAumentar;
    valorAposta = Math.max(o.min, Math.min(o.max, valorAposta || o.min));
    const tudo = valorAposta >= o.max;
    ba.innerHTML = tudo ? `All-in <b>${fmt(o.max)}</b>` : o.aposta ? `Apostar <b>${fmt(valorAposta)}</b>` : `Aumentar <b>${fmt(valorAposta)}</b>`;
    ba.title = o.aposta ? 'Apostar (A): põe fichas para os outros pagarem ou desistirem.' : 'Aumentar (A): sobe a aposta; quem já apostou paga a diferença ou desiste.';
    lv.classList.toggle('escondida', !o.podeAumentar || !pode);
    const r = $('#valor');
    r.min = o.min; r.max = o.max; r.step = unidade(); r.value = valorAposta;
    const at = $('#atalhos');
    const lista = atalhos(o);
    const k = JSON.stringify(lista);
    if (at.dataset.k !== k) {
      at.dataset.k = k;
      at.innerHTML = '';
      lista.forEach(([t, x]) => { const b = criarEl('button', 'atalho', t); b.title = fmt(x); b.onclick = () => { valorAposta = x; Som.tique(); renderAcoes(); }; at.append(b); });
    }
    at.querySelectorAll('.atalho').forEach((b, q) => b.classList.toggle('ativo', lista[q][1] === valorAposta));
    if (sug) {
      if (sug.acao === 'desiste') bd.classList.add('sugerida');
      else if (sug.acao === 'aumenta') ba.classList.add('sugerida');
      else bp.classList.add('sugerida');
    }
    renderMinhaMao();
  }

  let avisoFixo = null, avisoAte = 0;
  function avisar(html, ms = 4200) {
    avisoFixo = `<span>${html}</span>`;
    avisoAte = Date.now() + ms;
    renderAviso();
    setTimeout(() => { if (Date.now() >= avisoAte) { avisoFixo = null; if (P && P.mao) renderAviso(); } }, ms + 30);
  }
  function renderAviso() {
    const box = $('#aviso');
    if (!P || !P.mao) return;
    const m = M();
    let html = '';
    if (avisoFixo && Date.now() < avisoAte) html = avisoFixo;
    else if (distribuindo) html = `<span>${escapar(quem(m.dealer))} está dando as cartas…</span>`;
    else if (m.fase === 'apostas' && m.vez === EU) {
      const o = PK.opcoes(P, EU);
      html = o.deve === 0 ? '<span><span class="forte">Sua vez.</span> Ninguém apostou: dá para passar (mesa) ou apostar.</span>'
        : `<span><span class="forte">Sua vez.</span> Para continuar, pague <b>${fmt(o.paga)}</b>${o.podeAumentar ? ', aumente' : ''} ou desista.</span>`;
    } else if (m.fase === 'apostas') html = `<span>Vez de <b>${escapar(quem(m.vez))}</b>.</span>`;
    else if (m.fase === 'entre' && m.aberta) html = '<span>Ninguém mais pode apostar: as cartas que faltam saem direto.</span>';
    else if (m.fase === 'fim') html = '<span>Fim da mão.</span>';
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }

  // ---------- O painel de ensino ----------
  function nomeInicial(a, b) {
    const ra = PK.forca(a), rb = PK.forca(b);
    if (ra === rb) return `Par de ${PK.plur(ra)} na mão`;
    const [hi, lo] = ra > rb ? [ra, rb] : [rb, ra];
    const mesmo = PK.naipeDe(a) === PK.naipeDe(b);
    return `${PK.sing(hi)} e ${PK.sing(lo)}, ${mesmo ? 'do mesmo naipe' : 'de naipes diferentes'}`;
  }
  function qualidadeInicial(p) {
    if (p <= 0.03) return 'uma das melhores mãos de entrada que existem';
    if (p <= 0.1) return 'uma mão muito boa';
    if (p <= 0.25) return 'uma mão boa';
    if (p <= 0.45) return 'uma mão média: boa nas últimas posições, perigosa no começo da mesa';
    return 'uma mão fraca: quase sempre o certo é desistir se alguém aumentar';
  }

  function ajustarPainel() {
    const ligado = P && (P.aprendiz || P.dicas);
    $('#mesa').classList.toggle('com-aula', !!ligado && PREF.painel && !movel);
    $('#b-painel').hidden = !ligado;
  }

  function secao(titulo, corpo, cls = '') { return `<section class="aula-sec ${cls}"><h4>${titulo}</h4>${corpo}</section>`; }

  function explicarRua() {
    const m = M();
    const rua = mesaVisivel === 0 ? 'preflop' : mesaVisivel === 3 ? 'flop' : mesaVisivel === 4 ? 'turn' : 'river';
    if (m.fase === 'fim') {
      if (m.resultado.tipo === 'show') return ['Showdown', 'Quem chegou até o fim mostra as cartas. Cada um monta a melhor mão de <b>5 cartas</b> com as 2 dele e as 5 da mesa, e leva o pote a mão mais alta do ranking. Mesma mão? Desempatam as cartas de fora (o <b>kicker</b>); empate total divide o pote.'];
      return ['Sem showdown', 'Todos desistiram menos um, e ele leva o pote sem mostrar as cartas. No pôquer você ganha assim também: apostando e fazendo os outros largarem, mesmo com mão fraca. Isso é o <b>blefe</b>.'];
    }
    if (m.aberta) return ['Todos all-in', 'Quem está na mão apostou todas as fichas (ou só um ainda tem fichas). Não há mais apostas: as cartas aparecem e as que faltam na mesa saem direto.'];
    const D = escapar(quem(m.dealer));
    if (rua === 'preflop') return ['Pré-flop', `Cada um recebeu <b>2 cartas fechadas</b>, só dele. Antes de qualquer carta na mesa, os dois à esquerda do botão (<b>D</b>, com ${D}) já apostaram à força: o <b>small blind</b> (${fmt(m.pb)}) e o <b>big blind</b> (${fmt(m.gb)}). A partir de quem está depois do big blind, cada um paga ${fmt(m.gb)} para ver o flop, aumenta ou desiste.`];
    if (rua === 'flop') return ['Flop', 'Saíram <b>3 cartas</b> no meio. Elas são de todos: a sua mão é a melhor combinação de 5 entre as suas 2 e as da mesa. Nova rodada de apostas, começando pelo primeiro à esquerda do botão. Se ninguém apostar, dá para passar (<b>mesa</b>).'];
    if (rua === 'turn') return ['Turn', 'A <b>quarta carta</b> da mesa. Mais uma rodada de apostas, na mesma ordem. Agora falta só uma carta.'];
    return ['River', 'A <b>quinta e última carta</b>. Última rodada de apostas: depois dela, quem ainda estiver na mão mostra as cartas (o <b>showdown</b>).'];
  }

  function explicarConselho(c) {
    const o = PK.opcoes(P, EU), m = M();
    const ch = pct(c.chance), preco = pct(c.potOdds), justa = pct(c.justa);
    const potePara = fmt(c.pote + c.paga);
    const mao = m.cartas[EU];
    const ini = mao ? nomeInicial(mao[0], mao[1]) : '';
    const top = c.pct !== undefined ? `top ${Math.max(1, Math.round(c.pct * 100))}%` : '';
    const lance = c.acao === 'aumenta' ? (c.para >= o.max ? `All-in (${fmt(o.max)})` : `${o.aposta ? 'Apostar' : 'Aumentar para'} ${fmt(c.para)}`) : c.acao === 'paga' ? `Pagar ${fmt(o.paga)}` : c.acao === 'mesa' ? 'Mesa' : 'Desistir';
    let por = '';
    switch (c.motivo) {
      case 'abre': por = `${escapar(ini)} está entre as melhores mãos de entrada (${top}), e da sua posição dá para entrar com as ${pct(c.faixa)} melhores. Entre aumentando, não só pagando: assim você pode levar os blinds na hora e joga o resto da mão na frente.`; break;
      case 'fraca': por = c.curto ? `Com poucas fichas, o jogo é ir com tudo ou largar, e ${escapar(ini)} (${top}) não está entre as ${pct(c.faixa)} melhores para essa situação.` : `${escapar(ini)} (${top}) fica fora das ${pct(c.faixa)} melhores mãos para a sua posição. Entrar com mão fraca custa fichas: espere uma melhor.`; break;
      case 'empurra': por = `Você tem poucas fichas: só ${Math.round((P.jogadores[EU].fichas + m.apostas[EU]) / m.gb)} big blinds. Assim o certo é ir com tudo ou desistir, e ${escapar(ini)} (${top}) está entre as ${pct(c.faixa)} melhores para essa situação.`; break;
      case 'premium': por = `${escapar(ini)} é das melhores mãos (${top}). Aumente de novo: faça quem tem mão pior pagar caro.`; break;
      case 'gratis': por = m.rua === 'preflop' ? 'Você já pôs o big blind e ninguém aumentou: ver o flop sai de graça.' : `Sua chance (${ch}) não é forte o bastante para apostar. Passe e veja a próxima carta de graça.`; break;
      case 'preco': por = `Você põe ${fmt(c.paga)} para disputar ${potePara}. Para valer a pena, precisa ganhar ${preco} das vezes, e a sua chance é de ${ch}. Isso é o <b>preço do pote</b>: se a chance é maior que o preço, pagar dá lucro com o tempo.`; break;
      case 'caro': por = `Para pagar ${fmt(c.paga)} num pote de ${potePara}, você precisaria ganhar ${preco} das vezes, e a sua chance é de ${ch}. Pagar aqui perde fichas com o tempo.`; break;
      case 'valor': por = `Sua chance (${ch}) é bem maior que a parte justa de cada um (${justa}, contra ${c.adversarios} ${c.adversarios === 1 ? 'adversário' : 'adversários'}). Aposte para quem tem mão pior pagar: é a <b>aposta de valor</b>.`; break;
      case 'monstro': por = `Você está muito na frente (${ch}). Faça o pote crescer: quem tem mão boa, mas pior, vai pagar.`; break;
      case 'projeto': por = `Sua mão ainda não fechou, mas você tem <b>projeto</b> de ${c.fd ? 'flush' : 'sequência'}${c.fd && c.seq >= 2 ? ' e de sequência' : ''}. Passar é seguro; apostar também vale (o <b>semiblefe</b>): os outros podem desistir e, se pagarem, você ainda pode fechar.`; break;
      default: por = '';
    }
    return `<div class="dica-lance">${lance}</div><p>${por}</p>`;
  }

  function renderAula() {
    const box = $('#aula');
    if (!P || !P.mao || !(P.aprendiz || P.dicas)) { if (box.innerHTML) box.innerHTML = ''; return; }
    const m = M(), v = visaoEu();
    const vivo = minhaVivo() && !distribuindo;
    let html = '<div class="aula-topo"><b>Aula</b><button class="botao-icone mini" id="b-fecha-aula" aria-label="Fechar o painel">×</button></div>';
    // agora
    if (P.aprendiz) {
      const [titulo, txt] = explicarRua();
      let vez = '';
      if (m.fase === 'apostas' && m.vez === EU) {
        const o = PK.opcoes(P, EU);
        vez = o.deve === 0
          ? '<p class="vez">Sua vez. <b>Mesa</b>: passa sem apostar. <b>Apostar</b>: põe fichas e os outros pagam, aumentam ou largam.</p>'
          : `<p class="vez">Sua vez. <b>Pagar ${fmt(o.paga)}</b>: iguala e continua. ${o.podeAumentar ? `<b>Aumentar</b>: sobe a aposta (no mínimo para ${fmt(o.min)}). ` : ''}<b>Desistir</b>: larga a mão e perde o que já pôs.</p>`;
      }
      html += secao(`Agora · ${titulo}`, `<p>${txt}</p>${vez}`, 'agora');
    }
    // a minha mão
    if (m.cartas[EU] && m.estado[EU] !== 'fora' && !distribuindo) {
      let corpo = '';
      if (mesaVisivel === 0) {
        const [a, b] = m.cartas[EU], p = B.pctDe(a, b);
        const pc = Math.max(1, Math.round(p * 100));
        corpo = `<div class="mao-nome">${escapar(nomeInicial(a, b))}</div><p>${pc <= 50 ? `Está entre as <b>${pc}%</b> melhores mãos de entrada` : `<b>${pc}%</b> das mãos de entrada são melhores que esta`}: ${qualidadeInicial(p)}.</p>`;
        if (P.aprendiz) corpo += '<p class="nota">As melhores para entrar: pares altos, Ás com carta alta e cartas altas do mesmo naipe. Na regra "Estratégia" tem a tabela das 169 mãos.</p>';
      } else {
        const mm = minhaMelhor();
        const cat = PK.CATEGORIAS[mm.cat];
        corpo = `<div class="mao-nome">${escapar(mm.descricao)}</div><div class="cinco">${mm.cinco.map(c => `<span class="${mm.principais.includes(c) ? 'p' : ''}">${nome(c)}</span>`).join('')}</div><p>${cat.explica}</p>`;
        const soMesa = mesaVisivel >= 5 ? PK.melhorMao(m.mesa) : null;
        if (soMesa && soMesa.score === mm.score) corpo += '<p class="nota">Atenção: a sua melhor mão é a própria mesa, que é de todo mundo. Quem tiver qualquer coisa melhor ganha; no máximo você divide.</p>';
      }
      if (m.estado[EU] === 'desistiu') corpo = '<p class="apagado">Você desistiu desta mão. Repare no que os outros fazem: dá para aprender com as apostas deles.</p>';
      html += secao('Sua mão', corpo);
    }
    // chance e dica
    if (P.dicas && vivo && m.fase !== 'fim') {
      const exata = !!m.aberta;
      const ch = exata ? chancesAbertas()[EU] : minhaChance();
      const ops = v.estado.filter((e, k) => k !== EU && (e === 'ativo' || e === 'allin')).length;
      let corpo = `<div class="medidor"><i style="width:${Math.round(ch * 100)}%"></i></div><div class="chance-linha"><b>${pct(ch)}</b><span>contra ${ops} ${ops === 1 ? 'adversário' : 'adversários'} · a parte justa é ${pct(1 / (ops + 1))}</span></div>`;
      if (P.aprendiz) corpo += exata ? '<p class="nota">Com as cartas de todos abertas, a conta é exata: passa por todas as cartas que ainda podem sair e vê quem ganha em cada caso.</p>'
        : '<p class="nota">A conta simula centenas de vezes as cartas que você não vê, dando mais peso ao que cada um mostrou nas apostas: quem aumentou tende a ter mão melhor.</p>';
      html += secao('Chance de ganhar', corpo);
      const c = meuConselho();
      if (c) html += secao('Dica', explicarConselho(c), 'dica');
    }
    // o que pode vir
    if (P.aprendiz && vivo && m.fase !== 'fim' && mesaVisivel < 5) {
      const ch = oQuePodeVir();
      const atual = mesaVisivel === 0 ? (PK.forca(m.cartas[EU][0]) === PK.forca(m.cartas[EU][1]) ? 1 : 0) : minhaMelhor().cat;
      const linhas = PK.CATEGORIAS.map((c, k) => ({ k, c, p: ch[k] })).reverse().map(({ k, c, p }) => {
        const cls = k === atual ? 'atual' : k < atual ? 'abaixo' : p === 0 ? 'impossivel' : '';
        return `<div class="rank ${cls}" title="${escapar(c.explica)} Ex.: ${escapar(c.exemplo)}"><span class="nome-rank">${c.nome}</span><span class="barra"><i style="width:${Math.min(100, p * 100)}%"></i></span><span class="pc">${k < atual ? '' : p === 0 ? '—' : p < 0.001 ? '<0,1%' : (p * 100).toFixed(p < 0.1 ? 1 : 0).replace('.', ',') + '%'}</span></div>`;
      }).join('');
      let outs = '';
      const ou = meusOuts();
      if (m.aberta && mesaVisivel >= 3) {
        // as cartas de todos estão na mesa: não precisa de regra do 4 e do 2, a conta é exata
        if (mesaVisivel === 4) {
          const { ganha, empata, total } = cartasQueGanham();
          const emp = empata ? ` e ${empata} ${empata === 1 ? 'empata' : 'empatam'}` : '';
          outs = ganha === total ? `<p class="outs">Com as cartas de todos abertas, dá para contar exato: <b>qualquer carta</b> do river te dá o pote.</p>`
            : ganha === 0 && !empata ? `<p class="outs">Com as cartas de todos abertas, dá para contar exato: <b>nenhuma carta</b> do river te salva. No pôquer isso se chama estar <b>morto na mão</b>.</p>`
            : `<p class="outs">Com as cartas de todos abertas, dá para contar exato: das ${total} cartas que podem sair no river, <b>${ganha}</b> te ${ganha === 1 ? 'dá' : 'dão'} o pote${emp}. Esses são os seus outs de verdade.</p>`;
        } else outs = `<p class="outs">Com as cartas de todos abertas, a conta é exata: você leva o pote em <b>${pct(chancesAbertas()[EU])}</b> dos turn e river que ainda podem sair.</p>`;
      } else if (ou && ou.cartas.length) {
        const n = ou.cartas.length, regra = mesaVisivel === 3 ? 4 : 2;
        outs = `<p class="outs"><b>${n} outs</b>: ${n === 1 ? 'uma carta melhora' : `${n} cartas melhoram`} a sua mão na próxima rua. Pela <b>regra do ${regra}</b>, ${n} × ${regra} ≈ ${Math.min(100, n * regra)}% de melhorar ${mesaVisivel === 3 ? 'até o river' : 'no river'}.</p>`;
      }
      html += secao(mesaVisivel === 0 ? 'O que essa mão pode virar' : 'O que ainda pode vir', `<p class="nota">Chance de terminar o river com cada mão, da mais forte para a mais fraca. Em destaque, a que você tem agora.</p><div class="ranking">${linhas}</div>${outs}`);
    }
    // leitura da mesa
    if (P.aprendiz) {
      const linhas = [], cedo = [];
      for (let k = 1; k < P.n; k++) {
        const j = P.jogadores[k];
        if (j.fora) continue;
        const l = conselheiro.leitura(k);
        if (!l || l.maos < 5) { cedo.push(escapar(j.nome)); continue; }
        const vp = l.vpip, des = l.desiste;
        const jeito = vp > 0.45 ? 'solto: entra em muitas mãos' : vp < 0.22 ? 'fechado: só entra com mão boa' : 'entra em uma mão a cada três ou quatro';
        const contra = des === null ? '' : des > 0.55 ? ' Desiste fácil quando alguém aposta: aqui o blefe funciona.' : des < 0.3 ? ' Quase nunca desiste: aqui, aposte só com mão boa.' : '';
        linhas.push(`<div class="leitura"><b>${escapar(j.nome)}</b><span>Joga ${pct(vp)} das mãos e aumenta antes do flop em ${pct(l.pfr)}${des !== null ? `; desiste em ${pct(des)} das apostas que enfrenta` : ''}${l.blefes ? `; já foi pego blefando ${l.blefes} ${l.blefes === 1 ? 'vez' : 'vezes'}` : ''}. ${jeito[0].toUpperCase() + jeito.slice(1)}.${contra}</span></div>`);
      }
      if (cedo.length) linhas.push(`<div class="leitura"><span>${linhas.length ? `${cedo.join(', ').replace(/, ([^,]*)$/, ' e $1')}: ainda poucas mãos para ler.` : 'Depois de umas cinco mãos aparece aqui o jeito de cada adversário.'}</span></div>`);
      if (linhas.length) html += secao('Leitura da mesa', `${linhas.join('')}<p class="nota">É o que os jogadores de verdade observam: quantas mãos cada um joga, quanto aumenta e quanto desiste.</p>`);
    }
    html += secao('Nesta mão', '<div class="registro" id="registro"></div>', 'sec-registro');
    if (box.dataset.html !== html) {
      box.dataset.html = html;
      const rolagem = box.scrollTop;
      box.innerHTML = html;
      box.scrollTop = rolagem;
      $('#b-fecha-aula').onclick = () => { PREF.painel = false; salvarPref(); fecharPainelMovel(); ajustarPainel(); render(); };
      renderRegistro(true);
    }
  }
  function renderRegistro(forcar = false) {
    const box = $('#registro');
    if (!box || !P) return;
    const html = (P.registro || []).map(r => `<div class="reg ${r.tipo}">${Desenho.comNaipes(r.html)}</div>`).join('');
    if (forcar || box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; box.scrollTop = box.scrollHeight; }
  }
  function abrirPainelMovel() { $('#aula').classList.add('aberta'); $('#mesa').classList.add('aula-aberta'); }
  function fecharPainelMovel() { $('#aula').classList.remove('aberta'); $('#mesa').classList.remove('aula-aberta'); }
  $('#b-painel').onclick = () => {
    if (movel) { if ($('#aula').classList.contains('aberta')) fecharPainelMovel(); else abrirPainelMovel(); }
    else { PREF.painel = !PREF.painel; salvarPref(); ajustarPainel(); }
    render();
  };

  // ---------- Botões e teclado ----------
  const lance = d => { if (minhaVez()) vezResolver(d); };
  $('#b-desiste').onclick = () => { const o = PK.opcoes(P, EU); if (o.deve > 0) lance({ acao: 'desiste' }); };
  $('#b-paga').onclick = () => { const o = PK.opcoes(P, EU); lance({ acao: o.deve === 0 ? 'mesa' : 'paga' }); };
  $('#b-aumenta').onclick = () => { const o = PK.opcoes(P, EU); if (o.podeAumentar) lance({ acao: 'aumenta', para: valorAposta }); };
  $('#valor').oninput = e => { valorAposta = +e.target.value; renderAcoes(); };
  const passo = s => { if (!minhaVez()) return; const o = PK.opcoes(P, EU); valorAposta = arredondar(valorAposta + s * Math.max(unidade(), M().gb), o); Som.tique(); renderAcoes(); };
  $('#b-menos').onclick = () => passo(-1);
  $('#b-mais').onclick = () => passo(1);

  addEventListener('keydown', ev => {
    if (ev.target.closest && ev.target.closest('input:not([type="range"])')) return;
    if (!P || !P.mao || $('#mesa').hidden || !$('#camada').hidden) return;
    const k = ev.key.toLowerCase();
    if ((k === 'enter' || k === ' ') && seguirResolver) { ev.preventDefault(); seguirResolver(); return; }
    if (!minhaVez()) return;
    if (k === 'd') $('#b-desiste').click();
    else if (k === 'm' || k === 'p') $('#b-paga').click();
    else if (k === 'a') $('#b-aumenta').click();
    else if (k === 'arrowup' || k === 'arrowright') { ev.preventDefault(); passo(1); }
    else if (k === 'arrowdown' || k === 'arrowleft') { ev.preventDefault(); passo(-1); }
  });

  // ---------- Janelas ----------
  function abrirJanela(html, { estreita = false, fechar = true, larga = false } = {}) {
    const camada = $('#camada');
    camada.innerHTML = '';
    const j = criarEl('div', 'janela' + (estreita ? ' estreita' : '') + (larga ? ' larga' : ''), html);
    j.setAttribute('role', 'dialog');
    j.setAttribute('aria-modal', 'true');
    if (fechar) {
      const b = criarEl('button', 'botao-icone fechar', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>');
      b.setAttribute('aria-label', 'Fechar');
      b.onclick = fecharJanela;
      j.append(b);
    }
    camada.append(j);
    camada.hidden = false;
    camada.onclick = e => { if (fechar && e.target === camada) fecharJanela(); };
    return j;
  }
  function fecharJanela() { $('#camada').hidden = true; $('#camada').innerHTML = ''; }
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#camada').hidden && $('#camada .fechar')) fecharJanela(); });

  // Cartas pequenas desenhadas a partir de um texto ("A♠ K♥").
  const cartasHtml = (txt, destacar = null) => `<span class="cartas-ex">${PK.cartas(txt).map((c, k) => `<span class="ex${destacar && !destacar.includes(k) ? ' fora' : ''}" data-c="${c}"></span>`).join('')}</span>`;
  function desenharExemplos(raiz) {
    raiz.querySelectorAll('.ex[data-c]').forEach(s => { const e = Desenho.carta(+s.dataset.c, { pequena: true }); s.replaceWith(Object.assign(e, { className: e.className + (s.classList.contains('fora') ? ' fora' : '') })); });
  }

  // ---------- Regras e como jogar ----------
  const ABAS = [
    ['como', 'Como jogar'],
    ['maos', 'As mãos'],
    ['apostas', 'Apostas'],
    ['estrategia', 'Estratégia'],
    ['palavras', 'Palavras do pôquer'],
  ];
  function conteudoRegras(aba) {
    const li = itens => `<ul>${itens.map(x => `<li>${x}</li>`).join('')}</ul>`;
    if (aba === 'como') return `
      <h3>O objetivo</h3>${li([
        'Ganhar fichas. Cada mão tem um <b>pote</b> (as fichas apostadas por todos). Leva o pote quem tiver a <b>melhor mão no fim</b>, ou quem fizer <b>todos os outros desistirem</b> antes.',
        'No <b>torneio</b>, quem fica sem fichas sai, e ganha quem ficar com todas. Na <b>mesa livre</b> você joga quanto quiser e conta o saldo.'])}
      <h3>As cartas</h3>${li([
        'Cada jogador recebe <b>2 cartas fechadas</b>, só dele. No meio da mesa saem até <b>5 cartas abertas</b>, que são de todos.',
        'A sua mão é a <b>melhor combinação de 5 cartas</b> entre as 7 (as suas 2 e as 5 da mesa). Pode usar as duas suas, uma só ou nenhuma.'])}
      <div class="exemplo-mao"><div><small>Suas cartas</small>${cartasHtml('K♥ 9♥')}</div><div><small>A mesa</small>${cartasHtml('A♥ 7♥ 2♥ K♣ 5♦', [0, 1, 2])}</div><p>Cinco copas: as suas duas e as três da mesa formam um <b>flush</b>. As cartas apagadas não entram.</p></div>
      <h3>Uma mão do começo ao fim</h3>${li([
        '<b>O botão (D).</b> Uma ficha marca quem "dá as cartas". Ela anda uma casa para a esquerda a cada mão.',
        '<b>Os blinds.</b> Os dois à esquerda do botão apostam antes de ver as cartas: o <b>small blind</b> (metade) e o <b>big blind</b> (a aposta inteira). É o que faz cada mão valer alguma coisa.',
        '<b>Pré-flop.</b> Saem as 2 cartas de cada um. Começa a falar quem está depois do big blind: paga o big blind, aumenta ou desiste.',
        '<b>Flop.</b> Três cartas na mesa. Nova rodada de apostas, agora começando pelo primeiro à esquerda do botão.',
        '<b>Turn.</b> A quarta carta e mais uma rodada.',
        '<b>River.</b> A quinta carta e a última rodada.',
        '<b>Showdown.</b> Quem sobrou mostra as cartas e a melhor mão leva o pote.',
        'Em qualquer momento, se todos desistirem menos um, ele leva o pote na hora, sem mostrar nada.'])}
      <h3>Na sua vez</h3>${li([
        '<b>Mesa</b>: passar sem apostar (só quando ninguém apostou ainda nesta rodada).',
        '<b>Apostar</b>: colocar fichas. Os outros têm que pagar, aumentar ou desistir.',
        '<b>Pagar</b>: igualar a aposta de quem apostou.',
        '<b>Aumentar</b>: subir a aposta. O aumento tem que ser pelo menos do tamanho do último aumento (ou do big blind).',
        '<b>Desistir</b>: largar a mão. Você perde o que já pôs no pote.',
        '<b>All-in</b>: apostar todas as fichas. Quem vai all-in não pode ser obrigado a pôr mais nada e continua disputando a parte do pote que cobriu.'])}
      <p class="nota">Ligue o <b>modo aprendiz</b> na tela inicial: durante a partida, um painel ao lado da mesa explica cada etapa com as suas cartas de verdade.</p>`;
    if (aba === 'maos') return `
      <p class="sub">Da mais forte para a mais fraca. A coluna da direita diz em quantas mãos de cada 100 que vão até o river alguém termina com ela.</p>
      <div class="lista-maos">${PK.CATEGORIAS.map((c, k) => ({ c, k })).reverse().map(({ c, k }) => `<div class="linha-mao"><span class="pos-mao">${10 - k}</span><div><b>${c.nome}</b><small>${c.explica}</small></div>${cartasHtml(c.exemplo)}<span class="freq">${c.chance >= 1 ? c.chance.toFixed(1).replace('.', ',') : c.chance.toString().replace('.', ',')}%</span></div>`).join('')}</div>
      <h3>Desempates</h3>${li([
        'Mão do mesmo tipo: ganha a mais alta. Par de Reis ganha de par de Damas; sequência até o 10 ganha de sequência até o 9.',
        'Mesmo par (ou mesma trinca, mesmos dois pares): desempatam as cartas de fora, uma a uma, da maior para a menor. Essa carta que desempata é o <b>kicker</b>.',
        'Ex.: ' + cartasHtml('K♠ K♥ A♣ 7♦ 4♠') + ' ganha de ' + cartasHtml('K♣ K♦ Q♣ J♦ 10♠') + ': os dois têm par de Reis, e o Ás é maior que a Dama.',
        'O <b>naipe não desempata</b> no pôquer: duas mãos iguais dividem o pote.',
        'Só valem 5 cartas: se a sexta e a sétima forem diferentes, não importa.',
        'O <b>Ás</b> é a carta mais alta, mas na sequência também pode ser o 1: A-2-3-4-5 é a menor sequência.'])}`;
    if (aba === 'apostas') return `
      <h3>Os blinds</h3>${li([
        'Antes das cartas, o primeiro à esquerda do botão põe o <b>small blind</b> e o seguinte o <b>big blind</b>, o dobro.',
        'No mano a mano (só dois), quem tem o botão põe o small blind e fala primeiro antes do flop; depois do flop, fala por último.',
        'No <b>torneio</b>, os blinds sobem de tempos em tempos (Devagar, Normal ou Rápido): assim o jogo anda e alguém acaba ganhando.'])}
      <h3>Quanto dá para apostar</h3>${li([
        'É o pôquer <b>sem limite</b> (no-limit): dá para apostar qualquer valor, de um big blind até todas as fichas.',
        'Para aumentar, o aumento tem que ser pelo menos igual ao último aumento da rodada. Ex.: alguém apostou 40; você aumenta no mínimo para 80.',
        'Quem vai all-in com menos que um aumento inteiro não reabre a rodada: quem já tinha falado só paga ou desiste.'])}
      <h3>Pote principal e potes paralelos</h3>${li([
        'Quem vai all-in só disputa o que cobriu. Ex.: você tem 200 e vai all-in; dois outros apostam 500 cada.',
        'O <b>pote principal</b> tem 200 de cada um (600) e é disputado pelos três. O <b>pote paralelo</b> tem os 300 a mais de cada um dos outros dois (600) e só eles disputam.',
        'Se alguém aposta mais do que todos os outros conseguem pagar, a sobra volta para ele.'])}
      <h3>Quando a rodada termina</h3>${li([
        'Quando todos que ainda estão na mão puseram o mesmo valor (ou estão all-in) e todos já falaram.',
        'Se todos passam (mesa), a rodada também acaba e vem a próxima carta.'])}`;
    if (aba === 'estrategia') return `
      <h3>1. Escolha as mãos de entrada</h3>${li([
        'A maioria das mãos é para largar. Pares, Ás com carta alta e cartas altas do mesmo naipe são as que valem a pena.',
        'A <b>posição</b> conta muito: quem fala por último (o botão e quem está perto dele) vê o que os outros fizeram antes de decidir. Ali dá para jogar mais mãos; no começo da mesa, só as boas.',
        'Entre <b>aumentando</b>, não só pagando: quem aumenta pode levar os blinds na hora e joga o resto da mão na frente.'])}
      <p class="sub">As 169 mãos de entrada. Acima da diagonal, cartas do mesmo naipe (s); abaixo, de naipes diferentes (o). Quanto mais forte a cor, melhor a mão.</p>
      <div class="grade-maos" id="grade-maos"></div>
      <div class="legenda-grade"><span class="g1">top 10%</span><span class="g2">até 25%</span><span class="g3">até 45%</span><span class="g4">as outras</span></div>
      <h3>2. O preço do pote</h3>${li([
        'Antes de pagar, compare a sua chance com o preço. Ex.: o pote tem 300 e apostaram 100. Você põe 100 para disputar 500 (300 + 100 + o seu 100): precisa ganhar 100 ÷ 500 = <b>20%</b> das vezes.',
        'Se a sua chance é maior que o preço, pagar dá lucro com o tempo, mesmo perdendo algumas. Se é menor, largue.',
        'As dicas do jogo fazem essa conta para você e mostram o porquê.'])}
      <h3>3. Os outs</h3>${li([
        '<b>Outs</b> são as cartas que ainda faltam sair e melhoram a sua mão. Ex.: com quatro copas, faltam 9 copas no baralho: 9 outs para o flush.',
        '<b>Regra do 4 e do 2</b>: no flop, outs × 4 dá mais ou menos a chance de fechar até o river; no turn, outs × 2 dá a chance de fechar no river. 9 outs no flop ≈ 36%.'])}
      <h3>4. Aposte quando está na frente</h3>${li([
        'Com mão forte, aposte: quem tem mão pior paga, e o pote cresce para você. É a <b>aposta de valor</b>.',
        'Com mão forte demais, às vezes vale só passar para o outro apostar (jogar <b>lento</b>), mas cuidado para não dar carta de graça.'])}
      <h3>5. O blefe</h3>${li([
        'Blefar é apostar com mão fraca para os outros desistirem. Funciona melhor <b>contra poucos</b> (um ou dois), quando ninguém mostrou força e contra quem costuma largar.',
        'A <b>aposta de continuação</b>: quem aumentou antes do flop aposta de novo no flop, tendo acertado ou não. Muitas vezes leva.',
        'O <b>semiblefe</b>: apostar com projeto (de flush ou sequência). Se pagarem, você ainda pode fechar.',
        'Não blefe contra quem paga tudo, nem contra muitos na mão: alguém sempre tem alguma coisa.'])}
      <h3>6. Leia a mesa</h3>${li([
        'Repare em quantas mãos cada um joga. Quem joga muitas tem mãos piores em média; quem joga pouco, quando aposta, tem.',
        'Quem quase nunca aposta e de repente aposta forte, geralmente tem mão. Quem aposta toda hora, às vezes blefa.',
        'O painel do modo aprendiz mostra a leitura de cada adversário depois de algumas mãos.'])}
      <h3>7. Cuide das fichas</h3>${li([
        'No torneio, com poucas fichas (menos de 10 a 12 big blinds), não dá mais para ficar esperando: o jogo passa a ser ir com tudo ou largar.',
        'Não pague só porque "já colocou muito": o que está no pote não é mais seu. Decida pelo que falta pagar e pela sua chance.'])}`;
    return `
      <div class="glossario">${[
        ['All-in', 'Apostar todas as fichas.'], ['Big blind (BB)', 'A aposta obrigatória maior, do segundo à esquerda do botão. Também serve de medida: "tenho 20 big blinds".'],
        ['Blefe', 'Apostar com mão fraca para os outros desistirem.'], ['Botão (D)', 'Quem "dá as cartas". Fala por último depois do flop, a melhor posição.'],
        ['Flop, turn e river', 'As 3 primeiras cartas da mesa, a quarta e a quinta.'], ['Kicker', 'A carta de fora que desempata duas mãos do mesmo tipo.'],
        ['Mesa (check)', 'Passar a vez sem apostar.'], ['Nuts', 'A melhor mão possível com aquela mesa.'],
        ['Outs', 'As cartas que ainda podem sair e melhoram a sua mão.'], ['Pagar (call)', 'Igualar a aposta.'],
        ['Posição', 'A ordem em que você fala. Falar depois dos outros é vantagem.'], ['Pote', 'As fichas apostadas na mão, que vão para quem ganhar.'],
        ['Pote paralelo', 'A parte das apostas que quem está all-in com menos fichas não cobriu.'], ['Preço do pote', 'Quanto você precisa ganhar para valer pagar: o que paga dividido pelo pote todo depois de pagar.'],
        ['Projeto', 'Mão que ainda não fechou, mas pode fechar: quatro cartas do flush ou da sequência.'], ['Semiblefe', 'Apostar com projeto: pode fazer o outro desistir e ainda pode fechar.'],
        ['Showdown', 'O fim da mão, quando as cartas são mostradas.'], ['Small blind (SB)', 'A aposta obrigatória menor, do primeiro à esquerda do botão.'],
        ['Aposta de continuação', 'Quem aumentou antes do flop aposta de novo no flop, acertando ou não.'], ['Jogar lento', 'Passar ou só pagar com mão muito forte, para o outro apostar.'],
      ].map(([t, d]) => `<div><b>${t}</b><span>${d}</span></div>`).join('')}</div>`;
  }
  function janelaRegras(aba = 'como') {
    const abas = `<div class="segmentos abas-regras" role="tablist">${ABAS.map(([k, t]) => `<button role="tab" data-a="${k}" aria-checked="${k === aba}" aria-selected="${k === aba}">${t}</button>`).join('')}</div>`;
    const j = abrirJanela(`<h2>Pôquer: regras e como jogar</h2><p class="sub">Texas Hold'em sem limite, o pôquer mais jogado do mundo.</p>${abas}<div class="regras-corpo">${conteudoRegras(aba)}</div>`, { larga: true });
    desenharExemplos(j);
    const g = j.querySelector('#grade-maos');
    if (g) {
      const R = 'AKQJT98765432';
      for (let lin = 0; lin < 13; lin++) for (let col = 0; col < 13; col++) {
        const i = lin * 13 + col;
        const p = B.pctDe(...exemploClasse(lin, col));
        const cls = p <= 0.1 ? 'g1' : p <= 0.25 ? 'g2' : p <= 0.45 ? 'g3' : 'g4';
        const txt = lin === col ? R[lin] + R[col] : col > lin ? R[lin] + R[col] + 's' : R[col] + R[lin] + 'o';
        g.append(criarEl('span', cls, txt.replace(/T/g, '10')));
        void i;
      }
    }
    j.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => { janelaRegras(b.dataset.a); }; });
  }
  function exemploClasse(lin, col) {
    const v = r => (r === 14 ? 1 : r);
    const a = 14 - Math.min(lin, col), b = 14 - Math.max(lin, col);
    return [PK.carta(v(a), 0), PK.carta(v(b), col > lin ? 0 : 1)];
  }

  function janelaNumeros() {
    const p = (v, t) => (t ? Math.round((100 * v) / t) + '%' : '—');
    const linha = (rot, val) => `<div class="linha-num"><span>${rot}</span><b>${val}</b></div>`;
    const mm = NUM.melhorMao;
    const html = `<h2>Seus números</h2><p class="sub">Guardados neste navegador.</p>
      <h3>Torneios</h3><div class="linhas">
      ${linha('Torneios', NUM.torneios)}${linha('Vitórias', `${NUM.vitorias} (${p(NUM.vitorias, NUM.torneios)})`)}
      ${linha('Lugar médio', NUM.torneios ? (NUM.lugares / NUM.torneios).toFixed(1).replace('.', ',') + 'º' : '—')}${linha('Melhor lugar', NUM.melhorLugar ? NUM.melhorLugar + 'º' : '—')}
      ${linha('Contra o fácil', `${NUM.contra.facil.v} de ${NUM.contra.facil.p}`)}${linha('Contra o médio', `${NUM.contra.medio.v} de ${NUM.contra.medio.p}`)}${linha('Contra o difícil', `${NUM.contra.dificil.v} de ${NUM.contra.dificil.p}`)}
      </div><h3>Mesa livre</h3><div class="linhas">
      ${linha('Mãos', NUM.livre.maos)}${linha('Saldo', (NUM.livre.saldo >= 0 ? '+' : '') + fmt(NUM.livre.saldo) + ' fichas')}${linha('Compras de novo', NUM.livre.compras)}
      </div><h3>Mãos</h3><div class="linhas">
      ${linha('Mãos jogadas', NUM.maos)}${linha('Potes ganhos', `${NUM.ganhas} (${p(NUM.ganhas, NUM.maos)})`)}
      ${linha('Desistiu', `${NUM.desistiu} (${p(NUM.desistiu, NUM.maos)})`)}${linha('Ganhos sem mostrar as cartas', NUM.semShow)}
      ${linha('Showdowns ganhos', `${NUM.showGanhos} de ${NUM.show}`)}${linha('Maior pote', NUM.maiorPote ? fmt(NUM.maiorPote) + ' fichas' : '—')}
      ${linha('Melhor mão no showdown', mm ? `${escapar(mm.descricao)} <span class="cartas-ex">${mm.cinco.map(c => `<span class="ex" data-c="${c}"></span>`).join('')}</span>` : '—')}
      </div><div class="rodape"><button class="botao botao-perigo" data-a="zerar">Zerar os números</button></div>`;
    const j = abrirJanela(html);
    desenharExemplos(j);
    j.querySelector('[data-a="zerar"]').onclick = () => {
      if (!confirm('Zerar todos os seus números do pôquer?')) return;
      Object.assign(NUM, JSON.parse(JSON.stringify(NUM_VAZIO)));
      salvarNum();
      janelaNumeros();
    };
  }

  function janelaMenu() {
    const naMesa_ = !!P && !$('#mesa').hidden;
    const sala = !$('#mesa').hidden && modoSala ? (modoSala === 'mesa' ? '<button class="botao botao-fantasma" data-a="voltar-sala">Voltar para a sala (a partida acaba)</button><button class="botao botao-perigo" data-a="sair-sala">Fechar a sala</button>' : '<button class="botao botao-perigo" data-a="sair-sala">Sair da sala</button>') : '';
    const chave = (id, rot, on, sub = '') => `<label class="chave"><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span class="chave-corpo"><b>${rot}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`;
    const j = abrirJanela(`<h2>Menu</h2><div class="menu-lista">
      ${chave('m-som', 'Som', PREF.som)}${chave('m-rapido', 'Jogo mais rápido', PREF.rapido)}
      ${naMesa_ ? chave('m-aprendiz', 'Modo aprendiz nesta partida', P.aprendiz, 'O painel que explica cada etapa.') + (modoSala ? '' : chave('m-dicas', 'Dicas nesta partida', P.dicas, 'A sua chance e o lance sugerido.')) : ''}
      <button class="botao botao-fantasma" data-a="regras">Regras e como jogar</button>
      <button class="botao botao-fantasma" data-a="numeros">Seus números</button>
      ${naMesa_ && !modoSala ? '<button class="botao botao-fantasma" data-a="inicio">Ir para o início (a partida fica salva)</button><button class="botao botao-perigo" data-a="abandonar">Abandonar a partida</button>' : ''}${sala}
      </div>`, { estreita: true });
    const vs = j.querySelector('[data-a="voltar-sala"]');
    if (vs) vs.onclick = () => { if (!confirm('Voltar para a sala? A partida acaba para todos.')) return; fecharJanela(); abandonar(); modoSala = null; localStorage.removeItem(CHAVE_SALA); Salao.voltarSala(); };
    const ss = j.querySelector('[data-a="sair-sala"]');
    if (ss) ss.onclick = () => { if (!confirm(modoSala === 'mesa' ? 'Fechar a sala? A partida acaba e todos saem.' : 'Sair da sala? Um bot joga no seu lugar.')) return; fecharJanela(); abandonar(); modoSala = null; localStorage.removeItem(CHAVE_SALA); Salao.sair(); };
    j.querySelector('#m-som').onchange = e => { PREF.som = Som.ligado = e.target.checked; salvarPref(); };
    j.querySelector('#m-rapido').onchange = e => { PREF.rapido = e.target.checked; salvarPref(); };
    const ap = j.querySelector('#m-aprendiz');
    if (ap) ap.onchange = e => { P.aprendiz = e.target.checked; PREF.painel = true; salvar(); memoChave = ''; ajustarPainel(); render(); };
    const d = j.querySelector('#m-dicas');
    if (d) d.onchange = e => { P.dicas = e.target.checked; PREF.painel = true; salvar(); memoChave = ''; ajustarPainel(); render(); };
    j.querySelector('[data-a="regras"]').onclick = () => janelaRegras();
    j.querySelector('[data-a="numeros"]').onclick = janelaNumeros;
    const ini = j.querySelector('[data-a="inicio"]');
    if (ini) ini.onclick = () => { fecharJanela(); salvar(); abandonar(); mostrar('inicio'); };
    const ab = j.querySelector('[data-a="abandonar"]');
    if (ab) ab.onclick = () => { if (!confirm('Abandonar esta partida?')) return; fecharJanela(); abandonar(); localStorage.removeItem(CHAVE); mostrar('inicio'); };
  }

  // ---------- Sala com amigos: na mesa de quem criou ----------
  // A mesa é o juiz: embaralha, confere cada lance e manda para cada pessoa a mesa pronta, virada para o
  // lugar dela (ela sempre se vê embaixo) e só com as cartas que ela pode ver. O baralho nunca sai daqui.
  const ESPERA_FORA = 15000;    // quanto a mesa espera quem caiu antes de um bot jogar no lugar
  const foraDaSala = new Set(); // quem caiu da conexão ou saiu da sala (contado do lugar de quem vê)
  const caiuEm = new Map();     // desde quando cada um está fora (para não esperar de novo a cada vez)
  // o lugar da sala (que conta os lugares vazios) e o jogador na partida (que não conta)
  const kDe = i => (P ? P.jogadores.findIndex(j => j.remoto && j.assento === i) : -1);
  const assentoDe = k => P?.jogadores[k]?.assento;

  // A partida vista do jogador `s`: tudo girado para ele ficar no 0 e as cartas dos outros escondidas
  // ([-1, -1]) até serem mostradas.
  function vista(s) {
    const n = P.n, g = k => (k - s + n) % n, gi = k => (typeof k === 'number' && k >= 0 ? g(k) : k);
    const rot = a => a.map((_, k) => a[(k + s) % n]);
    const { registro, mao, ...resto } = P;
    const V = JSON.parse(JSON.stringify(resto));
    V.jogadores = rot(V.jogadores).map(({ remoto, assento, ...j }) => j);
    V.dealer = gi(V.dealer); V.campeao = gi(V.campeao); V.saiu = (V.saiu || []).map(g);
    V.mao = null;
    if (mao) {
      const viu = k => k === s || !!mao.mostradas[k] || (mao.aberta && (mao.estado[k] === 'ativo' || mao.estado[k] === 'allin')) || (mao.fase === 'fim' && mao.resultado.tipo === 'show' && !!mao.resultado.maos[k]);
      const m = JSON.parse(JSON.stringify({ ...mao, baralho: [], queimadas: [], cartas: [] }));
      m.cartas = rot(mao.cartas.map((c, k) => (c ? (viu(k) ? c.slice() : [-1, -1]) : null)));
      for (const f of ['apostas', 'investido', 'estado', 'agiu', 'aberto', 'inicio']) m[f] = rot(m[f]);
      m.entrega = m.entrega.map(g);
      for (const f of ['sb', 'bb', 'dealer', 'vez']) m[f] = gi(m[f]);
      m.mostradas = Object.fromEntries(Object.keys(mao.mostradas).map(k => [g(+k), true]));
      m.eventos = m.eventos.map(e => (typeof e.j === 'number' ? { ...e, j: g(e.j) } : e));
      if (m.resultado) {
        const r = m.resultado;
        r.ganhos = rot(r.ganhos);
        r.potes = r.potes.map(p => ({ ...p, elegiveis: p.elegiveis.map(g), ganhadores: (p.ganhadores || []).map(g) }));
        r.maos = Object.fromEntries(Object.entries(r.maos).map(([k, v]) => [g(+k), v]));
      }
      delete m.contado;
      V.mao = m;
    }
    return V;
  }
  // Um recado da partida para cada pessoa da sala, numerado, com a mesa do jeito que ela vê.
  function anunciar(ev) {
    if (modoSala !== 'mesa' || !P) return;
    evN++;
    caixa.clear();
    const lista = [];
    P.jogadores.forEach((j, s) => {
      if (!j.remoto) return;
      const g = k => (typeof k === 'number' ? (k - s + P.n) % P.n : k);
      lista.push({ i: j.assento, msg: { t: 'ev', n: evN, ev: { ...ev, j: g(ev.j), f: g(ev.f) }, P: vista(s) } });
    });
    if (lista.length) Salao.lote(lista);
  }
  // A mesa inteira para uma pessoa (quando ela chega, volta da conexão ou se perdeu).
  function mandarEstado(k) {
    const j = modoSala === 'mesa' && P && P.jogadores[k];
    if (!j || !j.remoto) return;
    Salao.mandarLugar(j.assento, { t: 'ev', n: evN, ev: { tipo: 'estado' }, P: vista(k) });
  }

  // Esperando o lance de quem está na sala. Se a pessoa cair e não voltar em 15 segundos (ou sair da sala),
  // um bot joga no lugar dela. Um recado que chega antes da hora fica na caixa até a mesa pedir.
  const esperas = [], caixa = new Map();
  function esperarDe(lista, tipos) {
    for (const k of lista) { const x = caixa.get(k); if (x && tipos.includes(x.t)) { caixa.delete(k); return Promise.resolve({ k, x }); } }
    return new Promise(resolve => {
      const desde = Date.now();
      const w = { lista, tipos, resolve: v => { clearInterval(w.relogio); const q = esperas.indexOf(w); if (q >= 0) esperas.splice(q, 1); resolve(v); } };
      w.relogio = setInterval(() => {
        const lug = Salao.S?.lugares || [];
        if (lista.every(k => lug[assentoDe(k)]?.saiu)) { w.resolve({ bot: true }); return; }
        if (lista.some(k => Salao.estaOnline(assentoDe(k)))) return;
        const fora = Math.min(...lista.map(k => caiuEm.get(k) ?? desde));
        if (Date.now() - fora > ESPERA_FORA) w.resolve({ bot: true });
      }, 400);
      esperas.push(w);
    });
  }
  function cancelarEsperas() { for (const w of esperas.slice()) w.resolve(null); }

  function recadoDaSala(i, x) {
    const k = kDe(i);
    if (modoSala !== 'mesa' || !P || k < 0) return;
    if (x.t === 'sync') { mandarEstado(k); return; }
    if (x.n !== evN) return; // jogou em cima de uma mesa velha: o próximo recado acerta o aparelho dela
    const w = esperas.find(w => w.lista.includes(k) && w.tipos.includes(x.t));
    if (w) w.resolve({ k, x }); else caixa.set(k, x);
  }
  function presencaNaMesa(i, on) {
    const k = kDe(i);
    if (modoSala !== 'mesa' || !P || k < 0) return;
    const estava = !foraDaSala.has(k);
    if (on) { foraDaSala.delete(k); caiuEm.delete(k); } else { foraDaSala.add(k); if (!caiuEm.has(k)) caiuEm.set(k, Date.now()); }
    if (estava === on) return;
    const nome = escapar(P.jogadores[k].nome);
    avisar(on ? `<b>${nome}</b> voltou.` : `<b>${nome}</b> caiu da conexão. Se não voltar logo, um bot joga no lugar.`, on ? 2200 : 4500);
    if (P.mao) renderLugares();
  }
  function saiuDaSala(i) {
    const k = kDe(i);
    if (modoSala !== 'mesa' || !P || k < 0) return;
    foraDaSala.add(k);
    avisar(`<b>${escapar(P.jogadores[k].nome)}</b> saiu da sala. Um bot joga no lugar.`);
    if (P.mao) renderLugares();
  }

  function preparar() {
    bots = P.jogadores.map(j => (j.humano ? null : B.criar(j.nivel, Math.random, j.temperamento)));
    reserva = P.jogadores.map(j => (j.remoto ? B.criar('medio', Math.random, B.sortearTemperamento()) : null));
    conselheiro = B.criar('dificil', Math.random);
  }
  function comecarSala(S) {
    abandonar();
    modoSala = 'mesa';
    limparMesa();
    foraDaSala.clear(); caiuEm.clear();
    const c = S.conf, jogadores = [];
    S.lugares.forEach((l, i) => {
      if (l.tipo === 'vazio' || l.tipo === 'aberto') return;
      const j = l.tipo === 'eu' ? { nome: S.nome, humano: true, cor: COR_EU }
        : l.tipo === 'pessoa' ? { nome: l.nome, humano: true, cor: CORES_AMIGOS[i % CORES_AMIGOS.length], remoto: l.id }
        : { nome: l.nome, cor: l.cor, nivel: l.nivel, temperamento: B.sortearTemperamento() };
      j.assento = i;
      jogadores.push(j);
    });
    P = PK.criar({ jogadores, estrutura: c.estrutura, ritmo: c.ritmo });
    P.jogadores.forEach((j, k) => { if (j.remoto && !Salao.estaOnline(j.assento)) { foraDaSala.add(k); caiuEm.set(k, Date.now()); } });
    P.aprendiz = PREF.aprendiz; P.dicas = !!c.dicas;
    P.sala = S.codigo;
    P.registro = [];
    preparar();
    evN = 0;
    salvar();
    mostrar('mesa');
    medir();
    ajustarPainel();
    anunciar({ tipo: 'estado' });
    jogar();
  }
  // A página de quem criou a sala recarregou no meio da partida: segue de onde parou.
  function retomarSala(S) {
    const salva = ler(CHAVE_SALA, null);
    if (!salva || salva.sala !== S.codigo || salva.campeao !== null || salva.versao !== 1) return false;
    abandonar();
    modoSala = 'mesa';
    limparMesa();
    foraDaSala.clear(); caiuEm.clear();
    P = salva;
    P.registro = P.registro || [];
    preparar();
    evN = 0;
    mostrar('mesa');
    medir();
    ajustarPainel();
    if (P.mao) { mesaVisivel = P.mao.mesa.length; render(); }
    P.jogadores.forEach((j, k) => { if (j.remoto) mandarEstado(k); });
    jogar();
    return true;
  }

  // ---------- Sala com amigos: no aparelho de quem entrou ----------
  // Os recados da mesa chegam numerados, cada um com a mesa pronta, e aqui só se anima a diferença (as fichas
  // voando, as cartas virando). Daqui só sai o meu lance: a mesa confere e devolve para todos.
  let acordar = null, enviado = false, buraco = 0, proximo = 1;
  const chegados = new Map();
  function acorda() { const a = acordar; acordar = null; if (a) a(); }

  function entrarConvidado(lobby) {
    abandonar();
    fecharJanela();
    modoSala = 'conv';
    limparMesa();
    foraDaSala.clear();
    fila = []; chegados.clear(); proximo = 1; evN = 0; enviado = false;
    bots = []; reserva = [];
    conselheiro = B.criar('dificil', Math.random);
    mostrar('mesa');
    medir();
    $('#b-painel').hidden = true;
    $('#topo-info').innerHTML = `<span>Sala <b>${escapar(Salao.S?.codigo || '')}</b></span>`;
    $('#aviso').innerHTML = '<span>Entrando na partida…</span>';
    if (lobby) genteDaSala(lobby);
    lacoConvidado();
  }
  function chegouDaSala(m) {
    if (modoSala !== 'conv' || m.t !== 'ev' || !m.ev) return;
    if (m.ev.tipo === 'estado') { chegados.clear(); fila = [m]; proximo = m.n + 1; }
    else if (m.n >= proximo) {
      chegados.set(m.n, m);
      while (chegados.has(proximo)) { fila.push(chegados.get(proximo)); chegados.delete(proximo); proximo++; }
      // faltou um recado no meio: se não chegar logo, pede a mesa inteira
      clearTimeout(buraco);
      if (chegados.size) buraco = setTimeout(() => { if (chegados.size) Salao.mandar({ t: 'sync' }); }, 2500);
    }
    acorda();
  }
  // Quem está conectado. Os lugares da sala contam os vazios; a mesa, não (e gira para eu ficar no 0).
  function genteDaSala(lobby) {
    if (modoSala !== 'conv' || !lobby?.lugares) return;
    const L = lobby.lugares, ocup = L.map((l, i) => i).filter(i => L[i].tipo !== 'vazio' && L[i].tipo !== 'aberto');
    const n = ocup.length, eu = Math.max(0, ocup.indexOf(lobby.eu));
    foraDaSala.clear();
    ocup.forEach((i, k) => { if (L[i].online === false) foraDaSala.add((k - eu + n) % n); });
    if (P && P.mao) renderLugares();
  }
  function conexaoDaSala(ok) {
    if (modoSala !== 'conv') return;
    if (!ok) avisar('A conexão caiu. Tentando voltar…', 600000);
    else { avisar('Conectado de novo.', 1500); acorda(); }
  }

  async function lacoConvidado() {
    if (laco === geracao) return;
    const minha = (laco = geracao);
    try {
      while (modoSala === 'conv') {
        if (fila.length) await processar(fila.shift());
        else await esperarConvidado();
      }
    } catch (e) {
      if (e !== CANCELADO) { console.error(e); Salao.mandar({ t: 'sync' }); }
    } finally {
      if (laco === minha) {
        laco = -1;
        if (modoSala === 'conv' && geracao === minha) setTimeout(lacoConvidado, 300);
      }
    }
  }

  // A mesa que chegou passa a valer; o registro da mão e o modo aprendiz são daqui.
  function trocar(novo) {
    novo.registro = P?.registro || [];
    novo.aprendiz = P ? P.aprendiz : PREF.aprendiz;
    P = novo;
  }
  async function processar(msg) {
    const ev = msg.ev;
    for (const k in baloes) if (baloes[k].html === 'pensando') delete baloes[k];
    if (ev.tipo === 'estado') {
      fecharJanela();
      $('#faixa').hidden = true; $('#grito').innerHTML = ''; $('#voos').innerHTML = '';
      trocar(msg.P); evN = msg.n; enviado = false;
      distribuindo = null; recolhido = false; poteNaTela = null; destaque = null; vencedores = new Set(); ocupado = false;
      ajustarPainel();
      if (!P.mao) { limparMesa(); $('#aviso').innerHTML = '<span>As cartas já vão sair…</span>'; }
      else {
        mesaVisivel = M().mesa.length;
        jaVirados = new Set(visaoEu().abertas.map((c, k) => (c ? k : -1)).filter(k => k > 0));
        render();
      }
      if (P.campeao !== null) fimConvidado();
      return;
    }
    if (!P || !msg.P) { Salao.mandar({ t: 'sync' }); return; }
    evN = msg.n; enviado = false;
    if (ev.tipo === 'mao') {
      fecharJanela();
      $('#faixa').hidden = true;
      trocar(msg.P);
      await maoNaTela();
    } else if (!P.mao) {
      Salao.mandar({ t: 'sync' });
    } else if (ev.tipo === 'lance') {
      const antes = M().apostas[ev.j];
      trocar(msg.P);
      const evs = M().eventos;
      let e = null;
      for (let k = evs.length - 1; k >= 0 && !e; k--) if (evs[k].j === ev.j && evs[k].tipo !== 'mostrou') e = evs[k];
      if (!e) { Salao.mandar({ t: 'sync' }); return; }
      ocupado = true;
      try { await animarLance(ev.j, e, antes); } finally { ocupado = false; }
    } else if (ev.tipo === 'seguir') {
      // como na mesa: as apostas vão para o pote, as mãos de quem está all-in aparecem e a carta nova abre
      await recolherApostas();
      if (M().aberta) await revelar();
      const antes = M().mesa.length;
      trocar(msg.P);
      recolhido = false;
      await ruaNaTela(antes);
    } else if (ev.tipo === 'fimMao') {
      trocar(msg.P);
      await fimDeMao({ f: ev.f, blefe: !!ev.blefe, fala: ev.fala || '' });
    } else if (ev.tipo === 'fimPartida') {
      trocar(msg.P);
      fimConvidado();
    }
  }
  function fimConvidado() {
    const dono = Salao.S?.lobby?.dono || 'quem criou a sala';
    const j = abrirJanela(`${htmlFimPartida()}<p class="sub espera-dono">Esperando ${escapar(dono)} decidir: jogar de novo ou voltar para a sala.</p>
      <div class="rodape"><button class="botao botao-fantasma" data-a="sair">Sair da sala</button></div>`, { fechar: false });
    j.querySelector('[data-a="sair"]').onclick = () => { fecharJanela(); abandonar(); modoSala = null; Salao.sair(); };
  }

  // Nada na fila: se é a minha vez, espero eu decidir (ou chegar um recado da mesa).
  async function esperarConvidado() {
    const m = P && P.mao;
    const dorme = () => {
      // mandei e a mesa não respondeu: pede a mesa inteira
      const t = enviado ? setTimeout(() => Salao.mandar({ t: 'sync' }), 9000) : 0;
      return aguardar(new Promise(r => { acordar = r; })).finally(() => clearTimeout(t));
    };
    if (!m || enviado || m.fase !== 'apostas' || P.campeao !== null || Salao.caiu()) return dorme();
    if (m.vez === EU) {
      Som.vez();
      valorAposta = valorPadrao(PK.opcoes(P, EU));
      const pr = new Promise(r => { vezResolver = r; acordar = () => r(null); });
      render();
      const acao = await aguardar(pr);
      vezResolver = null;
      if (!acao) { render(); return; }
      enviado = true;
      Salao.mandar({ t: 'lance', acao: acao.acao, para: acao.para || 0, n: evN });
      render();
      return;
    }
    if (m.vez !== null && !baloes[m.vez]) balao(m.vez, 'pensando');
    render();
    return dorme();
  }

  Salao.configurar({
    jogo: 'poquer', titulo: 'Pôquer', entrada: '/poquer/index.html', min: 2, podeVazio: true,
    nome: () => PREF.nome,
    nomesBots: ROSTOS.map(r => r.nome),
    confPadrao: () => ({ estrutura: PREF.estrutura, ritmo: PREF.ritmo, dicas: false }),
    opcoes: c => [
      { k: 'estrutura', rotulo: 'Jogo', valores: Object.entries(PK.ESTRUTURAS).map(([k, e]) => [k, e.nome, k === 'torneio' ? 'quem quebra sai' : 'quem quebra compra']) },
      ...(c.estrutura === 'torneio' ? [{ k: 'ritmo', rotulo: 'Blinds sobem', valores: Object.entries(PK.RITMOS).map(([k, r]) => [k, r.nome, `a cada ${r.maos} mãos`]) }] : []),
      { k: 'dicas', rotulo: 'Dicas', valores: [[false, 'Sem dicas'], [true, 'Com dicas', 'a chance e o lance, para todos']] },
    ],
    ajustarConf: c => { if (!PK.ESTRUTURAS[c.estrutura]) c.estrutura = 'torneio'; if (!PK.RITMOS[c.ritmo]) c.ritmo = 'normal'; },
    lugares: () => [{ tipo: 'eu' }, { tipo: 'aberto' }, { tipo: 'bot' }, { tipo: 'bot' }, { tipo: 'vazio' }, { tipo: 'vazio' }],
    botPadrao: i => { const q = (i + 3) % ROSTOS.length, b = PREF.bots[q]; return { nome: b.nome.trim() || ROSTOS[q].nome, cor: b.cor, nivel: b.nivel }; },
    resumo: c => `${PK.ESTRUTURAS[c.estrutura].nome}${c.estrutura === 'torneio' ? ` · blinds a cada ${PK.RITMOS[c.ritmo].maos} mãos` : ' · blinds fixos'} · ${c.dicas ? 'com dicas' : 'sem dicas'}`,
    som: () => Som.vez(),
    aoComecar: comecarSala, aoRetomar: retomarSala, aoRecado: recadoDaSala, aoChegou: i => mandarEstado(kDe(i)), aoPresenca: presencaNaMesa, aoSaiu: saiuDaSala,
    aoEntrarJogo: entrarConvidado, aoConvidado: chegouDaSala, aoGente: genteDaSala, aoConexao: conexaoDaSala,
    aoSairJogo: () => { abandonar(); modoSala = null; fecharJanela(); },
    aoFim: () => { abandonar(); modoSala = null; fecharJanela(); mostrar('inicio'); },
  });

  $('#b-menu').onclick = janelaMenu;
  $('#b-comecar').onclick = novaPartida;
  $('#b-regras').onclick = () => janelaRegras();
  $('#b-como').onclick = () => janelaRegras('como');
  $('#b-numeros').onclick = janelaNumeros;

  medir();
  if (!Salao.iniciar()) mostrar('inicio');
})();
