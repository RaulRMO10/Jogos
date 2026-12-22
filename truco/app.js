// Truco (paulista ou mineiro) contra bots: a tela inicial, a mesa, as animações, o truco gritado,
// as respostas, a mão de onze (de dez no mineiro) e o placar. As regras ficam em motor.js e os bots em bots.js;
// o baralho desenhado (cartas.css, desenho.js e figuras.js) e os sons vêm da Caxeta.
'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const criarEl = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const T = Truco, B = TrucoBots;
  const nome = Desenho.nome;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const escapar = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sortear = v => v[Math.floor(Math.random() * v.length)];
  const EU = 0;

  // ---------- Guardado no navegador ----------
  const CHAVE = 'truco.partida.v1', CHAVE_PREF = 'truco.preferencias.v1', CHAVE_NUM = 'truco.numeros.v1';
  const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço: segue na memória */ } };

  // Os mesmos personagens da Caxeta.
  const ROSTOS = {
    oponente: { nome: 'Juca', cor: '#3b82f6', nivel: 'medio' },
    parceiro: { nome: 'Bia', cor: '#a855f7', nivel: 'medio' },
    oponente2: { nome: 'Dona Cida', cor: '#ec4899', nivel: 'dificil' },
  };
  const COR_EU = '#f97316';
  const PREF = Object.assign({ modo: '1x1', variante: 'paulista', baralho: 'limpo', nome: 'Você', dicas: true, som: true, rapido: false, bots: {} }, ler(CHAVE_PREF, {}));
  for (const k in ROSTOS) PREF.bots[k] = { ...ROSTOS[k], ...(PREF.bots[k] || {}) };
  if (!T.MODOS[PREF.variante]) PREF.variante = 'paulista';
  const salvarPref = () => gravar(CHAVE_PREF, PREF);
  Som.ligado = PREF.som;

  const NUM_VAZIO = { partidas: 0, vitorias: 0, modos: { '1x1': { p: 0, v: 0 }, '2x2': { p: 0, v: 0 } }, maos: 0, maosGanhas: 0, trucos: 0, trucosGanhos: 0, correram: 0, corremos: 0, maior: 0, onze: { p: 0, v: 0 }, contra: { facil: { p: 0, v: 0 }, medio: { p: 0, v: 0 }, dificil: { p: 0, v: 0 } } };
  const NUM = Object.assign(JSON.parse(JSON.stringify(NUM_VAZIO)), ler(CHAVE_NUM, {}));

  // ---------- Estado ----------
  let P = null;           // a partida (motor.js)
  let bots = [];
  let naMesa = [];        // cartas da vaza que estão na mesa: [{ j, c, coberta }]
  let destaque = null;    // { vence: j | null } enquanto mostra quem fez a vaza
  let selecionada = null; // carta escolhida na minha mão
  let cobrir = false;     // a próxima carta vai coberta
  let vezResolver = null;
  let perguntaResolver = null;
  let ocupado = false;
  let distribuindo = null; // durante a distribuição: quantas cartas cada um já tem na tela
  let viraVisivel = true;
  let geracao = 0;
  let laco = -1;
  const baloes = {};
  const CANCELADO = Symbol('cancelado');

  const M = () => P.mao;
  const vel = () => (PREF.rapido ? 0.5 : 1);
  const timeDe = i => i % 2;
  const dupla = () => P && P.n === 4;
  const quem = i => (i === EU ? 'Você' : P.jogadores[i].nome);
  const POS = () => (P.n === 2 ? ['baixo', 'topo'] : ['baixo', 'dir', 'topo', 'esq']);
  const nomeTime = t => (dupla() ? (t === 0 ? 'Nós' : 'Eles') : t === 0 ? P.jogadores[0].nome : P.jogadores[1].nome);
  const ctx = () => T.contexto(M().vira, P.baralho, P.modo);
  const R = () => T.regra(P.modo);
  const nomeAposta = v => T.nomeAposta(v, P.modo);
  const proxValor = v => T.proximoValor(v, P.modo);
  // a mão especial: de onze no paulista, de dez no mineiro
  const nomeEspecial = (modo = P.modo) => (T.regra(modo).especial === 10 ? 'Mão de dez' : 'Mão de onze');
  async function pausa(ms) { const g = geracao; await espera(ms); if (g !== geracao) throw CANCELADO; }
  async function aguardar(pr) { const g = geracao; const r = await pr; if (g !== geracao) throw CANCELADO; return r; }
  const salvar = () => { if (P) gravar(CHAVE, P); };
  const tempoPensar = () => (700 + Math.random() * 600) * vel();

  // Frases da mesa.
  const FALAS = {
    Truco: ['TRUCO!', 'Truco!', 'TRUCO, marreco!', 'Truco, ladrão!'],
    Seis: ['SEIS!', 'Seis, pato!', 'Desce seis!'],
    Nove: ['NOVE!', 'Nove, que eu quero ver!'],
    Doze: ['DOZE!', 'DOZE! Vale a mesa!'],
    aceita: ['Desce!', 'Cai dentro!', 'Manda!', 'Bora!', 'Aceito.'],
    corre: ['Corri.', 'Tô fora.', 'Pode levar.', 'Essa não.'],
    onzeJoga: ['Vamos jogar!', 'Bora jogar.'],
    onzeCorre: ['Corremos.', 'Essa a gente corre.'],
  };

  // ---------- Conselheiro (as dicas) ----------
  const conselheiro = B.criar('dificil', Math.random);
  let memoChave = '', memo = {};
  function lembrar(nomeMemo, f) {
    const m = P.mao;
    const k = `${P.numero}|${m.eventos.length}|${m.fase}`;
    if (k !== memoChave) { memoChave = k; memo = {}; }
    if (!(nomeMemo in memo)) memo[nomeMemo] = f();
    return memo[nomeMemo];
  }
  const minhaChance = () => lembrar('chance', () => conselheiro.chance(T.visao(P, EU), 260));
  const sugestao = () => lembrar('sug', () => (M().vez === EU && M().fase === 'jogar' && M().especial !== 'ferro' ? conselheiro.jogada(T.visao(P, EU)).c : null));

  // ---------- Tamanhos ----------
  let movel = false;
  function medir() {
    const vw = innerWidth, vh = innerHeight, raiz = document.documentElement.style;
    movel = vw <= 760;
    let cw, cc, cv;
    if (movel) {
      cw = Math.max(58, Math.min(92, (vw - 40) / 3.5, vh * 0.12));
      cc = Math.round(Math.min(cw * 0.78, vh * 0.085));
      cv = 16;
    } else {
      cw = Math.max(70, Math.min(132, vh * 0.17, vw * 0.09));
      cc = Math.round(Math.min(cw * 0.9, vh * 0.125));
      cv = vw < 1100 ? 22 : 28;
    }
    raiz.setProperty('--cw', Math.round(cw) + 'px');
    raiz.setProperty('--cc', cc + 'px');
    raiz.setProperty('--cv', cv + 'px');
  }
  addEventListener('resize', () => { medir(); if (P && P.mao && !$('#mesa').hidden) render(); });

  // ---------- Início ----------
  function montarInicio() {
    const capa = $('#leque-capa');
    capa.innerHTML = '';
    [['4♣', -24], ['3♥', -8], ['2♠', 8], ['A♦', 24]].forEach(([t, ang], k) => {
      const c = Desenho.carta(T.deTexto(t));
      c.style.transform = `translateX(-50%) rotate(${ang}deg)`;
      c.style.animationDelay = `${k * 0.07}s`;
      capa.append(c);
    });

    const modos = $('#modos');
    modos.innerHTML = '';
    for (const [k, nomeModo, resumo] of [['1x1', 'Mano a mano', 'Você contra um bot. Cada um com três cartas.'], ['2x2', 'Em dupla', 'Você e um parceiro bot contra uma dupla de bots.']]) {
      const b = criarEl('button', 'modo', `<b>${nomeModo}</b><small>${resumo}</small>`);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', PREF.modo === k);
      b.onclick = () => { PREF.modo = k; salvarPref(); montarInicio(); };
      modos.append(b);
    }

    const vars = $('#variantes');
    vars.innerHTML = '';
    for (const [k, r] of Object.entries(T.MODOS)) {
      const b = criarEl('button', 'modo', `<b>${r.nome}</b><small>${r.resumo}</small>`);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', PREF.variante === k);
      b.onclick = () => { PREF.variante = k; salvarPref(); montarInicio(); };
      vars.append(b);
    }

    const bar = $('#baralhos');
    bar.innerHTML = '';
    for (const [k, b0] of Object.entries(T.MODOS[PREF.variante].baralhos)) {
      const b = criarEl('button', '', `${b0.nome}<small>${b0.resumo}</small>`);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', PREF.baralho === k);
      b.onclick = () => { PREF.baralho = k; salvarPref(); montarInicio(); };
      bar.append(b);
    }

    const lista = $('#jogadores');
    lista.innerHTML = '';
    const papeis = PREF.modo === '1x1' ? [['oponente', 'Adversário', 'deles']] : [['parceiro', 'Seu parceiro', 'nosso'], ['oponente', 'Adversário', 'deles'], ['oponente2', 'Adversário', 'deles']];
    $('#rot-jogadores').textContent = PREF.modo === '1x1' ? 'Contra' : 'Na mesa';
    papeis.forEach(([k, papel, cls], idx) => {
      const a = PREF.bots[k];
      const linha = criarEl('div', 'adversario');
      linha.style.animationDelay = `${idx * 0.04}s`;
      const rot = criarEl('span', 'papel ' + cls, papel);
      const av = criarEl('span', 'avatar p', escapar(a.nome.trim()[0]?.toUpperCase() || '?'));
      av.style.setProperty('--cor', a.cor);
      const ent = criarEl('input', 'entrada');
      ent.value = a.nome; ent.maxLength = 14; ent.setAttribute('aria-label', papel);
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
      linha.append(rot, av, ent, seg);
      ent.style.gridColumn = '2'; seg.style.gridColumn = '3'; seg.style.gridRow = '1 / span 2'; ent.style.gridRow = '2';
      lista.append(linha);
    });

    const meu = $('#meu-nome');
    meu.value = PREF.nome;
    meu.oninput = () => { PREF.nome = meu.value; salvarPref(); };
    const dicas = $('#dicas');
    dicas.checked = PREF.dicas;
    dicas.onchange = () => { PREF.dicas = dicas.checked; salvarPref(); };

    const cont = $('#continuar');
    cont.innerHTML = '';
    const salva = ler(CHAVE, null);
    if (salva && salva.campeao === null && salva.mao && salva.versao === 1) {
      const nt = t => (salva.n === 4 ? (t === 0 ? 'Nós' : 'Eles') : salva.jogadores[t].nome);
      const box = criarEl('div', 'continuar', `<p><b>Partida em andamento</b> · ${T.regra(salva.modo).nome.toLowerCase()}, ${salva.n === 4 ? 'em dupla' : 'mano a mano'}, mão ${salva.numero}.<br>${escapar(nt(0))} <b>${salva.pontos[0]}</b> × <b>${salva.pontos[1]}</b> ${escapar(nt(1))}.</p>`);
      const linha = criarEl('div', 'linha-botoes');
      const b1 = criarEl('button', 'botao botao-ouro', 'Continuar partida');
      b1.onclick = () => continuar(salva);
      const b2 = criarEl('button', 'botao botao-fantasma', 'Abandonar');
      b2.onclick = () => { localStorage.removeItem(CHAVE); montarInicio(); };
      linha.append(b1, b2);
      box.append(linha);
      cont.append(box);
    }
  }

  function mostrar(tela) {
    $('#inicio').hidden = tela !== 'inicio';
    $('#mesa').hidden = tela !== 'mesa';
    $('#topo-info').innerHTML = '';
    if (tela === 'inicio') { document.title = 'Truco'; montarInicio(); }
  }

  // ---------- Começar e continuar ----------
  function novaPartida() {
    abandonar();
    const eu = { nome: PREF.nome.trim() || 'Você', humano: true, cor: COR_EU };
    const bot = k => ({ nome: PREF.bots[k].nome.trim() || ROSTOS[k].nome, cor: PREF.bots[k].cor, nivel: PREF.bots[k].nivel });
    const jogadores = PREF.modo === '1x1' ? [eu, bot('oponente')] : [eu, bot('oponente'), bot('parceiro'), bot('oponente2')];
    P = T.criar({ jogadores, baralho: PREF.baralho, modo: PREF.variante });
    P.dicas = PREF.dicas;
    bots = P.jogadores.map(j => (j.humano ? null : B.criar(j.nivel)));
    naMesa = [];
    salvar();
    mostrar('mesa');
    medir();
    jogar();
  }

  function continuar(salva) {
    abandonar();
    P = salva;
    bots = P.jogadores.map(j => (j.humano ? null : B.criar(j.nivel)));
    naMesa = P.mao && P.mao.fase !== 'fim' ? P.mao.jogadas[P.mao.vaza].map(x => ({ ...x })) : [];
    mostrar('mesa');
    medir();
    render();
    jogar();
  }

  function abandonar() {
    geracao++;
    if (vezResolver) { const r = vezResolver; vezResolver = null; r(null); }
    if (perguntaResolver) { const r = perguntaResolver; perguntaResolver = null; r(null); }
    $('#pergunta').hidden = true;
    $('#faixa').hidden = true;
    $('#grito').innerHTML = '';
    $('#voos').innerHTML = '';
    for (const k in baloes) delete baloes[k];
    distribuindo = null; viraVisivel = true; destaque = null; selecionada = null; cobrir = false; ocupado = false;
    P = null;
  }

  // ---------- O laço da partida ----------
  async function jogar() {
    if (laco === geracao) return;
    const minha = (laco = geracao);
    try {
      while (P) {
        if (!P.mao) { await iniciarMao(); continue; }
        const m = M();
        if (m.fase === 'fim') {
          await fimDeMao();
          if (P.campeao !== null) { await fimDePartida(); break; }
          await iniciarMao();
          continue;
        }
        if (m.fase === 'onze') await faseOnze();
        else if (m.fase === 'aposta') await faseAposta();
        else if (m.vez === EU) await vezHumano();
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
    // os bots aprendem com o que ficou à vista na mão que acabou (quem blefou, quem correu)
    if (P.mao && P.mao.fase === 'fim') bots.forEach((b, j) => b && b.aprender(T.visao(P, j)));
    T.novaMao(P);
    bots.forEach(b => b && b.novaMao());
    naMesa = []; selecionada = null; cobrir = false; destaque = null;
    for (const k in baloes) delete baloes[k];
    salvar();
    await distribuir();
    const m = M();
    if (m.especial === 'ferro') await gritar(null, 'Mão de ferro', 'Todo mundo no escuro: ninguém vê as próprias cartas', true);
    else if (m.especial === 'onze') await gritar(null, nomeEspecial(), `${m.timeOnze === 0 ? (dupla() ? 'Vocês têm' : 'Você tem') : `${dupla() ? 'Eles têm' : escapar(P.jogadores[1].nome) + ' tem'}`} ${R().especial} pontos`, true);
    // o parceiro bot faz o sinal da carta mais forte dele
    if (dupla() && m.especial !== 'ferro') {
      const s = B.sinal(m.maos[2], ctx());
      const txt = s.tipo === 'manilha' ? `Sinal: tenho <b>${s.nome}</b>` : s.tipo === 'alta' ? `Sinal: tenho um <b>${s.nome}</b>` : 'Sinal: <b>tô fraco</b>';
      balao(2, txt, 'sinal', 3800 * vel());
    }
  }

  // ---------- Distribuição ----------
  async function distribuir() {
    const m = M();
    distribuindo = Array(P.n).fill(0);
    viraVisivel = false;
    render();
    Som.embaralha();
    await pausa(900 * vel());
    const monte = document.querySelector('.monte-vira .monte');
    const de = monte ? monte.getBoundingClientRect() : $('#feltro').getBoundingClientRect();
    const voos = [];
    m.entrega.forEach((j, k) => {
      voos.push(espera(k * 70 * vel()).then(async () => {
        distribuindo[j]++;
        const para = rectDestino(j, distribuindo[j] - 1);
        Som.desliza();
        distribuindo[j]--;
        const v = await voar({ de, para, carta: null, dur: 300 * vel(), rot0: 90, rot1: 0 });
        distribuindo[j]++;
        render();
        v.remove();
      }));
    });
    await aguardar(Promise.all(voos));
    distribuindo = null;
    // vira a vira
    const box = document.querySelector('.monte-vira .vira');
    if (box) {
      const r = box.getBoundingClientRect();
      Som.vira();
      const v = await aguardar(voar({ de: r, para: r, carta: m.vira, virar: true, dur: 420 * vel() }));
      viraVisivel = true;
      render();
      v.remove();
    } else { viraVisivel = true; render(); }
    // as minhas cartas aparecem
    document.querySelectorAll('#mao .carta').forEach((c, k) => { c.animate([{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(0)' }], { duration: 260, delay: k * 60, easing: 'ease-out', fill: 'backwards' }); });
    await pausa(300 * vel());
  }

  // Onde a k-ésima carta de `j` fica (para a distribuição).
  function rectDestino(j, k) {
    if (j === EU) {
      const cs = document.querySelectorAll('#mao .carta');
      return (cs[k] || cs[cs.length - 1] || $('#mao')).getBoundingClientRect();
    }
    const fan = document.querySelector(`.lugar[data-i="${j}"] .leque-verso`);
    if (!fan) return $(`.lugar[data-i="${j}"]`).getBoundingClientRect();
    const cs = fan.querySelectorAll('.carta');
    return (cs[k] || cs[cs.length - 1] || fan).getBoundingClientRect();
  }

  // ---------- Animações ----------
  function voar({ de, para, carta = null, virar = false, paraBaixo = false, dur = 380, rot0 = 0, rot1 = 0, atraso = 0 }) {
    const w = para.width, h = para.height;
    const v = criarEl('div', 'voo');
    v.style.width = w + 'px'; v.style.height = h + 'px';
    const mk = c => { const e = c === null ? Desenho.verso() : Desenho.carta(c); e.style.setProperty('--w', w + 'px'); if (c !== null && P && P.mao && T.ehManilha(c, ctx())) e.classList.add('manilha'); return e; };
    if (virar || paraBaixo) {
      const f = criarEl('div', 'face'), b = criarEl('div', 'costas');
      f.append(mk(carta)); b.append(mk(null));
      v.append(f, b);
    } else v.append(mk(carta));
    const pos = (r, s, rot, ry) => `translate(${r.left + r.width / 2 - w / 2}px, ${r.top + r.height / 2 - h / 2}px) perspective(900px) rotateY(${ry}deg) rotate(${rot}deg) scale(${s})`;
    const ry0 = virar ? 180 : 0, ry1 = paraBaixo ? 180 : 0;
    v.style.transform = pos(de, de.width / w, rot0, ry0);
    $('#voos').append(v);
    const anim = v.animate([{ transform: pos(de, de.width / w, rot0, ry0) }, { transform: pos(para, 1, rot1, ry1) }],
      { duration: dur, delay: atraso, easing: 'cubic-bezier(.22,.7,.3,1)', fill: 'both' });
    return anim.finished.then(() => v, () => v);
  }

  const rectSlot = j => document.querySelector(`.slot[data-pos="${POS()[j]}"]`).getBoundingClientRect();

  // Joga a carta (com o voo da mão até a mesa) e trata a vaza, se fechou.
  async function jogarCarta(i, c, coberta) {
    let de;
    if (i === EU) {
      const el = document.querySelector(`#mao .carta[data-c="${c}"]`);
      de = (el || $('#mao')).getBoundingClientRect();
    } else de = rectDestino(i, Math.max(0, M().maos[i].length - 1));
    const para = rectSlot(i);
    Som.desliza();
    let carta = c, virar = false, paraBaixo = false;
    if (i === EU) { paraBaixo = coberta; if (M().especial === 'ferro') { virar = true; } }
    else if (coberta) carta = null;
    else virar = true;
    const voo = voar({ de, para, carta, virar, paraBaixo, dur: 360 * vel(), rot0: i === EU ? 0 : 8 });
    // a carta sai da mão já
    const r = T.jogar(P, i, c, coberta);
    if (!r) { (await voo).remove(); render(); return null; }
    selecionada = null; cobrir = false;
    salvar();
    renderMao(); renderLugares();
    const v = await aguardar(voo);
    naMesa.push({ j: i, c, coberta: !!coberta });
    Som.pousa();
    render();
    v.remove();
    if (r.vaza) await fecharVaza(r);
    return r;
  }

  async function fecharVaza(r) {
    destaque = { vence: r.vaza.j };
    render();
    if (r.vaza.time === -1) { Som.tique(); avisar('<span class="forte">Empatou</span> a vaza (cangou).', 1600 * vel()); }
    else if (r.vaza.time === 0) Som.premio();
    else Som.erro();
    await pausa(1150 * vel());
    if (r.fim) return; // as cartas ficam na mesa até o fim da mão
    await recolher(r.vaza.j);
  }

  // As cartas da vaza vão para o monte de quem fez (ou somem no empate).
  async function recolher(j) {
    const els = [...document.querySelectorAll('#slots .carta')];
    const alvo = j === null || j === undefined ? $('#feltro').getBoundingClientRect() : (j === EU ? $('#eu') : document.querySelector(`.lugar[data-i="${j}"]`)).getBoundingClientRect();
    const peq = { left: alvo.left + alvo.width / 2 - 12, top: alvo.top + alvo.height / 2 - 17, width: 24, height: 34 };
    const voos = els.map((el, k) => {
      const de = el.getBoundingClientRect();
      const nm = naMesa[k];
      el.style.visibility = 'hidden';
      return voar({ de, para: peq, carta: nm && !nm.coberta ? nm.c : null, dur: 340 * vel(), atraso: k * 40 });
    });
    naMesa = []; destaque = null;
    const vs = await aguardar(Promise.all(voos));
    vs.forEach(v => v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).finished.then(() => v.remove()));
    render();
  }

  // TRUCO! no meio da mesa, com o balão em quem gritou.
  async function gritar(i, texto, sub = '', calmo = false) {
    const g = $('#grito');
    g.innerHTML = '';
    const el = criarEl('div', 'g' + (calmo ? ' calmo' : ''), `${escapar(texto)}${sub ? `<small>${sub}</small>` : ''}`);
    g.append(el);
    if (!calmo) {
      Som.bate();
      Som.ficha(0.15);
      const mesa = $('#mesa');
      mesa.classList.remove('treme'); void mesa.offsetWidth; mesa.classList.add('treme');
    } else Som.vez();
    await pausa(1250 * vel());
    g.innerHTML = '';
    $('#mesa').classList.remove('treme');
  }

  // ---------- Balões ----------
  function balao(i, html, tipo = '', ms = 1800) {
    baloes[i] = { html, tipo, ate: html === 'pensando' || !html ? Infinity : Date.now() + ms };
    renderBaloes();
    if (html && html !== 'pensando') setTimeout(() => { if (baloes[i] && Date.now() >= baloes[i].ate) { delete baloes[i]; if (P) renderBaloes(); } }, ms + 30);
  }

  // ---------- A minha vez ----------
  async function vezHumano() {
    const m = M();
    selecionada = null;
    Som.vez();
    while (true) {
      const pr = new Promise(r => { vezResolver = r; });
      render();
      const acao = await aguardar(pr);
      vezResolver = null;
      if (!acao) return;
      if (acao.tipo === 'truco') {
        if (!T.pedir(P, EU)) continue;
        salvar();
        NUM.trucos++; gravar(CHAVE_NUM, NUM);
        render();
        await gritar(EU, `${nomeAposta(m.aposta.valor)}!`, 'Você pediu');
        return;
      }
      if (acao.tipo === 'jogar') {
        ocupado = true;
        try { await jogarCarta(EU, acao.c, acao.coberta); } finally { ocupado = false; }
        return;
      }
    }
  }

  function minhaVez() { return P && P.mao && M().fase === 'jogar' && M().vez === EU && vezResolver && !ocupado; }

  function tocarCarta(c) {
    if (!minhaVez()) return;
    if (selecionada === c) { vezResolver({ tipo: 'jogar', c, coberta: cobrir }); return; }
    selecionada = c;
    Som.tique();
    renderMao();
    renderAviso();
  }

  // ---------- A vez de um bot ----------
  async function vezBot(i) {
    const m = M();
    balao(i, 'pensando');
    render();
    await pausa(tempoPensar());
    const v = T.visao(P, i);
    if (T.podePedir(P, i) && bots[i].pedeTruco(v)) {
      T.pedir(P, i);
      salvar();
      balao(i, sortear(FALAS[nomeAposta(m.aposta.valor)]), 'grita', 1600 * vel());
      render();
      await gritar(i, `${nomeAposta(m.aposta.valor)}!`, `${escapar(quem(i))} pediu`);
      return;
    }
    let jog;
    if (m.especial === 'ferro') { jog = { c: sortear(m.maos[i]), coberta: false }; }
    else jog = bots[i].jogada(v);
    delete baloes[i];
    ocupado = true;
    try { await jogarCarta(i, jog.c, jog.coberta); } finally { ocupado = false; }
  }

  // ---------- Truco pedido: a resposta ----------
  const timeJogadores = t => P.jogadores.map((_, j) => j).filter(j => timeDe(j) === t);
  // quem responde pelo time: o primeiro dele depois de quem pediu
  function falante(t, depoisDe) {
    for (let k = 1; k <= P.n; k++) { const j = (depoisDe + k) % P.n; if (timeDe(j) === t) return j; }
    return null;
  }

  async function faseAposta() {
    const m = M(), ap = m.aposta;
    const t = 1 - ap.time;
    if (t === 0) {
      // o meu time responde: eu decido (com o conselho do parceiro, na dupla)
      const r = await perguntarAposta();
      if (!r) return;
      await aplicarResposta(EU, r);
      return;
    }
    const f = falante(t, ap.de);
    balao(f, 'pensando');
    render();
    await pausa(tempoPensar() * 1.2);
    const rs = timeJogadores(t).map(j => bots[j].responde(T.visao(P, j)));
    const r = rs.includes('aumenta') ? 'aumenta' : rs.includes('aceita') ? 'aceita' : 'corre';
    await aplicarResposta(f, r);
  }

  async function aplicarResposta(i, r) {
    const m = M(), ap = { ...m.aposta };
    if (!T.responder(P, i, r)) return;
    salvar();
    if (r === 'aceita') {
      if (i === EU) balao(EU, 'Desce!', '', 1400 * vel()); else balao(i, sortear(FALAS.aceita), '', 1600 * vel());
      Som.ficha(); Som.ficha(0.08);
      render();
      await pausa(900 * vel());
    } else if (r === 'corre') {
      if (i === EU) balao(EU, 'Corri.', '', 1400 * vel()); else balao(i, sortear(FALAS.corre), '', 1600 * vel());
      if (ap.time === 0) { NUM.correram++; } else NUM.corremos++;
      gravar(CHAVE_NUM, NUM);
      render();
      await pausa(1000 * vel());
    } else {
      const novo = m.aposta.valor;
      if (i !== EU) balao(i, sortear(FALAS[nomeAposta(novo)]), 'grita', 1600 * vel());
      render();
      await gritar(i, `${nomeAposta(novo)}!`, `${escapar(quem(i))} aumentou`);
    }
  }

  function perguntarAposta() {
    const m = M(), ap = m.aposta;
    const atual = m.valor, novo = ap.valor, maior = proxValor(novo);
    const box = $('#pergunta');
    const chamador = quem(ap.de);
    const corre = `${nomeTime(ap.time)} ${dupla() ? 'marcam' : 'marca'} ${atual}`;
    let conselho = '';
    if (dupla()) {
      const r = bots[2].responde(T.visao(P, 2));
      const fala = r === 'aumenta' ? `pede ${nomeAposta(maior) ? nomeAposta(maior).toLowerCase() : 'mais'}!` : r === 'aceita' ? 'aceita!' : 'corre.';
      conselho = `<p>${escapar(P.jogadores[2].nome)}, seu parceiro: <b>${fala}</b></p>`;
    }
    let dica = '';
    if (P.dicas) {
      const c = Math.round(minhaChance() * 100);
      dica = `<span class="dica-chance">Sua chance na mão: <b>${c}%</b></span>`;
    }
    box.innerHTML = `<h3>${escapar(chamador)} pediu <span class="vermelho">${nomeAposta(novo).toUpperCase()}!</span></h3>
      <p>Aceitando, a mão vale <b>${novo}</b>. Correndo, ${escapar(corre)}.</p>${conselho}${dica}
      <div class="botoes"><button class="botao botao-fantasma" data-r="corre">Correr</button><button class="botao botao-ouro" data-r="aceita">Aceitar</button>${maior ? `<button class="botao botao-truco" data-r="aumenta">${nomeAposta(maior)}!</button>` : ''}</div>`;
    box.hidden = false;
    Som.vez();
    return aguardar(new Promise(resolve => {
      perguntaResolver = resolve;
      box.querySelectorAll('[data-r]').forEach(b => { b.onclick = () => { box.hidden = true; perguntaResolver = null; resolve(b.dataset.r); }; });
      box.querySelector('[data-r="aceita"]').focus();
    }));
  }

  // ---------- Mão de onze (de dez no mineiro) ----------
  async function faseOnze() {
    const m = M();
    if (m.timeOnze === 0) {
      const joga = await perguntarOnze();
      if (joga === null) return;
      T.decidirOnze(P, joga);
      salvar();
      balao(EU, joga ? 'Vamos jogar!' : 'Corremos.', '', 1500 * vel());
      if (joga) NUM.onze.p++;
      gravar(CHAVE_NUM, NUM);
      render();
      await pausa(900 * vel());
      return;
    }
    const f = falante(1, P.dealer);
    balao(f, 'pensando');
    render();
    await pausa(tempoPensar() * 1.3);
    const joga = timeJogadores(1).some(j => bots[j].onze(T.visao(P, j)));
    T.decidirOnze(P, joga);
    salvar();
    balao(f, sortear(joga ? FALAS.onzeJoga : FALAS.onzeCorre), '', 1800 * vel());
    render();
    await pausa(1000 * vel());
  }

  function perguntarOnze() {
    const m = M();
    const box = $('#pergunta');
    let parceiro = '';
    if (dupla()) parceiro = `<p>As cartas de ${escapar(P.jogadores[2].nome)}:</p><div class="cartas-parceiro"></div>`;
    let dica = '';
    if (P.dicas) dica = `<span class="dica-chance">Chance da dupla na mão: <b>${Math.round(minhaChance() * 100)}%</b></span>`;
    const eles = P.pontos[1];
    const r = R(), corre = r.apostas[0];
    box.innerHTML = `<h3>${nomeEspecial()}</h3><p>${dupla() ? 'Vocês têm' : 'Você tem'} ${r.especial}. Jogando, a mão vale <b>${r.valorEspecial}</b> e não tem truco. Correndo, ${escapar(nomeTime(1))} ${dupla() ? 'marcam' : 'marca'} <b>${corre}</b>${eles + corre >= 12 ? ' e ganha a partida' : ''}.</p>${parceiro}${dica}
      <div class="botoes"><button class="botao botao-fantasma" data-r="0">Correr</button><button class="botao botao-ouro" data-r="1">Jogar</button></div>`;
    if (dupla()) {
      const lugar = box.querySelector('.cartas-parceiro');
      m.maos[2].slice().sort((a, b) => ctx().forca[a] - ctx().forca[b]).forEach(c => { const e = Desenho.carta(c); if (T.ehManilha(c, ctx())) e.classList.add('manilha'); lugar.append(e); });
    }
    box.hidden = false;
    return aguardar(new Promise(resolve => {
      perguntaResolver = resolve;
      box.querySelectorAll('[data-r]').forEach(b => { b.onclick = () => { box.hidden = true; perguntaResolver = null; resolve(b.dataset.r === '1'); }; });
    }));
  }

  // ---------- Fim da mão ----------
  async function fimDeMao() {
    const m = M(), res = m.resultado;
    if (!m.contado) {
      m.contado = true;
      NUM.maos++;
      if (res.time === 0) { NUM.maosGanhas++; NUM.maior = Math.max(NUM.maior, res.pontos); }
      if (res.time === 0 && m.eventos.some(e => (e.tipo === 'pediu' || e.tipo === 'aumentou') && e.j === EU)) NUM.trucosGanhos++;
      if (m.especial === 'onze' && m.timeOnze === 0 && res.motivo !== 'onze-correu' && res.time === 0) NUM.onze.v++;
      gravar(CHAVE_NUM, NUM);
      salvar();
    }
    let titulo, cls, sub = '';
    const nos = res.time === 0;
    const plural = dupla();
    if (res.motivo === 'empate') { titulo = 'Empatou tudo'; cls = ''; sub = 'As três vazas empataram: ninguém marca.'; }
    else if (res.motivo === 'correu') {
      cls = nos ? 'nos' : 'eles';
      titulo = nos ? `${plural ? 'Eles correram' : escapar(P.jogadores[1].nome) + ' correu'}` : `${plural ? 'Vocês correram' : 'Você correu'}`;
      sub = `${escapar(nomeTime(res.time))} ${plural ? 'marcam' : 'marca'} ${res.pontos}.`;
    } else if (res.motivo === 'onze-correu') {
      cls = nos ? 'nos' : 'eles';
      titulo = `Correram da ${nomeEspecial().toLowerCase()}`;
      sub = `${escapar(nomeTime(res.time))} ${plural ? 'marcam' : 'marca'} ${res.pontos}.`;
    } else {
      cls = nos ? 'nos' : 'eles';
      titulo = nos ? (plural ? 'Nós levamos!' : 'Você levou!') : `${plural ? 'Eles levaram' : escapar(P.jogadores[1].nome) + ' levou'}`;
      sub = `+${res.pontos} ${res.pontos === 1 ? 'ponto' : 'pontos'}${m.especial === 'ferro' ? ' na mão de ferro' : ''}.`;
    }
    const fx = $('#faixa');
    fx.innerHTML = `<h3 class="${cls}">${titulo}</h3><p>${sub}</p>`;
    fx.hidden = false;
    if (res.pontos) for (let k = 0; k < Math.min(res.pontos, 6); k++) Som.ficha(k * 0.09);
    if (nos && res.pontos) Som.premio(0.1);
    render(true);
    await pausa(1900 * vel());
    fx.hidden = true;
    if (naMesa.length) await recolher(null);
  }

  // ---------- Fim da partida ----------
  async function fimDePartida() {
    const venci = P.campeao === 0;
    if (!P.contado) {
      P.contado = true;
      NUM.partidas++;
      NUM.modos[P.n === 4 ? '2x2' : '1x1'].p++;
      if (venci) { NUM.vitorias++; NUM.modos[P.n === 4 ? '2x2' : '1x1'].v++; }
      const niveis = P.jogadores.filter((j, i) => i % 2 === 1).map(j => j.nivel);
      const forte = niveis.includes('dificil') ? 'dificil' : niveis.includes('medio') ? 'medio' : 'facil';
      NUM.contra[forte].p++;
      if (venci) NUM.contra[forte].v++;
      gravar(CHAVE_NUM, NUM);
    }
    localStorage.removeItem(CHAVE);
    if (venci) { Som.vitoria(); confete(); } else Som.perdeu();
    const plural = dupla();
    const titulo = venci ? (plural ? 'Vocês <span class="ouro">venceram</span>!' : 'Você <span class="ouro">venceu</span>!') : (plural ? 'Eles venceram' : `${escapar(P.jogadores[1].nome)} venceu`);
    const lado = t => `<div class="lado ${t === 0 ? 'nos' : 'eles'}${P.campeao === t ? ' venceu' : ''}"><span class="nome-time">${escapar(nomeTime(t))}</span><span class="pts">${P.pontos[t]}</span><small>${t === 0 ? (plural ? `você e ${escapar(P.jogadores[2].nome)}` : 'você') : plural ? `${escapar(P.jogadores[1].nome)} e ${escapar(P.jogadores[3].nome)}` : B.PERFIS[P.jogadores[1].nivel].nome.toLowerCase()}</small></div>`;
    const maos = P.historico.length, minhas = P.historico.filter(h => h.time === 0).length;
    const pedidos = P.historico.reduce((a, h) => a + h.pediu.filter(j => j === EU).length, 0);
    const j = abrirJanela(`<h2 class="titulo-fim">${titulo}</h2><p class="sub">${maos} mãos, ${minhas} para ${plural ? 'vocês' : 'você'}. Você pediu ou aumentou o truco ${pedidos} ${pedidos === 1 ? 'vez' : 'vezes'}.</p>
      <div class="placar-final">${lado(0)}<span class="x">×</span>${lado(1)}</div>
      <div class="rodape"><button class="botao botao-fantasma" data-a="mudar">Mudar a mesa</button><button class="botao botao-ouro" data-a="denovo">Jogar de novo</button></div>`, { fechar: false });
    await aguardar(new Promise(resolve => {
      j.querySelector('[data-a="denovo"]').onclick = () => { fecharJanela(); resolve(); novaPartida(); };
      j.querySelector('[data-a="mudar"]').onclick = () => { fecharJanela(); resolve(); abandonar(); mostrar('inicio'); };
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

  // ---------- Desenho da mesa ----------
  function render(fim = false) {
    if (!P || !P.mao) return;
    renderTopo();
    renderPlacar(fim);
    renderVira();
    renderLugares();
    renderSlots();
    renderEu();
    renderMao();
    renderAcoes();
    renderAviso();
  }

  function renderTopo() {
    document.title = `Truco · ${P.pontos[0]} × ${P.pontos[1]}`;
    $('#topo-info').innerHTML = `<span>Mão <b>${P.numero}</b> · ${R().nome.toLowerCase()} · ${dupla() ? 'em dupla' : 'mano a mano'}</span>`;
  }

  let placarAntes = null;
  function renderPlacar() {
    const m = M();
    const box = $('#placar');
    const time = t => `<div class="placar-time ${t === 0 ? 'nos' : 'eles'}"><span class="nome-time">${escapar(nomeTime(t))}</span><span class="pts${placarAntes && placarAntes[t] !== P.pontos[t] ? ' subiu' : ''}">${P.pontos[t]}</span><span class="tentos">${Array.from({ length: 12 }, (_, k) => `<i class="tento${k < P.pontos[t] ? ' cheio' : ''}"></i>`).join('')}</span></div>`;
    const aposta = m.especial ? null : nomeAposta(m.valor);
    const vazas = [0, 1, 2].map(k => {
      const r = m.resultados[k];
      const cls = r === undefined ? (k === m.vaza && m.fase !== 'fim' ? ' agora' : '') : r === -1 ? ' empate' : r === 0 ? ' nos' : ' eles';
      return `<span class="vaza${cls}" title="${k + 1}ª vaza">${r === -1 ? '=' : k + 1}</span>`;
    }).join('');
    const esp = m.especial === 'onze' ? `<div class="especial">${nomeEspecial()}</div>` : m.especial === 'ferro' ? '<div class="especial">Mão de ferro</div>' : '';
    const html = `${time(0)}${time(1)}<div class="placar-rodape"><span class="vale${m.valor > R().apostas[0] ? ' alto' : ''}">Vale <b>${m.valor}</b>${aposta ? `<span class="nome-aposta">${aposta}</span>` : ''}</span><span class="vazas">${vazas}</span></div>${esp}`;
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
    placarAntes = P.pontos.slice();
  }

  function renderVira() {
    const m = M(), box = $('#vira-box'), c = ctx();
    const k = `${m.numero}|${viraVisivel}|${m.vira}|${P.modo}`;
    if (box.dataset.k === k) return;
    box.dataset.k = k;
    box.innerHTML = '';
    const mv = criarEl('div', 'monte-vira');
    if (!R().vira) {
      // mineiro: sem vira, as manilhas são sempre as mesmas
      mv.classList.add('sem-vira');
      mv.append(Desenho.verso({ classe: 'monte' }));
      box.append(mv);
      box.append(criarEl('div', '', '<div class="rot">Manilhas</div><div class="manilha-nome">Fixas</div>'));
      const ms = criarEl('div', 'manilhas fixas');
      for (const n of [2, 1, 0, 3]) {
        const cm = c.manilhas[n];
        ms.append(criarEl('span', 'm', `<b>${T.VALORES[T.valorDe(cm) - 1]}</b>${Desenho.comNaipes(T.NAIPES[n])}<span>${R().manilhas[n]}</span>`));
      }
      box.append(ms);
      return;
    }
    const vira = viraVisivel ? Desenho.carta(m.vira) : Desenho.verso();
    vira.classList.add('vira');
    if (!viraVisivel) vira.style.visibility = 'hidden';
    const monte = Desenho.verso({ classe: 'monte' });
    mv.append(vira, monte);
    box.append(mv);
    const nomeVal = T.VALORES[c.manilha - 1];
    const info = criarEl('div', '', `<div class="rot">Manilha</div><div class="manilha-nome">${viraVisivel ? nomeVal : '?'}</div>`);
    const ms = criarEl('div', 'manilhas');
    if (viraVisivel) for (const n of [2, 1, 0, 3]) ms.append(criarEl('span', 'm', `${Desenho.comNaipes(T.NAIPES[n])}<span>${R().manilhas[n]}</span>`));
    box.append(info, ms);
  }

  function renderLugares() {
    const box = $('#lugares');
    const m = M();
    const pos = POS();
    for (let i = 1; i < P.n; i++) {
      let el = box.querySelector(`.lugar[data-i="${i}"]`);
      if (!el) {
        el = criarEl('div', 'lugar');
        el.dataset.i = i;
        box.append(el);
      }
      el.dataset.pos = pos[i];
      const j = P.jogadores[i];
      const parceiro = timeDe(i) === 0;
      el.classList.toggle('parceiro', parceiro);
      el.classList.toggle('da-vez', (m.fase === 'jogar' && m.vez === i) || (m.fase === 'aposta' && baloes[i]?.html === 'pensando'));
      const qtd = distribuindo ? distribuindo[i] : m.maos[i].length;
      const tag = parceiro ? '<small class="nos">Parceiro</small>' : `<small class="eles">${B.PERFIS[j.nivel].nome}</small>`;
      const k = `${j.nome}|${qtd}|${P.dealer === i}|${tag}`;
      if (el.dataset.k !== k) {
        el.dataset.k = k;
        el.innerHTML = `${P.dealer === i ? '<span class="selo">Deu</span>' : ''}<div class="leque-verso"></div><div class="quem"><span class="avatar p" style="--cor:${j.cor}">${escapar(j.nome.trim()[0]?.toUpperCase() || '?')}</span><span class="quem-nome"><b>${escapar(j.nome)}</b>${tag}</span></div>`;
        const fan = el.querySelector('.leque-verso');
        for (let q = 0; q < qtd; q++) fan.append(Desenho.verso({ pequena: true }));
      }
    }
    renderBaloes();
  }

  function renderBaloes() {
    if (!P) return;
    for (let i = 0; i < P.n; i++) {
      const alvo = i === EU ? $('#eu') : document.querySelector(`.lugar[data-i="${i}"]`);
      if (!alvo) continue;
      let b = alvo.querySelector('.balao');
      const st = baloes[i];
      const vivo = st && Date.now() < st.ate;
      if (!vivo) { if (b) b.remove(); continue; }
      const html = st.html === 'pensando' ? '<span class="pensando"><i></i><i></i><i></i></span>' : st.html;
      if (!b) { b = criarEl('div', 'balao'); alvo.append(b); }
      b.className = 'balao' + (st.tipo ? ' ' + st.tipo : '');
      if (b.dataset.html !== html) { b.innerHTML = html; b.dataset.html = html; }
    }
  }

  function renderSlots() {
    const box = $('#slots');
    const pos = POS();
    const k = JSON.stringify([naMesa, destaque, P.n]);
    if (box.dataset.k === k) return;
    box.dataset.k = k;
    box.innerHTML = '';
    const c = ctx();
    for (let i = 0; i < P.n; i++) {
      const s = criarEl('div', 'slot');
      s.dataset.pos = pos[i];
      const x = naMesa.find(y => y.j === i);
      if (x) {
        const e = x.coberta ? Desenho.verso() : Desenho.carta(x.c);
        if (!x.coberta && T.ehManilha(x.c, c)) e.classList.add('manilha');
        if (destaque) e.classList.add(destaque.vence === i ? 'vence' : 'perde');
        s.append(e);
      }
      box.append(s);
    }
  }

  function renderEu() {
    const box = $('#eu'), m = M();
    const eu = P.jogadores[EU];
    box.classList.toggle('da-vez', m.fase === 'jogar' && m.vez === EU);
    let chance = '';
    if (P.dicas && m.fase !== 'fim' && !distribuindo && m.especial !== 'ferro') chance = `<span class="chance">chance<b>${Math.round(minhaChance() * 100)}%</b></span>`;
    const html = `${P.dealer === EU ? '<span class="selo">Deu</span>' : ''}<span class="avatar" style="--cor:${eu.cor}">${escapar(eu.nome.trim()[0]?.toUpperCase() || 'V')}</span><span class="quem-nome"><b>${escapar(eu.nome)}</b><small>${dupla() ? 'Nós' : 'Você'}</small></span>${chance}`;
    const atual = box.querySelector(':scope > .balao');
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; if (atual) box.append(atual); }
    renderBaloes();
  }

  function renderMao() {
    const box = $('#mao'), m = M(), c = ctx();
    const ferro = m.especial === 'ferro';
    const pode = !!minhaVez();
    box.classList.toggle('pode', pode);
    const cartas = distribuindo ? m.maos[EU].slice(0, distribuindo[EU]) : m.maos[EU].slice();
    if (!ferro) cartas.sort((a, b) => c.forca[a] - c.forca[b]);
    const sug = pode && P.dicas && !ferro ? sugestao() : null;
    const k = JSON.stringify([cartas, selecionada, sug, cobrir, pode, ferro, !!distribuindo, m.numero]);
    if (box.dataset.k === k) return;
    box.dataset.k = k;
    box.innerHTML = '';
    cartas.forEach(x => {
      const e = ferro || distribuindo ? Desenho.verso() : Desenho.carta(x);
      e.dataset.c = x;
      if (!ferro && !distribuindo && T.ehManilha(x, c)) { e.classList.add('manilha'); e.insertAdjacentHTML('beforeend', '<span class="carta-estrela manilha-estrela" aria-hidden="true">★</span>'); e.setAttribute('aria-label', e.getAttribute('aria-label') + ', manilha'); }
      if (selecionada === x) e.classList.add('escolhida');
      if (selecionada === x && cobrir) e.classList.add('cobrir');
      if (sug === x && selecionada !== x) e.classList.add('sugerida');
      e.tabIndex = pode ? 0 : -1;
      e.setAttribute('role', 'button');
      ligarCarta(e, x);
      box.append(e);
    });
    if (distribuindo) for (let q = cartas.length; q < 3; q++) { const f = Desenho.verso(); f.style.visibility = 'hidden'; box.append(f); }
  }

  function renderAcoes() {
    const m = M();
    const bt = $('#b-truco'), bc = $('#b-coberta');
    const prox = proxValor(m.valor);
    bt.textContent = prox && !m.especial ? `${nomeAposta(prox)}!` : 'Truco!';
    bt.disabled = !(minhaVez() && T.podePedir(P, EU));
    bt.classList.toggle('brilha', false);
    bc.disabled = !(minhaVez() && T.podeCobrir(P) && m.especial !== 'ferro');
    bc.setAttribute('aria-pressed', String(cobrir && !bc.disabled));
  }

  let avisoFixo = null, avisoAte = 0;
  function avisar(html, ms = 4200) {
    avisoFixo = html.startsWith('<span') ? html : `<span>${html}</span>`;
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
    else if (distribuindo) html = `<span>${escapar(quem(P.dealer))} está dando as cartas…</span>`;
    else if (m.fase === 'jogar' && m.vez === EU) {
      if (m.especial === 'ferro') html = '<span><span class="forte">Sua vez.</span> Mão de ferro: escolha uma carta no escuro.</span>';
      else if (selecionada !== null) html = `<span>Toque de novo no <b>${nome(selecionada)}</b> para jogar${cobrir ? ' <b>coberta</b>' : ''}.</span>`;
      else {
        const sug = P.dicas ? sugestao() : null;
        const dica = sug !== null ? ` Dica: <b>${nome(sug)}</b>.` : '';
        html = `<span><span class="forte">Sua vez.</span> ${movel ? (dica ? '' : 'Toque duas vezes na carta.') : 'Clique na carta e clique de novo, ou arraste para a mesa.'}${dica}</span>`;
      }
    } else if (m.fase === 'jogar') html = `<span>Vez de <b>${escapar(quem(m.vez))}</b>.</span>`;
    else if (m.fase === 'aposta') html = `<span>${escapar(quem(m.aposta.de))} pediu <b>${nomeAposta(m.aposta.valor).toLowerCase()}</b>.</span>`;
    else if (m.fase === 'onze') html = `<span>${nomeEspecial()}: decidindo se joga.</span>`;
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }

  // ---------- Mão: toque, duplo clique e arrastar ----------
  function ligarCarta(e, c) {
    let ini = null, movendo = false;
    e.addEventListener('pointerdown', ev => {
      if (!minhaVez() || ev.button > 0) return;
      ini = { x: ev.clientX, y: ev.clientY, id: ev.pointerId };
      movendo = false;
    });
    e.addEventListener('pointermove', ev => {
      if (!ini || ev.pointerId !== ini.id) return;
      const dx = ev.clientX - ini.x, dy = ev.clientY - ini.y;
      if (!movendo && Math.hypot(dx, dy) > 8) { movendo = true; e.setPointerCapture(ev.pointerId); e.classList.add('arrastando'); }
      if (movendo) e.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx * 0.04}deg)`;
    });
    const solta = ev => {
      if (!ini || ev.pointerId !== ini.id) return;
      const dy = ev.clientY - ini.y;
      const arrastou = movendo;
      ini = null; movendo = false;
      e.classList.remove('arrastando');
      if (arrastou) {
        if (dy < -60 && minhaVez()) { vezResolver({ tipo: 'jogar', c, coberta: cobrir }); return; }
        e.style.transform = '';
        return;
      }
      tocarCarta(c);
    };
    e.addEventListener('pointerup', solta);
    e.addEventListener('pointercancel', () => { ini = null; movendo = false; e.classList.remove('arrastando'); e.style.transform = ''; });
    e.addEventListener('dblclick', () => { if (minhaVez()) vezResolver({ tipo: 'jogar', c, coberta: cobrir }); });
    e.addEventListener('keydown', ev => { if ((ev.key === 'Enter' || ev.key === ' ') && minhaVez()) { ev.preventDefault(); tocarCarta(c); } });
  }

  $('#b-truco').onclick = () => { if (minhaVez() && T.podePedir(P, EU)) vezResolver({ tipo: 'truco' }); };
  $('#b-coberta').onclick = () => { if (!minhaVez() || !T.podeCobrir(P)) return; cobrir = !cobrir; Som.tique(); renderMao(); renderAcoes(); renderAviso(); };

  addEventListener('keydown', ev => {
    if (ev.target.closest && ev.target.closest('input')) return;
    if (!P || !P.mao || $('#mesa').hidden || !$('#camada').hidden) return;
    const k = ev.key.toLowerCase();
    if (k === 't') $('#b-truco').click();
    else if (k === 'c') $('#b-coberta').click();
    else if (['1', '2', '3'].includes(k) && minhaVez()) {
      const cs = [...document.querySelectorAll('#mao .carta')];
      const e = cs[+k - 1];
      if (e) tocarCarta(+e.dataset.c);
    } else if (k === 'escape' && selecionada !== null) { selecionada = null; renderMao(); renderAviso(); }
  });

  // ---------- Janelas ----------
  function abrirJanela(html, { estreita = false, fechar = true } = {}) {
    const camada = $('#camada');
    camada.innerHTML = '';
    const j = criarEl('div', 'janela' + (estreita ? ' estreita' : ''), html);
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

  const VAZAS = ['As vazas', [
    'Quem fez a vaza começa a próxima. No empate, começa de novo quem começou a que empatou.',
    'Empatou a primeira: quem fizer a segunda leva a mão. Fez a primeira e empatou a segunda (ou a terceira): leva quem fez a primeira.',
    'Empatou a primeira e a segunda: a terceira decide. Empatou as três: ninguém marca.',
    'Da segunda vaza em diante dá para jogar a carta <b>coberta</b> (virada para baixo): ela perde para qualquer outra, mas o adversário não vê qual era.',
  ]];
  const BOTS = ['Os bots', [
    '<b>Fácil</b>: pensa pouco, erra carta de vez em quando e quase não blefa.',
    '<b>Médio</b>: simula a mão algumas vezes antes de jogar e pede truco com mão boa.',
    '<b>Difícil</b>: simula centenas de vezes, lê quem pediu ou aceitou truco, blefa na hora certa e às vezes esconde a mão forte para você pedir e ele aumentar.',
    'Na dupla, o seu parceiro bot faz sinal da carta mais forte dele no começo da mão e diz o que faria quando pedem truco.',
  ]];
  const REGRAS = {
    paulista: {
      titulo: 'Regras do truco paulista',
      sub: 'As da maioria das mesas de São Paulo.',
      ordem: ['4♣', '5♣', '6♣', '7♣', 'Q♣', 'J♣', 'K♣', 'A♣', '2♣', '3♣'],
      secoes: [
        ['O jogo', [
          'Dois jogadores (mano a mano) ou duas duplas. Quem chega a <b>12 pontos</b> primeiro vence a partida.',
          'Cada um recebe <b>3 cartas</b> e a carta seguinte do monte é virada na mesa: a <b>vira</b>. A mão tem até três vazas; leva a mão quem fizer duas.',
          'Na dupla, os parceiros sentam frente a frente e a vez anda para a direita (sentido anti-horário).',
        ]],
        ['A força das cartas', [
          'Da mais fraca para a mais forte: <b>4, 5, 6, 7, Q, J, K, A, 2, 3</b>. No baralho cheio entram 8, 9 e 10, entre o 7 e a Q.',
          'A <b>manilha</b> é a carta logo acima da vira: virou 3, a manilha é o 4; virou 2, é o 3; virou K, é o A. As quatro manilhas ganham de todas as outras.',
          'Entre as manilhas vale o naipe: <b>Zap</b> (paus), <b>Copas</b>, <b>Espadilha</b> (espadas) e <b>Pica-fumo</b> (ouros), da mais forte para a mais fraca.',
          'Cartas comuns do mesmo valor empatam (a vaza “cangou”).',
        ]],
        VAZAS,
        ['Truco', [
          'A mão vale <b>1</b>. Na sua vez, antes de jogar, você pode pedir <b>truco</b>: a mão passa a valer <b>3</b> se o outro aceitar.',
          'Quem recebe o pedido aceita, corre (o outro marca o que a mão valia antes) ou aumenta: <b>seis</b>, depois <b>nove</b> e <b>doze</b>.',
          'Depois de pedir, o mesmo time só pede de novo depois que o outro aumentar.',
        ]],
        ['Mão de onze e mão de ferro', [
          'Quando um time chega a <b>11</b>, ele vê as cartas (os parceiros mostram um ao outro) e decide: joga valendo <b>3</b>, sem truco, ou corre e o outro marca <b>1</b>.',
          'Se os dois times têm 11, é a <b>mão de ferro</b>: todo mundo joga no escuro, sem ver as próprias cartas, e quem levar a mão vence a partida.',
        ]],
        BOTS,
      ],
    },
    mineiro: {
      titulo: 'Regras do truco mineiro',
      sub: 'Manilhas fixas e a mão valendo 2, como nas mesas de Minas.',
      ordem: ['Q♥', 'J♥', 'K♥', 'A♥', '2♥', '3♥', '7♦', 'A♠', '7♥', '4♣'],
      secoes: [
        ['O jogo', [
          'Dois jogadores (mano a mano) ou duas duplas. Quem chega a <b>12 pontos</b> primeiro vence a partida.',
          'Cada um recebe <b>3 cartas</b>. Não tem vira: as manilhas são sempre as mesmas. A mão tem até três vazas; leva a mão quem fizer duas.',
          'Na dupla, os parceiros sentam frente a frente e a vez anda para a direita (sentido anti-horário).',
        ]],
        ['A força das cartas', [
          'As quatro <b>manilhas</b>, da mais forte para a mais fraca: <b>Zap</b> (4♣), <b>Sete-copas</b> (7♥), <b>Espadilha</b> (A♠) e <b>Sete-ouros</b> (7♦). Elas ganham de todas as outras.',
          'Depois delas, da mais forte para a mais fraca: <b>3, 2, A, K, J, Q, 7, 6, 5, 4</b>. Fora das manilhas, o naipe não conta.',
          'Baralho <b>limpo</b>: só Q, J, K, A, 2 e 3, mais as manilhas (27 cartas). Baralho <b>cheio</b>: entram também os 4, 5, 6 e 7 (40 cartas).',
          'Cartas comuns do mesmo valor empatam (a vaza “cangou”).',
        ]],
        VAZAS,
        ['Truco', [
          'A mão vale <b>2</b>. Na sua vez, antes de jogar, você pode pedir <b>truco</b>: a mão passa a valer <b>4</b> se o outro aceitar.',
          'Quem recebe o pedido aceita, corre (o outro marca o que a mão valia antes) ou aumenta: <b>seis</b> (vale 8), <b>nove</b> (vale 10) e <b>doze</b> (vale 12).',
          'Depois de pedir, o mesmo time só pede de novo depois que o outro aumentar.',
        ]],
        ['Mão de dez e mão de ferro', [
          'Quando um time chega a <b>10</b>, ele vê as cartas (os parceiros mostram um ao outro) e decide: joga valendo <b>4</b>, sem truco, ou corre e o outro marca <b>2</b>.',
          'Se os dois times têm 10, é a <b>mão de ferro</b>: todo mundo joga no escuro, sem ver as próprias cartas, e quem levar a mão vence a partida.',
        ]],
        BOTS,
      ],
    },
  };

  function janelaRegras(modo) {
    if (!T.MODOS[modo]) modo = P && !$('#mesa').hidden ? P.modo || 'paulista' : PREF.variante;
    const r = REGRAS[modo];
    const abas = `<div class="segmentos abas-regras" role="tablist">${Object.entries(T.MODOS).map(([k, x]) => `<button role="tab" data-m="${k}" aria-checked="${k === modo}" aria-selected="${k === modo}">${x.nome}</button>`).join('')}</div>`;
    const html = `<h2>${r.titulo}</h2><p class="sub">${r.sub}</p>${abas}` +
      r.secoes.map(([t, itens], k) => `<h3>${t}</h3>${k === 1 ? '<div class="ordem-cartas"></div>' : ''}<div class="regras-sec"><ul>${itens.map(x => `<li>${Desenho.comNaipes(x)}</li>`).join('')}</ul></div>`).join('');
    const j = abrirJanela(html);
    const o = j.querySelector('.ordem-cartas');
    r.ordem.forEach((t, k) => { if (k) o.append(criarEl('span', 'seta', '›')); const e = Desenho.carta(T.deTexto(t), { pequena: true }); if (modo === 'mineiro' && k >= 6) e.classList.add('manilha'); o.append(e); });
    j.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => janelaRegras(b.dataset.m); });
  }

  function janelaNumeros() {
    const pct = (v, p) => (p ? Math.round((100 * v) / p) + '%' : '—');
    const linha = (rot, val) => `<div class="linha-num"><span>${rot}</span><b>${val}</b></div>`;
    const html = `<h2>Seus números</h2><p class="sub">Guardados neste navegador.</p>
      <h3>Partidas</h3><div class="linhas">
      ${linha('Partidas', NUM.partidas)}${linha('Vitórias', `${NUM.vitorias} (${pct(NUM.vitorias, NUM.partidas)})`)}
      ${linha('Mano a mano', `${NUM.modos['1x1'].v} de ${NUM.modos['1x1'].p}`)}${linha('Em dupla', `${NUM.modos['2x2'].v} de ${NUM.modos['2x2'].p}`)}
      ${linha('Contra o fácil', `${NUM.contra.facil.v} de ${NUM.contra.facil.p}`)}${linha('Contra o médio', `${NUM.contra.medio.v} de ${NUM.contra.medio.p}`)}${linha('Contra o difícil', `${NUM.contra.dificil.v} de ${NUM.contra.dificil.p}`)}
      </div><h3>Mãos</h3><div class="linhas">
      ${linha('Mãos jogadas', NUM.maos)}${linha('Mãos levadas', `${NUM.maosGanhas} (${pct(NUM.maosGanhas, NUM.maos)})`)}
      ${linha('Trucos que você pediu', NUM.trucos)}${linha('Mãos levadas depois de pedir', NUM.trucosGanhos)}
      ${linha('Vezes que correram de vocês', NUM.correram)}${linha('Vezes que vocês correram', NUM.corremos)}
      ${linha('Maior mão levada', NUM.maior ? `${NUM.maior} pontos` : '—')}${linha('Mãos de onze ou de dez jogadas', `${NUM.onze.v} levadas de ${NUM.onze.p}`)}
      </div><div class="rodape"><button class="botao botao-perigo" data-a="zerar">Zerar os números</button></div>`;
    const j = abrirJanela(html);
    j.querySelector('[data-a="zerar"]').onclick = () => {
      if (!confirm('Zerar todos os seus números do truco?')) return;
      Object.assign(NUM, JSON.parse(JSON.stringify(NUM_VAZIO)));
      gravar(CHAVE_NUM, NUM);
      janelaNumeros();
    };
  }

  function janelaMenu() {
    const naMesa_ = !!P && !$('#mesa').hidden;
    const chave = (id, rot, on) => `<label class="chave"><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span class="chave-corpo"><b>${rot}</b></span></label>`;
    const j = abrirJanela(`<h2>Menu</h2><div class="menu-lista">
      ${chave('m-som', 'Som', PREF.som)}${chave('m-rapido', 'Jogo mais rápido', PREF.rapido)}${naMesa_ ? chave('m-dicas', 'Dicas nesta partida', P.dicas) : ''}
      <button class="botao botao-fantasma" data-a="regras">Regras</button>
      <button class="botao botao-fantasma" data-a="numeros">Seus números</button>
      ${naMesa_ ? '<button class="botao botao-fantasma" data-a="inicio">Ir para o início (a partida fica salva)</button><button class="botao botao-perigo" data-a="abandonar">Abandonar a partida</button>' : ''}
      </div>`, { estreita: true });
    j.querySelector('#m-som').onchange = e => { PREF.som = Som.ligado = e.target.checked; salvarPref(); };
    j.querySelector('#m-rapido').onchange = e => { PREF.rapido = e.target.checked; salvarPref(); };
    const d = j.querySelector('#m-dicas');
    if (d) d.onchange = e => { P.dicas = e.target.checked; salvar(); memoChave = ''; render(); };
    j.querySelector('[data-a="regras"]').onclick = () => janelaRegras();
    j.querySelector('[data-a="numeros"]').onclick = janelaNumeros;
    const ini = j.querySelector('[data-a="inicio"]');
    if (ini) ini.onclick = () => { fecharJanela(); salvar(); abandonar(); mostrar('inicio'); };
    const ab = j.querySelector('[data-a="abandonar"]');
    if (ab) ab.onclick = () => { if (!confirm('Abandonar esta partida?')) return; fecharJanela(); abandonar(); localStorage.removeItem(CHAVE); mostrar('inicio'); };
  }

  $('#b-menu').onclick = janelaMenu;
  $('#b-comecar').onclick = novaPartida;
  $('#b-regras').onclick = () => janelaRegras();
  $('#b-numeros').onclick = janelaNumeros;

  medir();
  mostrar('inicio');
})();
