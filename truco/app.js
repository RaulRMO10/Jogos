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

  // Sala com amigos. modoSala: null (contra o computador), 'mesa' (criei a sala: a partida roda aqui e eu sou o juiz)
  // ou 'conv' (entrei com o código: recebo a mesa já virada para o meu lugar, só com as minhas cartas).
  let modoSala = null;
  let reserva = [];          // na mesa: o bot que joga por quem caiu da conexão
  let evN = 0;               // recados da partida: na mesa, quantos saíram; no convidado, o último que entrou
  const fora = new Set();    // lugares (como eu vejo a mesa) de quem caiu da conexão
  const CHAVE_SALA = 'truco.sala.partida.v1';
  const CORES_AMIGOS = [COR_EU, '#38bdf8', '#a3e635', '#f472b6'];
  const contar = () => !modoSala; // os números do jogo são só das partidas contra o computador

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
  const salvar = () => { if (P && modoSala !== 'conv') gravar(modoSala ? CHAVE_SALA : CHAVE, P); };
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
    Salao.montarInicio($('.painel.preparo'));
  }

  function mostrar(tela) {
    $('#inicio').hidden = tela !== 'inicio';
    $('#mesa').hidden = tela !== 'mesa';
    if ($('#salao')) $('#salao').hidden = true;
    $('#topo-info').innerHTML = '';
    if (tela === 'inicio') { document.title = 'Truco'; montarInicio(); }
  }

  // A mesa limpa, sem nada da partida de antes (lugares de outra mesa, cartas, recados).
  function limparMesa() {
    for (const id of ['placar', 'vira-box', 'lugares', 'slots', 'mao', 'eu', 'aviso']) { const e = $('#' + id); e.innerHTML = ''; delete e.dataset.k; delete e.dataset.html; }
    placarAntes = null;
  }

  // ---------- Começar e continuar ----------
  function novaPartida() {
    abandonar();
    modoSala = null;
    limparMesa();
    fora.clear();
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
    modoSala = null;
    limparMesa();
    fora.clear();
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
    cancelarEsperas();
    acorda();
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
    // os bots aprendem com o que ficou à vista na mão que acabou (quem blefou, quem correu)
    if (P.mao && P.mao.fase === 'fim') bots.forEach((b, j) => b && b.aprender(T.visao(P, j)));
    T.novaMao(P);
    bots.forEach(b => b && b.novaMao());
    reserva.forEach(b => b && b.novaMao());
    anunciar({ tipo: 'mao' });
    // o parceiro bot faz o sinal da carta mais forte dele
    await mostrarMao(dupla() && bots[2] && M().especial !== 'ferro' ? textoSinal(M().maos[2]) : null);
  }

  const textoSinal = mao => {
    const s = B.sinal(mao, ctx());
    return s.tipo === 'manilha' ? `Sinal: tenho <b>${s.nome}</b>` : s.tipo === 'alta' ? `Sinal: tenho um <b>${s.nome}</b>` : 'Sinal: <b>tô fraco</b>';
  };

  // A mão nova na tela: as cartas voando, a mão especial e o sinal do parceiro bot.
  async function mostrarMao(sinal) {
    naMesa = []; selecionada = null; cobrir = false; destaque = null;
    for (const k in baloes) delete baloes[k];
    salvar();
    await distribuir();
    const m = M();
    if (m.especial === 'ferro') await gritar(null, 'Mão de ferro', 'Todo mundo no escuro: ninguém vê as próprias cartas', true);
    else if (m.especial === 'onze') await gritar(null, nomeEspecial(), `${m.timeOnze === 0 ? (dupla() ? 'Vocês têm' : 'Você tem') : `${dupla() ? 'Eles têm' : escapar(P.jogadores[1].nome) + ' tem'}`} ${R().especial} pontos`, true);
    if (sinal) balao(2, sinal, 'sinal', 3800 * vel());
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
    const anim = v.animate(Movimento.trajeto({ de, para, w, h, rot0, rot1, ry0, ry1 }), { duration: dur, delay: atraso, easing: 'cubic-bezier(.3,.62,.25,1)', fill: 'both' });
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
    anunciar({ tipo: 'jogou', j: i, c, coberta: M().eventos.findLast(e => e.tipo === 'jogou').coberta });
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
        anunciar({ tipo: 'pediu', j: EU });
        if (contar()) { NUM.trucos++; gravar(CHAVE_NUM, NUM); }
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
  // `cerebro`: o bot do lugar, ou o de reserva que joga por quem caiu da conexão.
  async function vezBot(i, cerebro = bots[i]) {
    const m = M();
    balao(i, 'pensando');
    render();
    await pausa(tempoPensar());
    const v = T.visao(P, i);
    if (T.podePedir(P, i) && cerebro.pedeTruco(v)) {
      T.pedir(P, i);
      salvar();
      anunciar({ tipo: 'pediu', j: i });
      balao(i, sortear(FALAS[nomeAposta(m.aposta.valor)]), 'grita', 1600 * vel());
      render();
      await gritar(i, `${nomeAposta(m.aposta.valor)}!`, `${escapar(quem(i))} pediu`);
      return;
    }
    let jog;
    if (m.especial === 'ferro') { jog = { c: sortear(m.maos[i]), coberta: false }; }
    else jog = cerebro.jogada(v);
    delete baloes[i];
    ocupado = true;
    try { await jogarCarta(i, jog.c, jog.coberta); } finally { ocupado = false; }
  }

  // ---------- A vez de quem está na sala (na mesa de quem criou) ----------
  async function vezRemota(i) {
    balao(i, 'pensando');
    render();
    const w = await aguardar(esperarDe([i], ['jogar', 'truco']));
    if (!w) return;
    if (w.bot) { delete baloes[i]; await vezBot(i, reserva[i]); return; }
    const x = w.x, m = M();
    if (x.t === 'truco') {
      if (!T.pedir(P, i)) { mandarEstado(i); return; }
      salvar();
      anunciar({ tipo: 'pediu', j: i });
      balao(i, `${nomeAposta(m.aposta.valor)}!`, 'grita', 1600 * vel());
      render();
      await gritar(i, `${nomeAposta(m.aposta.valor)}!`, `${escapar(quem(i))} pediu`);
      return;
    }
    const c = +x.c;
    if (m.fase !== 'jogar' || m.vez !== i || !m.maos[i].includes(c)) { mandarEstado(i); return; }
    delete baloes[i];
    ocupado = true;
    try { await jogarCarta(i, c, !!x.coberta); } finally { ocupado = false; }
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
    const humanos = timeJogadores(t).filter(j => P.jogadores[j].humano);
    if (humanos.length) {
      // pessoas respondem pelo time (eu, com o conselho do parceiro bot, e quem está na sala): vale a primeira resposta
      const euNoTime = humanos.includes(EU);
      const deFora = humanos.filter(j => P.jogadores[j].remoto);
      deFora.forEach(j => balao(j, 'pensando'));
      render();
      const corrida = [];
      if (euNoTime) corrida.push(perguntarAposta(dupla() && bots[2] ? bots[2].responde(T.visao(P, 2)) : null).then(r => r && { i: EU, r }, () => null));
      if (deFora.length) corrida.push(esperarDe(deFora, ['resposta'], { semBot: euNoTime }).then(w => (!w ? null : w.bot ? { bot: true } : { i: w.i, r: w.x.r })));
      const res = await aguardar(Promise.race(corrida));
      fecharPergunta();
      cancelarEsperas();
      deFora.forEach(j => { if (baloes[j]?.html === 'pensando') delete baloes[j]; });
      if (!res) return;
      if (!res.bot) {
        const ok = res.r === 'aceita' || res.r === 'corre' || (res.r === 'aumenta' && proxValor(ap.valor));
        if (!ok || !(await aplicarResposta(res.i, res.r))) mandarEstado(res.i);
        return;
      }
    }
    const f = falante(t, ap.de);
    balao(f, 'pensando');
    render();
    await pausa(tempoPensar() * 1.2);
    const rs = timeJogadores(t).map(j => (bots[j] || reserva[j]).responde(T.visao(P, j)));
    const r = rs.includes('aumenta') ? 'aumenta' : rs.includes('aceita') ? 'aceita' : 'corre';
    await aplicarResposta(f, r);
  }

  async function aplicarResposta(i, r) {
    const m = M(), ap = { ...m.aposta };
    if (!T.responder(P, i, r)) return false;
    salvar();
    anunciar({ tipo: 'resposta', j: i, r });
    if (r === 'aceita') {
      if (i === EU) balao(EU, 'Desce!', '', 1400 * vel()); else balao(i, sortear(FALAS.aceita), '', 1600 * vel());
      Som.ficha(); Som.ficha(0.08);
      render();
      await pausa(900 * vel());
    } else if (r === 'corre') {
      if (i === EU) balao(EU, 'Corri.', '', 1400 * vel()); else balao(i, sortear(FALAS.corre), '', 1600 * vel());
      if (contar()) { if (ap.time === 0) NUM.correram++; else NUM.corremos++; gravar(CHAVE_NUM, NUM); }
      render();
      await pausa(1000 * vel());
    } else {
      const novo = m.aposta.valor;
      if (i !== EU) balao(i, sortear(FALAS[nomeAposta(novo)]), 'grita', 1600 * vel());
      render();
      await gritar(i, `${nomeAposta(novo)}!`, `${escapar(quem(i))} aumentou`);
    }
    return true;
  }

  // `r`: o que o parceiro bot faria ('aumenta', 'aceita' ou 'corre'), ou null sem parceiro bot.
  function perguntarAposta(r = null) {
    const m = M(), ap = m.aposta;
    const atual = m.valor, novo = ap.valor, maior = proxValor(novo);
    const box = $('#pergunta');
    const chamador = quem(ap.de);
    const corre = `${nomeTime(ap.time)} ${dupla() ? 'marcam' : 'marca'} ${atual}`;
    let conselho = '';
    if (dupla() && r) {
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
    const m = M(), t = m.timeOnze;
    const humanos = timeJogadores(t).filter(j => P.jogadores[j].humano);
    let joga = null, f = falante(t, P.dealer);
    if (humanos.length) {
      // decide quem responder primeiro no time (eu e quem está na sala)
      const euNoTime = humanos.includes(EU);
      const deFora = humanos.filter(j => P.jogadores[j].remoto);
      deFora.forEach(j => balao(j, 'pensando'));
      render();
      const corrida = [];
      if (euNoTime) corrida.push(perguntarOnze().then(v => (v === null ? null : { i: EU, joga: v }), () => null));
      if (deFora.length) corrida.push(esperarDe(deFora, ['onze'], { semBot: euNoTime }).then(w => (!w ? null : w.bot ? { bot: true } : { i: w.i, joga: !!w.x.joga })));
      const res = await aguardar(Promise.race(corrida));
      fecharPergunta();
      cancelarEsperas();
      deFora.forEach(j => { if (baloes[j]?.html === 'pensando') delete baloes[j]; });
      if (!res) return;
      if (!res.bot) { f = res.i; joga = res.joga; }
    }
    if (joga === null) {
      balao(f, 'pensando');
      render();
      await pausa(tempoPensar() * 1.3);
      joga = timeJogadores(t).some(j => (bots[j] || reserva[j]).onze(T.visao(P, j)));
    }
    T.decidirOnze(P, joga);
    salvar();
    anunciar({ tipo: 'onze', joga, f });
    balao(f, f === EU ? (joga ? 'Vamos jogar!' : 'Corremos.') : sortear(joga ? FALAS.onzeJoga : FALAS.onzeCorre), '', 1800 * vel());
    if (joga && t === 0 && contar()) { NUM.onze.p++; gravar(CHAVE_NUM, NUM); }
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
    if (!m.contado && contar()) {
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
    if (modoSala) {
      localStorage.removeItem(CHAVE_SALA);
      if (venci) { Som.vitoria(); confete(); } else Som.perdeu();
      const j = abrirJanela(`${htmlFim()}
        <div class="rodape"><button class="botao botao-fantasma" data-a="sala">Voltar para a sala</button><button class="botao botao-ouro" data-a="denovo">Jogar de novo</button></div>`, { fechar: false });
      await aguardar(new Promise(resolve => {
        j.querySelector('[data-a="denovo"]').onclick = () => { fecharJanela(); resolve(); Salao.comecar(); };
        j.querySelector('[data-a="sala"]').onclick = () => { fecharJanela(); resolve(); abandonar(); modoSala = null; Salao.voltarSala(); };
      }));
      return;
    }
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
    const j = abrirJanela(`${htmlFim()}
      <div class="rodape"><button class="botao botao-fantasma" data-a="mudar">Mudar a mesa</button><button class="botao botao-ouro" data-a="denovo">Jogar de novo</button></div>`, { fechar: false });
    await aguardar(new Promise(resolve => {
      j.querySelector('[data-a="denovo"]').onclick = () => { fecharJanela(); resolve(); novaPartida(); };
      j.querySelector('[data-a="mudar"]').onclick = () => { fecharJanela(); resolve(); abandonar(); mostrar('inicio'); };
    }));
  }

  // O placar final (o título, as mãos e os dois lados).
  function htmlFim() {
    const venci = P.campeao === 0;
    const plural = dupla();
    const titulo = venci ? (plural ? 'Vocês <span class="ouro">venceram</span>!' : 'Você <span class="ouro">venceu</span>!') : (plural ? 'Eles venceram' : `${escapar(P.jogadores[1].nome)} venceu`);
    const quemE = j => (j.humano ? 'na sala' : B.PERFIS[j.nivel].nome.toLowerCase());
    const lado = t => `<div class="lado ${t === 0 ? 'nos' : 'eles'}${P.campeao === t ? ' venceu' : ''}"><span class="nome-time">${escapar(nomeTime(t))}</span><span class="pts">${P.pontos[t]}</span><small>${t === 0 ? (plural ? `você e ${escapar(P.jogadores[2].nome)}` : 'você') : plural ? `${escapar(P.jogadores[1].nome)} e ${escapar(P.jogadores[3].nome)}` : quemE(P.jogadores[1])}</small></div>`;
    const maos = P.historico.length, minhas = P.historico.filter(h => h.time === 0).length;
    const pedidos = P.historico.reduce((a, h) => a + h.pediu.filter(j => j === EU).length, 0);
    return `<h2 class="titulo-fim">${titulo}</h2><p class="sub">${maos} mãos, ${minhas} para ${plural ? 'vocês' : 'você'}. Você pediu ou aumentou o truco ${pedidos} ${pedidos === 1 ? 'vez' : 'vezes'}.</p>
      <div class="placar-final">${lado(0)}<span class="x">×</span>${lado(1)}</div>`;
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
    $('#topo-info').innerHTML = `<span>Mão <b>${P.numero}</b> · ${R().nome.toLowerCase()} · ${dupla() ? 'em dupla' : 'mano a mano'}${modoSala && Salao.S ? ` · sala <b>${escapar(Salao.S.codigo)}</b>` : ''}</span>`;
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
      el.classList.toggle('fora', fora.has(i));
      el.classList.toggle('da-vez', (m.fase === 'jogar' && m.vez === i) || ((m.fase === 'aposta' || m.fase === 'onze') && baloes[i]?.html === 'pensando'));
      const qtd = distribuindo ? distribuindo[i] : m.maos[i].length;
      const tag = fora.has(i) ? '<small class="caiu">Caiu</small>' : parceiro ? '<small class="nos">Parceiro</small>' : `<small class="eles">${j.humano ? 'Amigo' : B.PERFIS[j.nivel].nome}</small>`;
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
    const sala = !$('#mesa').hidden && modoSala ? (modoSala === 'mesa' ? '<button class="botao botao-fantasma" data-a="voltar-sala">Voltar para a sala (a partida acaba)</button><button class="botao botao-perigo" data-a="sair-sala">Fechar a sala</button>' : '<button class="botao botao-perigo" data-a="sair-sala">Sair da sala</button>') : '';
    const j = abrirJanela(`<h2>Menu</h2><div class="menu-lista">
      ${chave('m-som', 'Som', PREF.som)}${chave('m-rapido', 'Jogo mais rápido', PREF.rapido)}${naMesa_ && !modoSala ? chave('m-dicas', 'Dicas nesta partida', P.dicas) : ''}
      <button class="botao botao-fantasma" data-a="regras">Regras</button>
      <button class="botao botao-fantasma" data-a="numeros">Seus números</button>
      ${naMesa_ && !modoSala ? '<button class="botao botao-fantasma" data-a="inicio">Ir para o início (a partida fica salva)</button><button class="botao botao-perigo" data-a="abandonar">Abandonar a partida</button>' : ''}${sala}
      </div>`, { estreita: true });
    const vs = j.querySelector('[data-a="voltar-sala"]');
    if (vs) vs.onclick = () => { if (!confirm('Voltar para a sala? A partida acaba para todos.')) return; fecharJanela(); abandonar(); modoSala = null; localStorage.removeItem(CHAVE_SALA); Salao.voltarSala(); };
    const ss = j.querySelector('[data-a="sair-sala"]');
    if (ss) ss.onclick = () => { if (!confirm(modoSala === 'mesa' ? 'Fechar a sala? A partida acaba e todos saem.' : 'Sair da sala? Um bot joga no seu lugar.')) return; fecharJanela(); abandonar(); modoSala = null; localStorage.removeItem(CHAVE_SALA); Salao.sair(); };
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

  // ---------- Sala com amigos: na mesa de quem criou ----------
  // A mesa é o juiz: roda a partida, confere cada jogada e manda para cada pessoa a mesa virada para o lugar
  // dela (ela sempre se vê embaixo, no time de baixo), só com as cartas que ela pode ver.
  const OCULTA = 100;           // cartas que a pessoa não vê (100, 101…): só ocupam o lugar na mão
  const ESPERA_FORA = 15000;    // quanto a mesa espera quem caiu antes de um bot jogar no lugar
  const girar = (i, s) => (i == null ? i : (i - s + P.n) % P.n);
  const timeVisto = (t, s) => (s % 2 === 1 && (t === 0 || t === 1) ? 1 - t : t);

  function vista(s) {
    const n = P.n, g = i => girar(i, s), gt = t => timeVisto(t, s), de = k => (k + s) % n;
    const troca = v => (s % 2 === 1 ? [v[1], v[0]] : v.slice());
    const Q = {
      versao: P.versao, baralho: P.baralho, modo: P.modo, n, dicas: !!P.dicas, numero: P.numero, inicio: P.inicio,
      jogadores: Array.from({ length: n }, (_, k) => { const j = P.jogadores[de(k)]; return { nome: j.nome, humano: j.humano, nivel: j.nivel, cor: j.cor, time: k % 2 }; }),
      pontos: troca(P.pontos), dealer: g(P.dealer), campeao: gt(P.campeao),
      historico: P.historico.map(h => ({ ...h, inicial: null, time: gt(h.time), resultados: h.resultados.map(gt), pediu: h.pediu.map(g), quem: g(h.quem), placar: troca(h.placar) })),
      mao: null,
    };
    const M = P.mao;
    if (M) {
      // na mão de onze os parceiros do time que tem onze veem as cartas um do outro
      const parceiro = n === 4 ? (s + 2) % 4 : null;
      const ve = h => h === s || (parceiro === h && M.especial === 'onze' && M.timeOnze === timeDe(s));
      const esconde = (h, v) => (ve(h) ? v.slice() : v.map((_, q) => OCULTA + g(h) * 3 + q));
      Q.mao = {
        numero: M.numero, vira: M.vira, especial: M.especial, vaza: M.vaza, valor: M.valor, fase: M.fase, contado: M.contado,
        maos: Array.from({ length: n }, (_, k) => esconde(de(k), M.maos[de(k)])),
        inicial: Array.from({ length: n }, (_, k) => esconde(de(k), M.inicial[de(k)])),
        entrega: M.entrega.map(g),
        jogadas: M.jogadas.map(v => v.map(x => ({ j: g(x.j), c: x.coberta && x.j !== s ? OCULTA + 50 : x.c, coberta: x.coberta }))),
        resultados: M.resultados.map(gt),
        ganhadores: M.ganhadores.map(g),
        iniciouVaza: M.iniciouVaza.map(g),
        vez: g(M.vez), comecou: g(M.comecou),
        aposta: M.aposta && { de: g(M.aposta.de), time: gt(M.aposta.time), valor: M.aposta.valor },
        ultimoAumento: gt(M.ultimoAumento),
        timeOnze: gt(M.timeOnze),
        eventos: M.eventos.map(e => ({ ...e, j: g(e.j), time: gt(e.time), ...(e.tipo === 'jogou' && e.coberta && e.j !== s ? { c: null } : {}) })),
        resultado: M.resultado && { ...M.resultado, time: gt(M.resultado.time), quem: g(M.resultado.quem), antes: troca(M.resultado.antes) },
      };
    }
    return Q;
  }

  // Cada mudança na partida vira um recado numerado para cada pessoa da sala, já virado para o lugar dela.
  function anunciar(ev) {
    if (modoSala !== 'mesa' || !P) return;
    evN++;
    caixa.clear();
    const m = P.mao, lista = [];
    P.jogadores.forEach((j, s) => {
      if (!j.remoto) return;
      const e = { ...ev, j: girar(ev.j, s), f: girar(ev.f, s) };
      if (e.tipo === 'jogou' && e.coberta && ev.j !== s) e.c = null;
      const msg = { t: 'ev', n: evN, ev: e };
      if (ev.tipo === 'mao' || ev.tipo === 'estado') msg.P = vista(s);
      // o parceiro bot de quem está na sala também faz o sinal e dá a opinião no truco
      const p = P.n === 4 ? (s + 2) % 4 : null;
      if (p !== null && bots[p] && m) {
        if (ev.tipo === 'mao' && m.especial !== 'ferro') msg.sinal = textoSinal(m.maos[p]);
        if (m.fase === 'aposta' && m.aposta.time !== timeDe(s)) msg.conselho = bots[p].responde(T.visao(P, p));
      }
      lista.push({ i: s, msg });
    });
    if (lista.length) Salao.lote(lista);
  }
  // A mesa inteira para uma pessoa (quando ela chega, volta da conexão ou se perdeu).
  function mandarEstado(s) {
    if (modoSala !== 'mesa' || !P || !P.jogadores[s]?.remoto) return;
    Salao.mandarLugar(s, { t: 'ev', n: evN, ev: { tipo: 'estado' }, P: vista(s) });
  }

  // Esperando o recado de quem está na sala. Se a pessoa cair e não voltar em 15 segundos (ou sair da sala),
  // um bot joga no lugar dela. Um recado que chega antes da hora fica na caixa até a mesa pedir.
  const esperas = [], caixa = new Map();
  const caiuEm = new Map(); // desde quando cada um está fora (para não esperar de novo a cada vez)
  function esperarDe(lugares, tipos, { semBot = false } = {}) {
    for (const i of lugares) { const x = caixa.get(i); if (x && tipos.includes(x.t)) { caixa.delete(i); return Promise.resolve({ i, x }); } }
    return new Promise(resolve => {
      const desde = Date.now();
      const w = { lugares, tipos, resolve: v => { clearInterval(w.relogio); const k = esperas.indexOf(w); if (k >= 0) esperas.splice(k, 1); resolve(v); } };
      w.relogio = setInterval(() => {
        if (semBot) return;
        const lug = Salao.S?.lugares || [];
        if (lugares.every(i => lug[i]?.saiu)) { w.resolve({ bot: true }); return; }
        if (lugares.some(i => Salao.estaOnline(i))) return;
        const caiu = Math.min(...lugares.map(i => caiuEm.get(i) ?? desde));
        if (Date.now() - caiu > ESPERA_FORA) w.resolve({ bot: true });
      }, 400);
      esperas.push(w);
    });
  }
  function cancelarEsperas() { for (const w of esperas.slice()) w.resolve(null); }
  function fecharPergunta() { $('#pergunta').hidden = true; if (perguntaResolver) { const r = perguntaResolver; perguntaResolver = null; r(null); } }

  function recadoDaSala(i, x) {
    if (modoSala !== 'mesa' || !P) return;
    if (x.t === 'sync') { mandarEstado(i); return; }
    if (x.n !== evN) return; // jogou em cima de uma mesa velha: o próximo recado acerta o aparelho dela
    const w = esperas.find(w => w.lugares.includes(i) && w.tipos.includes(x.t));
    if (w) w.resolve({ i, x }); else caixa.set(i, x);
  }
  function presencaNaMesa(i, on) {
    if (modoSala !== 'mesa' || !P || !P.jogadores[i]) return;
    const estava = !fora.has(i);
    if (on) { fora.delete(i); caiuEm.delete(i); } else { fora.add(i); if (!caiuEm.has(i)) caiuEm.set(i, Date.now()); }
    if (estava === on) return;
    const nome = escapar(P.jogadores[i].nome);
    avisar(on ? `<b>${nome}</b> voltou.` : `<b>${nome}</b> caiu da conexão. Se não voltar logo, um bot joga no lugar.`, on ? 2200 : 4500);
    if (P.mao) renderLugares();
  }
  function saiuDaSala(i) {
    if (modoSala !== 'mesa' || !P || !P.jogadores[i]) return;
    fora.add(i);
    avisar(`<b>${escapar(P.jogadores[i].nome)}</b> saiu da sala. Um bot joga no lugar.`);
    if (P.mao) renderLugares();
  }

  function preparar() {
    bots = P.jogadores.map(j => (j.humano ? null : B.criar(j.nivel)));
    reserva = P.jogadores.map(j => (j.remoto ? B.criar('medio') : null));
  }
  function comecarSala(S) {
    abandonar();
    modoSala = 'mesa';
    limparMesa();
    fora.clear();
    const c = S.conf;
    const jogadores = S.lugares.map((l, i) => (l.tipo === 'eu' ? { nome: S.nome, humano: true, cor: COR_EU } : l.tipo === 'pessoa' ? { nome: l.nome, humano: true, cor: CORES_AMIGOS[i] } : { nome: l.nome, cor: l.cor, nivel: l.nivel }));
    P = T.criar({ jogadores, baralho: c.baralho, modo: c.variante });
    caiuEm.clear();
    S.lugares.forEach((l, i) => { if (l.tipo === 'pessoa') { P.jogadores[i].remoto = l.id; if (!Salao.estaOnline(i)) { fora.add(i); caiuEm.set(i, Date.now()); } } });
    P.dicas = !!c.dicas;
    P.sala = S.codigo;
    preparar();
    naMesa = [];
    evN = 0;
    salvar();
    mostrar('mesa');
    medir();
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
    fora.clear(); caiuEm.clear();
    P = salva;
    preparar();
    naMesa = P.mao && P.mao.fase !== 'fim' ? P.mao.jogadas[P.mao.vaza].map(x => ({ ...x })) : [];
    evN = 0;
    mostrar('mesa');
    medir();
    render();
    P.jogadores.forEach((j, s) => { if (j.remoto) mandarEstado(s); });
    jogar();
    return true;
  }

  // ---------- Sala com amigos: no aparelho de quem entrou ----------
  // Os recados da mesa chegam numerados e são refeitos aqui em ordem, com as mesmas animações (a carta
  // voando, o truco gritado). Daqui só saem as minhas decisões: a mesa confere e devolve para todos.
  let fila = [], acordar = null, eco = null, enviado = false, buraco = 0, conselhoSala = null, fimVisto = 0, proximo = 1;
  const chegados = new Map();
  function acorda() { const a = acordar; acordar = null; if (a) a(); }

  function entrarConvidado(lobby) {
    abandonar();
    fecharJanela();
    modoSala = 'conv';
    limparMesa();
    fora.clear();
    fila = []; chegados.clear(); proximo = 1; evN = 0; eco = null; enviado = false; conselhoSala = null; fimVisto = 0;
    mostrar('mesa');
    medir();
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
  function genteDaSala(lobby) {
    if (modoSala !== 'conv' || !lobby?.lugares) return;
    const n = lobby.lugares.length;
    fora.clear();
    lobby.lugares.forEach((l, i) => { if (l.online === false) fora.add((i - lobby.eu + n) % n); });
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

  async function processar(msg) {
    const ev = msg.ev;
    for (const k in baloes) if (baloes[k].html === 'pensando') delete baloes[k];
    if (ev.tipo === 'estado') {
      fecharJanela(); fecharPergunta();
      $('#faixa').hidden = true; $('#grito').innerHTML = ''; $('#voos').innerHTML = '';
      P = msg.P; evN = msg.n; eco = null; enviado = false; conselhoSala = null;
      distribuindo = null; viraVisivel = true; destaque = null; selecionada = null; cobrir = false; ocupado = false;
      naMesa = P.mao && P.mao.fase !== 'fim' ? P.mao.jogadas[P.mao.vaza].map(x => ({ ...x })) : [];
      fimVisto = P.mao && P.mao.fase === 'fim' ? P.numero : 0;
      if (!P.mao) { limparMesa(); $('#aviso').innerHTML = '<span>As cartas já vão sair…</span>'; } else render();
      if (P.campeao !== null) fimConvidado();
      return;
    }
    if (!P) { Salao.mandar({ t: 'sync' }); return; }
    evN = msg.n; enviado = false;
    if (eco) {
      // a minha carta, que já voou aqui: se a mesa contou outra coisa, pede a mesa inteira
      const minha = ev.tipo === 'jogou' && ev.j === EU && ev.c === eco.c;
      eco = null;
      if (!minha) Salao.mandar({ t: 'sync' });
      return;
    }
    let ok = true;
    if (ev.tipo === 'mao') { P = msg.P; conselhoSala = null; fecharJanela(); await mostrarMao(msg.sinal || null); }
    else if (ev.tipo === 'jogou') {
      // a carta de quem jogou entra na mão dela aqui (eu só via o verso); a coberta continua sem nome
      const mao = M().maos[ev.j];
      let c = ev.c;
      if (c === null) c = mao.find(x => x >= OCULTA) ?? mao[0];
      else if (!mao.includes(c)) { const k = mao.findIndex(x => x >= OCULTA); if (k >= 0) mao[k] = c; }
      ocupado = true;
      try { ok = !!(await jogarCarta(ev.j, c, ev.coberta)); } finally { ocupado = false; }
    } else if (ev.tipo === 'pediu') {
      ok = T.pedir(P, ev.j);
      if (ok) {
        conselhoSala = msg.conselho ?? null;
        const v = M().aposta.valor;
        if (ev.j !== EU) balao(ev.j, P.jogadores[ev.j].humano ? `${nomeAposta(v)}!` : sortear(FALAS[nomeAposta(v)]), 'grita', 1600 * vel());
        render();
        await gritar(ev.j, `${nomeAposta(v)}!`, ev.j === EU ? 'Você pediu' : `${escapar(quem(ev.j))} pediu`);
      }
    } else if (ev.tipo === 'resposta') {
      conselhoSala = msg.conselho ?? null;
      ok = await aplicarResposta(ev.j, ev.r);
    } else if (ev.tipo === 'onze') {
      ok = T.decidirOnze(P, ev.joga);
      if (ok) {
        balao(ev.f, ev.f === EU ? (ev.joga ? 'Vamos jogar!' : 'Corremos.') : sortear(ev.joga ? FALAS.onzeJoga : FALAS.onzeCorre), '', 1800 * vel());
        render();
        await pausa(1000 * vel());
      }
    }
    if (!ok) { Salao.mandar({ t: 'sync' }); return; }
    await depoisDoEvento();
  }
  async function depoisDoEvento() {
    if (P && P.mao && P.mao.fase === 'fim' && fimVisto !== P.numero) {
      fimVisto = P.numero;
      await fimDeMao();
      if (P.campeao !== null) fimConvidado();
    }
  }
  function fimConvidado() {
    if (P.campeao === 0) { Som.vitoria(); confete(); } else Som.perdeu();
    const dono = Salao.S?.lobby?.dono || 'quem criou a sala';
    const j = abrirJanela(`${htmlFim()}<p class="sub espera-dono">Esperando ${escapar(dono)} decidir: jogar de novo ou voltar para a sala.</p>
      <div class="rodape"><button class="botao botao-fantasma" data-a="sair">Sair da sala</button></div>`, { fechar: false });
    j.querySelector('[data-a="sair"]').onclick = () => { fecharJanela(); abandonar(); modoSala = null; Salao.sair(); };
  }

  // Nada na fila: se é a minha vez (ou a minha resposta), espero eu decidir ou chegar um recado.
  async function esperarConvidado() {
    const m = P && P.mao;
    const dorme = () => {
      // mandei e a mesa não respondeu: pede a mesa inteira
      const t = enviado || eco ? setTimeout(() => Salao.mandar({ t: 'sync' }), 9000) : 0;
      return aguardar(new Promise(r => { acordar = r; })).finally(() => clearTimeout(t));
    };
    if (!m || enviado || eco || m.fase === 'fim' || P.campeao !== null || Salao.caiu()) return dorme();
    if (m.fase === 'jogar' && m.vez === EU) {
      Som.vez();
      selecionada = null;
      const pr = new Promise(r => { vezResolver = r; acordar = () => r(null); });
      render();
      const acao = await aguardar(pr);
      vezResolver = null;
      if (!acao) { render(); return; }
      if (acao.tipo === 'truco') {
        if (!T.podePedir(P, EU)) return;
        enviado = true;
        Salao.mandar({ t: 'truco', n: evN });
        render();
        return;
      }
      if (acao.tipo === 'jogar' && M().maos[EU].includes(acao.c)) {
        eco = { c: acao.c };
        Salao.mandar({ t: 'jogar', c: acao.c, coberta: !!acao.coberta, n: evN });
        ocupado = true;
        try { await jogarCarta(EU, acao.c, acao.coberta); } finally { ocupado = false; }
        await depoisDoEvento();
      }
      return;
    }
    if (m.fase === 'aposta' && m.aposta.time !== 0) {
      const pr = perguntarAposta(conselhoSala);
      acordar = fecharPergunta;
      const r = await pr;
      if (!r) return;
      enviado = true;
      Salao.mandar({ t: 'resposta', r, n: evN });
      render();
      return;
    }
    if (m.fase === 'onze' && m.timeOnze === 0) {
      const pr = perguntarOnze();
      acordar = fecharPergunta;
      const joga = await pr;
      if (joga === null) return;
      enviado = true;
      Salao.mandar({ t: 'onze', joga, n: evN });
      render();
      return;
    }
    // a vez é de outro: o balão de quem está pensando
    const pensa = m.fase === 'jogar' ? m.vez : m.fase === 'aposta' ? falante(1 - m.aposta.time, m.aposta.de) : m.fase === 'onze' ? falante(m.timeOnze, P.dealer) : null;
    if (pensa !== null && pensa !== EU && !baloes[pensa]) balao(pensa, 'pensando');
    render();
    return dorme();
  }

  Salao.configurar({
    jogo: 'truco', titulo: 'Truco', entrada: '/truco/index.html', min: 2,
    nome: () => PREF.nome,
    nomesBots: ['Juca', 'Bia', 'Dona Cida', 'Zeca', 'Lia'],
    confPadrao: () => ({ modo: PREF.modo, variante: PREF.variante, baralho: PREF.baralho, dicas: false }),
    opcoes: c => [
      { k: 'modo', rotulo: 'Mesa', valores: [['1x1', 'Mano a mano', '2 pessoas'], ['2x2', 'Em dupla', '4 pessoas']] },
      { k: 'variante', rotulo: 'Truco', valores: Object.entries(T.MODOS).map(([k, r]) => [k, r.nome]) },
      { k: 'baralho', rotulo: 'Baralho', valores: Object.entries(T.MODOS[c.variante].baralhos).map(([k, b]) => [k, b.nome, b.resumo]) },
      { k: 'dicas', rotulo: 'Dicas', valores: [[false, 'Sem dicas'], [true, 'Com dicas', 'para todos']] },
    ],
    ajustarConf: c => { if (!T.MODOS[c.variante]) c.variante = 'paulista'; if (!T.MODOS[c.variante].baralhos[c.baralho]) c.baralho = 'limpo'; },
    lugares: c => (c.modo === '2x2' ? [{ tipo: 'eu', time: 0 }, { tipo: 'aberto', time: 1 }, { tipo: 'aberto', time: 0 }, { tipo: 'aberto', time: 1 }] : [{ tipo: 'eu' }, { tipo: 'aberto' }]),
    botPadrao: i => { const k = ['oponente', 'oponente', 'parceiro', 'oponente2'][i] || 'oponente'; const b = PREF.bots[k]; return { nome: b.nome.trim() || ROSTOS[k].nome, cor: b.cor, nivel: b.nivel }; },
    resumo: c => `Truco ${T.MODOS[c.variante].nome.toLowerCase()} · ${c.modo === '2x2' ? 'em dupla' : 'mano a mano'} · baralho ${T.MODOS[c.variante].baralhos[c.baralho].nome.toLowerCase()} · ${c.dicas ? 'com dicas' : 'sem dicas'}`,
    som: () => Som.vez(),
    aoComecar: comecarSala, aoRetomar: retomarSala, aoRecado: recadoDaSala, aoChegou: mandarEstado, aoPresenca: presencaNaMesa, aoSaiu: saiuDaSala,
    aoEntrarJogo: entrarConvidado, aoConvidado: chegouDaSala, aoGente: genteDaSala, aoConexao: conexaoDaSala,
    aoSairJogo: () => { abandonar(); modoSala = null; fecharJanela(); },
    aoFim: () => { abandonar(); modoSala = null; fecharJanela(); mostrar('inicio'); },
  });

  $('#b-menu').onclick = janelaMenu;
  $('#b-comecar').onclick = novaPartida;
  $('#b-regras').onclick = () => janelaRegras();
  $('#b-numeros').onclick = janelaNumeros;

  medir();
  if (!Salao.iniciar()) mostrar('inicio');
})();
