// Caxeta contra bots: a tela inicial, a mesa, as animações das cartas, a vez de cada
// jogador, as dicas e o placar. As regras e os bots ficam em regras.js, mesa.js e bots.js.
'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const criarEl = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const { JOKER, nomeCarta } = Regras;
  const nome = Desenho.nome;
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const EU = 0;

  // ---------- Guardado no navegador ----------
  const CHAVE = 'caxeta.partida.v1', CHAVE_PREF = 'caxeta.preferencias.v1', CHAVE_NUM = 'caxeta.numeros.v1';
  const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço: segue na memória */ } };

  const ROSTOS = [
    { nome: 'Juca', cor: '#3b82f6', nivel: 'medio' },
    { nome: 'Dona Cida', cor: '#ec4899', nivel: 'dificil' },
    { nome: 'Tião', cor: '#22c55e', nivel: 'facil' },
    { nome: 'Bia', cor: '#a855f7', nivel: 'medio' },
  ];
  const COR_EU = '#f97316';
  const PREF = Object.assign({ modo: 'classica', qtd: 3, nome: 'Você', dicas: true, som: true, rapido: false, adversarios: ROSTOS.map(r => ({ ...r })) }, ler(CHAVE_PREF, {}));
  PREF.adversarios = ROSTOS.map((r, i) => ({ ...r, ...(PREF.adversarios[i] || {}) }));
  const salvarPref = () => gravar(CHAVE_PREF, PREF);
  Som.ligado = PREF.som;

  const NUM_VAZIO = { partidas: 0, vitorias: 0, modos: { classica: { p: 0, v: 0 }, premiada: { p: 0, v: 0 } }, rodadas: 0, batidas: 0, dez: 0, atravessadas: 0, melhor: 0, premios: {}, contra: { facil: { p: 0, v: 0 }, medio: { p: 0, v: 0 }, dificil: { p: 0, v: 0 } } };
  const NUM = Object.assign(JSON.parse(JSON.stringify(NUM_VAZIO)), ler(CHAVE_NUM, {}));

  // ---------- Estado ----------
  let P = null;          // a partida (mesa.js)
  let bots = [];
  let slots = [];        // a minha mão na ordem da tela: [{ id, c }]
  let proxId = 1;
  let selecionada = null; // id da carta escolhida para descartar
  let novaId = null;      // carta que acabou de chegar
  let sugerida = null;    // carta sugerida pela dica
  let ocupado = false;    // animação ou bot jogando: a mão não responde
  let vezResolver = null; // resolve a vez do jogador humano
  let perguntaResolver = null;
  let reclamou = false;   // sem dicas: pediu para bater atravessado
  let geracao = 0;        // muda ao abandonar a partida: o que estava rodando para
  let laco = -1;
  let distribuindo = null; // durante a distribuição: quantas cartas cada um já tem na tela
  const baloes = {};
  const CANCELADO = Symbol('cancelado');

  // Sala com amigos. modoSala: null (contra o computador), 'mesa' (criei a sala: a partida roda aqui e eu sou o juiz)
  // ou 'conv' (entrei com o código: recebo a mesa pronta, virada para o meu lugar e só com as minhas cartas).
  let modoSala = null;
  let reserva = [];          // na mesa: o bot que joga por quem caiu da conexão
  let evN = 0;               // recados da partida: na mesa, quantos saíram; no convidado, o último que entrou
  let fila = [];             // no convidado: recados que ainda vão para a tela
  let enviado = false;       // no convidado: mandei o meu lance e espero a mesa
  const CHAVE_SALA = 'caxeta.sala.partida.v1';
  const CORES_AMIGOS = [COR_EU, '#38bdf8', '#a3e635', '#f472b6', '#facc15'];
  const contar = () => !modoSala; // os números do jogo são só das partidas contra o computador
  const cerebro = i => bots[i] || reserva[i];

  const R = () => P.rodada;
  const ctx = () => Mesa.contexto(P);
  // quem entrou na sala e ficou para trás acelera as animações até alcançar a mesa
  const vel = () => (PREF.rapido ? 0.5 : 1) * (modoSala === 'conv' && fila.length > 1 ? 0.5 : 1);
  const unidade = n => Mesa.MODOS[P.modo].unidade[n === 1 ? 0 : 1];
  const quem = i => (i === EU ? 'Você' : P.jogadores[i].nome);
  async function pausa(ms) { const g = geracao; await espera(ms); if (g !== geracao) throw CANCELADO; }
  async function aguardar(pr) { const g = geracao; const r = await pr; if (g !== geracao) throw CANCELADO; return r; }
  const salvar = () => { if (P && modoSala !== 'conv') { P.ui = { ...(P.ui || {}), ordem: slots.map(s => s.c) }; gravar(modoSala ? CHAVE_SALA : CHAVE, P); } };

  // As contas da minha mão (batida, quanto falta) só mudam quando a mesa muda: guardadas por estado.
  let memoChave = '', memo = {};
  function contas() {
    const Rd = R();
    const k = `${Rd.numero}|${Rd.fase}|${Rd.vez}|${Rd.deLixo}|${Rd.comprada}|${Rd.maos[EU].join()}|${Rd.lixo.length}:${Rd.lixo[Rd.lixo.length - 1]}|${P.jogadores.filter(j => j.vivo).length}`;
    if (k !== memoChave) { memoChave = k; memo = {}; }
    return memo;
  }
  const lembrar = (nome, f) => { const m = contas(); if (!(nome in m)) m[nome] = f(); return m[nome]; };
  const minhaBatida = () => lembrar('bat', () => (R().vez === EU && R().fase === 'descartar' ? Mesa.batidaDaVez(P, EU) : null));

  // ---------- Tamanhos ----------
  let movel = false;
  function medir() {
    const vw = innerWidth, vh = innerHeight, raiz = document.documentElement.style;
    movel = vw <= 760;
    let cw, cc, cv, cm, maoW;
    if (movel) {
      cw = Math.max(44, Math.min(72, (vw - 16) / 5.3, (vh - 48) * 0.085));
      cc = Math.round(Math.min(cw * 0.95, vh * 0.085));
      cv = 14; cm = Math.round(Math.min(24, vw / 16.5));
      maoW = vw - 16;
    } else {
      cw = Math.max(60, Math.min(118, vh * 0.135, vw * 0.075));
      cc = Math.round(cw * 0.84);
      cv = vw < 1100 ? 22 : 28; cm = vh < 780 ? 26 : 30;
      maoW = vw >= 1100 ? Math.min(Math.max(vw - 660, 560), 940) : Math.min(vw - 28, 900);
    }
    raiz.setProperty('--cw', Math.round(cw) + 'px');
    raiz.setProperty('--cc', cc + 'px');
    raiz.setProperty('--cv', cv + 'px');
    raiz.setProperty('--cm', cm + 'px');
    raiz.setProperty('--mao-w', Math.round(maoW) + 'px');
    medidas = { cw: Math.round(cw), maoW: Math.round(maoW) };
  }
  let medidas = { cw: 96, maoW: 600 };

  // ---------- Início ----------
  function montarInicio() {
    const capa = $('#leque-capa');
    capa.innerHTML = '';
    [['A♠', -24], ['K♥', -8], ['Q♣', 8], ['J♦', 24]].forEach(([t, ang], k) => {
      const c = Desenho.carta(Regras.carta(t));
      c.style.transform = `translateX(-50%) rotate(${ang}deg)`;
      c.style.animationDelay = `${k * 0.07}s`;
      capa.append(c);
    });

    const modos = $('#modos');
    modos.innerHTML = '';
    for (const [k, m] of Object.entries(Mesa.MODOS)) {
      const b = criarEl('button', 'modo', `<b>${k === 'premiada' ? '<span class="fichinha"></span>' : ''}${m.nome}</b><small>${m.resumo}</small>`);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', PREF.modo === k);
      b.onclick = () => { PREF.modo = k; salvarPref(); montarInicio(); };
      modos.append(b);
    }
    const qtd = $('#qtd');
    qtd.innerHTML = '';
    for (let n = 1; n <= 4; n++) {
      const b = criarEl('button', '', String(n));
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', PREF.qtd === n);
      b.setAttribute('aria-label', `${n} adversário${n > 1 ? 's' : ''}`);
      b.onclick = () => { PREF.qtd = n; salvarPref(); montarInicio(); };
      qtd.append(b);
    }
    const lista = $('#adversarios');
    lista.innerHTML = '';
    PREF.adversarios.slice(0, PREF.qtd).forEach((a, i) => {
      const linha = criarEl('div', 'adversario');
      linha.style.animationDelay = `${i * 0.04}s`;
      const av = criarEl('span', 'avatar p', a.nome.trim()[0]?.toUpperCase() || '?');
      av.style.setProperty('--cor', a.cor);
      const ent = criarEl('input', 'entrada');
      ent.value = a.nome; ent.maxLength = 12; ent.spellcheck = false;
      ent.setAttribute('aria-label', `Nome do adversário ${i + 1}`);
      ent.oninput = () => { a.nome = ent.value; av.textContent = ent.value.trim()[0]?.toUpperCase() || '?'; salvarPref(); };
      const seg = criarEl('div', 'segmentos nivel');
      seg.setAttribute('role', 'radiogroup');
      seg.setAttribute('aria-label', `Nível de ${a.nome}`);
      for (const [nv, p] of Object.entries(Bots.PERFIS)) {
        const b = criarEl('button', '', p.nome);
        b.dataset.v = nv;
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', a.nivel === nv);
        b.onclick = () => { a.nivel = nv; salvarPref(); seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', x.dataset.v === nv)); };
        seg.append(b);
      }
      linha.append(av, ent, seg);
      lista.append(linha);
    });
    const meu = $('#meu-nome');
    meu.value = PREF.nome;
    meu.oninput = () => { PREF.nome = meu.value; salvarPref(); };
    $('#dicas').checked = PREF.dicas;
    $('#dicas').onchange = e => { PREF.dicas = e.target.checked; salvarPref(); };

    const salva = ler(CHAVE, null);
    const cont = $('#continuar');
    cont.innerHTML = '';
    if (salva && salva.campeao === null && salva.jogadores?.[EU]?.vivo && salva.rodada) {
      const eu = salva.jogadores[EU];
      const un = Mesa.MODOS[salva.modo].unidade[eu.pontos === 1 ? 0 : 1];
      const box = criarEl('div', 'continuar', `<p><b>Partida em andamento</b> · ${Mesa.MODOS[salva.modo].nome}, rodada ${salva.numero}.<br>Você tem <b>${eu.pontos} ${un}</b> e o meio está com <b>${salva.meio}</b>.</p>`);
      const linha = criarEl('div', 'linha-botoes');
      const b1 = criarEl('button', 'botao botao-ouro', 'Continuar partida');
      b1.onclick = () => continuar(salva);
      const b2 = criarEl('button', 'botao botao-fantasma', 'Abandonar');
      b2.onclick = () => { localStorage.removeItem(CHAVE); montarInicio(); };
      linha.append(b1, b2);
      box.append(linha);
      cont.append(box);
    }
    Salao.montarInicio($('.preparo.painel'));
  }

  function mostrar(tela) {
    $('#inicio').hidden = tela !== 'inicio';
    $('#mesa').hidden = tela !== 'mesa';
    if ($('#salao')) $('#salao').hidden = true;
    if (tela === 'inicio') { $('#topo-info').innerHTML = ''; montarInicio(); }
  }

  // ---------- Começar e continuar ----------
  // A mesa limpa, sem nada da partida de antes.
  function limparMesa() {
    for (const id of ['fila-topo', 'lado-esq', 'lado-dir', 'eu', 'monte', 'vira', 'lixo', 'coringas', 'roleta', 'mao', 'aviso']) { const e = $('#' + id); if (e) { e.innerHTML = ''; delete e.dataset.html; } }
    for (const e of elsMao.values()) e.remove();
    elsMao.clear();
    slots = []; selecionada = null; novaId = null; sugerida = null; distribuindo = null;
    for (const k in baloes) delete baloes[k];
  }
  function novaPartida() {
    abandonar();
    modoSala = null;
    limparMesa();
    const jogadores = [{ nome: PREF.nome.trim() || 'Você', humano: true, cor: COR_EU }]
      .concat(PREF.adversarios.slice(0, PREF.qtd).map(a => ({ nome: a.nome.trim() || 'Bot', nivel: a.nivel, cor: a.cor })));
    P = Mesa.criar({ modo: PREF.modo, jogadores, dicas: PREF.dicas });
    bots = P.jogadores.map(j => (j.humano ? null : Bots.criar(j.nivel)));
    slots = []; selecionada = null; novaId = null; sugerida = null;
    salvar();
    mostrar('mesa');
    medir();
    jogar();
  }

  function continuar(salva) {
    abandonar();
    modoSala = null;
    limparMesa();
    P = salva;
    bots = P.jogadores.map(j => (j.humano ? null : Bots.criar(j.nivel)));
    slots = (P.ui?.ordem || []).map(c => ({ id: proxId++, c }));
    selecionada = null; novaId = null; sugerida = null;
    sincronizar();
    mostrar('mesa');
    medir();
    render();
    jogar();
  }

  function abandonar() {
    geracao++;
    if (vezResolver) { const r = vezResolver; vezResolver = null; r(); }
    if (perguntaResolver) { const r = perguntaResolver; perguntaResolver = null; r(false); }
    $('#pergunta').hidden = true;
    $('#voos').innerHTML = '';
    reclamou = false; ocupado = false;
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
        const Rd = P.rodada;
        if (!Rd) { await iniciarRodada(); continue; }
        if (Rd.fase !== 'fim') {
          if (Rd.vez === EU) await vezHumano();
          else if (P.jogadores[Rd.vez].remoto) await vezRemota(Rd.vez);
          else await vezBot(Rd.vez);
          if (laco !== geracao) throw CANCELADO;
          continue;
        }
        const seguir = await fimDeRodada();
        if (!seguir) break;
        await iniciarRodada();
      }
    } catch (e) {
      if (e !== CANCELADO) { console.error(e); avisar('Algo deu errado nesta jogada. A partida foi salva; recarregue a página para seguir.'); }
    } finally {
      if (laco === minha) laco = -1;
    }
  }

  async function iniciarRodada() {
    Mesa.novaRodada(P);
    anunciar({ tipo: 'rodada' });
    await rodadaNaTela();
  }
  // A rodada nova na tela: as cartas saindo do monte, a vira e a roleta.
  async function rodadaNaTela() {
    slots = []; selecionada = null; novaId = null; sugerida = null; reclamou = false;
    for (const k in baloes) delete baloes[k];
    salvar();
    await distribuir();
    sincronizar();
    arrumar(P.dicas ? 'jogos' : 'naipe', true);
    salvar();
    render();
    await revelarMao();
    if (P.cfg.roleta.ativa) await girarRoleta();
  }

  // ---------- A vez do jogador humano ----------
  function vezHumano() {
    return new Promise(res => {
      vezResolver = res;
      reclamou = false;
      if (R().fase === 'comprar') Som.vez();
      render();
    });
  }
  function terminarVez() {
    const r = vezResolver;
    vezResolver = null;
    selecionada = null; sugerida = null;
    render();
    if (r) r();
  }
  const minhaVez = () => P && P.rodada && P.rodada.vez === EU && vezResolver && !ocupado;

  async function humanoCompra(origem) {
    if (!minhaVez()) return;
    const Rd = R();
    const recompra = Rd.fase === 'recomprar';
    if (Rd.fase !== 'comprar' && !recompra) return;
    if (origem === 'lixo') {
      if (recompra) return;
      if (!Rd.lixo.length) return;
      if (!Mesa.podeLixo(P, EU)) { Som.erro(); avisar('Você está <b>queimado</b>: até o fim da rodada só pode comprar do monte.'); return; }
    }
    if (modoSala === 'conv') { enviar({ t: 'compra', origem }); return; }
    ocupado = true; sugerida = null;
    try {
      if (origem === 'monte' && Rd.pendente && !recompra) {
        // foi no monte: agora os outros podem bater atravessado com a carta do lixo
        if (await rodadaAtravessada(EU)) { terminarVez(); return; }
      }
      const de = (origem === 'lixo' ? $('#lixo') : $('#monte')).getBoundingClientRect();
      const c = Mesa.comprar(P, EU, origem);
      anunciar({ tipo: 'compra', j: EU, origem });
      if (c === null) { salvar(); terminarVez(); return; }
      const s = { id: proxId++, c };
      slots.push(s);
      novaId = s.id;
      if (autoArrumar()) arrumar(P.ui?.modo || modoArrumar, true);
      salvar();
      Som.desliza();
      render({ esconder: s.id });
      const alvo = elDaMao(s.id);
      const v = await aguardar(voar({ de, para: alvo.getBoundingClientRect(), carta: c, virar: origem === 'monte', dur: 420 * vel(), rot1: rotDe(alvo) }));
      alvo.style.visibility = '';
      v.remove();
      Som.pousa(0, 0.6);
    } finally { ocupado = false; render(); }
  }

  async function humanoDescarta(id) {
    if (!minhaVez() || R().fase !== 'descartar') return;
    const Rd = R();
    const s = slots.find(x => x.id === id);
    if (!s) return;
    if (Rd.deLixo && s.c === Rd.comprada) {
      Som.erro();
      avisar(`O ${nome(s.c)} veio do lixo e não pode voltar para ele. Descarte outra carta.`);
      return;
    }
    if (modoSala === 'conv') { enviar({ t: 'descarta', c: s.c }); return; }
    ocupado = true; sugerida = null;
    try {
      if (Rd.deLixo && Rd.pendente && Rd.pendente.pegou === EU) {
        // pegou a carta do lixo e não bateu: os outros podem bater atravessado com ela
        if (await rodadaAtravessada(EU)) { terminarVez(); return; }
      }
      const elm = elDaMao(id);
      const de = elm.getBoundingClientRect();
      const r = Mesa.descartar(P, EU, s.c);
      anunciar({ tipo: 'descarte', j: EU, c: s.c });
      slots = slots.filter(x => x.id !== id);
      selecionada = null; novaId = null; reclamou = false;
      if (autoArrumar()) arrumar(P.ui?.modo || modoArrumar, true);
      salvar();
      Som.desliza();
      await animarAoLixo(de, s.c, false, rotDe(elm));
      if (r === 'recomprar') {
        if (await rodadaAtravessada(null)) { terminarVez(); return; }
        avisar('Primeira jogada: a carta não serviu? Dá para <b>comprar outra</b> do monte.');
        return;
      }
      terminarVez();
    } finally { ocupado = false; render(); }
  }

  async function humanoPassa() {
    if (!minhaVez() || R().fase !== 'recomprar') return;
    if (modoSala === 'conv') { enviar({ t: 'passa' }); return; }
    Mesa.naoRecomprar(P, EU);
    salvar();
    anunciar({ tipo: 'passa', j: EU });
    terminarVez();
  }

  async function humanoBate() {
    if (!P || !P.rodada || ocupado) return;
    if (podeReclamar()) {
      reclamou = true;
      // na sala, o pedido vai para a mesa, que confere quando chegar a hora da batida atravessada
      if (modoSala === 'conv') Salao.mandar({ t: 'reclama', n: evN });
      render();
      return;
    }
    if (!minhaVez() || R().fase !== 'descartar') return;
    const res = Mesa.batidaDaVez(P, EU);
    if (!res) {
      if (P.dicas) { Som.erro(); avisar('Ainda não dá para bater.'); return; }
      if (R().queimados.includes(EU)) { Som.erro(); avisar('A mão ainda não fecha. Você já está <b>queimado</b>: só compra do monte.'); return; }
      if (modoSala === 'conv') { enviar({ t: 'bate' }); return; }
      Mesa.queimar(P, EU);
      salvar();
      anunciar({ tipo: 'queimou', j: EU });
      Som.erro();
      avisar('<b>Bateu errado!</b> A mão não fechava. Você está <b>queimado</b>: até o fim da rodada, só compra do monte.');
      render();
      return;
    }
    if (modoSala === 'conv') { enviar({ t: 'bate' }); return; }
    ocupado = true;
    try {
      await baterNaMesa(EU, res);
      terminarVez();
    } finally { ocupado = false; }
  }

  // A batida: na mesa, conta e avisa a sala antes de animar.
  async function baterNaMesa(i, res, atravessado = false) {
    Mesa.bater(P, i, res, atravessado);
    salvar();
    anunciar({ tipo: 'bateu', j: i });
    await animarBatida(i);
  }

  // Sem dicas: dá para pedir a batida atravessada enquanto o outro ainda decide.
  function podeReclamar() {
    if (!P || !P.rodada || P.dicas) return false;
    const Rd = R();
    const p = Rd.pendente;
    return Rd.fase !== 'fim' && !!p && p.de !== EU && p.pegou !== EU && Rd.vez !== EU && !Rd.queimados.includes(EU) && P.jogadores[EU].vivo;
  }

  // ---------- A vez de um bot ----------
  const tempoPensar = () => (650 + Math.random() * 500) * vel();

  // A vez de um bot, em passos; cada passo olha a fase, então dá para retomar depois de
  // recarregar a página no meio da jogada.
  async function vezBot(i) {
    const Rd = R();
    if (Rd.fase === 'comprar') {
      balao(i, 'pensando');
      render();
      await pausa(tempoPensar() + (podeReclamar() ? 900 * vel() : 0) + (salaReclama() ? 1500 : 0));
      if (await botCompra(i)) return;
    }
    if (Rd.fase === 'descartar') {
      if (await botDescarta(i)) return;
    }
    if (Rd.fase === 'recomprar' && Rd.vez === i) {
      if (await rodadaAtravessada(null)) return;
      await pausa(tempoPensar() * 0.5);
      if (await botCompra(i, true)) return;
      if (Rd.fase === 'descartar' && await botDescarta(i)) return;
    }
    balao(i, '');
  }

  // Compra (do lixo ou do monte). Devolve true se a rodada acabou.
  async function botCompra(i, recompra = false) {
    const bot = cerebro(i), Rd = R();
    const v = Mesa.visao(P, i);
    let deLixo = false;
    if (!recompra && Mesa.podeLixo(P, i)) {
      const topo = Rd.lixo[Rd.lixo.length - 1];
      const bateCom = Regras.melhorBatida([...Rd.maos[i], topo], v.ctx, Rd.roleta, P.cfg, v.n, topo);
      deLixo = bot.pegaLixo(v, topo, bateCom);
    }
    if (!deLixo && Rd.pendente && !recompra) {
      if (await rodadaAtravessada(i)) return true;
    }
    const de = (deLixo ? $('#lixo') : $('#monte')).getBoundingClientRect();
    const c = Mesa.comprar(P, i, deLixo ? 'lixo' : 'monte');
    salvar();
    anunciar({ tipo: 'compra', j: i, origem: deLixo ? 'lixo' : 'monte' });
    if (c === null) return true;
    balao(i, deLixo ? `Pegou ${nome(c)}` : '');
    await animarParaLugar(i, de, deLixo ? c : null);
    balao(i, deLixo ? `Pegou ${nome(c)}` : 'pensando');
    return false;
  }

  // Com 10 cartas: bate, espera a de 10 (ganância) ou descarta. Devolve true se a rodada acabou.
  async function botDescarta(i) {
    const bot = cerebro(i), Rd = R();
    render();
    await pausa(tempoPensar() * 0.75);
    let x = null;
    const res = Mesa.batidaDaVez(P, i);
    if (res) {
      let esperar = null;
      if (res.tam === 9 && !Rd.primeira) {
        esperar = bot.ganancia(Mesa.visao(P, i), Rd.maos[i], res, Rd.deLixo ? Rd.comprada : null);
      }
      if (esperar === null && bot.bate()) {
        await baterNaMesa(i, res);
        return true;
      }
      if (esperar !== null) { x = esperar; Rd.esperas[i]++; }
    }
    if (Rd.deLixo && Rd.pendente) {
      if (await rodadaAtravessada(i)) return true;
    }
    if (x === null) x = bot.descarte(Mesa.visao(P, i), Rd.maos[i], Rd.deLixo ? Rd.comprada : null);
    Mesa.descartar(P, i, x);
    reclamou = false;
    salvar();
    anunciar({ tipo: 'descarte', j: i, c: x });
    await animarDoLugarAoLixo(i, x);
    return false;
  }

  // Alguém bate atravessado com a carta que acabou de ir para o lixo?
  // Na ordem do jogo, a partir de quem descartou; `excluir` é o jogador da vez, que já decidiu.
  async function rodadaAtravessada(excluir) {
    const Rd = R(), pend = Rd.pendente;
    if (!pend) return false;
    for (const q of Mesa.ordemAtravessar(P, excluir)) {
      const res = Mesa.batidaAtravessada(P, q);
      if (q === EU) {
        if (!P.jogadores[EU].vivo || Rd.queimados.includes(EU)) continue;
        if (P.dicas) {
          if (res && await perguntarAtravessar(pend, res)) {
            await baterNaMesa(EU, res, true);
            return true;
          }
        } else if (reclamou) {
          reclamou = false;
          if (res) {
            await baterNaMesa(EU, res, true);
            return true;
          }
          Mesa.queimar(P, EU);
          salvar();
          anunciar({ tipo: 'queimou', j: EU });
          Som.erro();
          avisar(`<b>Bateu errado!</b> O ${nome(pend.carta)} não fechava a sua mão. Você está <b>queimado</b> nesta rodada.`);
          render();
        }
        continue;
      }
      if (P.jogadores[q].remoto) {
        if (await atravessaDaSala(q, res)) return true;
        continue;
      }
      if (!res) continue;
      if (bots[q].atravessa(Mesa.visao(P, q), res)) {
        await baterNaMesa(q, res, true);
        return true;
      }
      if (bots[q].motivo() === 'ganancia') {
        // ganância: deixou a de 9 passar, atrás da de 10
        if (!Rd.deixou) Rd.deixou = P.jogadores.map(() => 0);
        Rd.deixou[q]++;
      }
    }
    reclamou = false;
    return false;
  }

  function perguntarAtravessar(pend, res) {
    const box = $('#pergunta');
    const valor = res.ganhaPartida ? 'e ganha a partida' : `e vale ${res.total} ${unidade(res.total)}`;
    box.innerHTML = `<h3>Dá para bater atravessado!</h3>
      <div class="carta-lugar"></div>
      <p>${quem(pend.de)} jogou ${nome(pend.carta)} no lixo. Com ela você bate de ${res.tam} ${valor}.</p>
      <div class="linha-botoes"><button class="botao botao-fantasma" data-r="0">Deixar passar</button><button class="botao botao-ouro" data-r="1">Bater atravessado</button></div>`;
    box.querySelector('.carta-lugar').append(Desenho.carta(pend.carta, { coringa: ctx().ehCoringa(pend.carta) }));
    box.hidden = false;
    Som.vez();
    box.querySelector('[data-r="1"]').focus();
    return new Promise(resolve => {
      perguntaResolver = resolve;
      box.onclick = e => {
        const b = e.target.closest('[data-r]');
        if (!b) return;
        box.hidden = true;
        perguntaResolver = null;
        resolve(b.dataset.r === '1');
      };
    }).then(r => { if (!P) throw CANCELADO; return r; });
  }

  // ---------- Fim da rodada e da partida ----------
  async function fimDeRodada() {
    const reg = R().resultado;
    if (contar()) registrarRodada(reg);
    anunciar({ tipo: 'fimRodada' });
    await aguardar(mostrarResultado(reg));
    // na sala, quem sai assiste até o fim: a partida acaba quando sobra um
    if (P.campeao !== null || (!modoSala && !P.jogadores[EU].vivo)) {
      if (modoSala) { anunciar({ tipo: 'fimPartida' }); localStorage.removeItem(CHAVE_SALA); }
      else registrarPartida();
      await aguardar(mostrarFim());
      return false;
    }
    return true;
  }

  function registrarRodada(reg) {
    if (!reg || reg.empate || reg.contado) return;
    reg.contado = true;
    salvar();
    NUM.rodadas++;
    if (reg.vencedor === EU) {
      NUM.batidas++;
      if (reg.tam === 10) NUM.dez++;
      if (reg.atravessado) NUM.atravessadas++;
      if (P.modo === 'premiada') NUM.melhor = Math.max(NUM.melhor, reg.total);
      for (const p of reg.premios || []) NUM.premios[p] = (NUM.premios[p] || 0) + 1;
    }
    gravar(CHAVE_NUM, NUM);
  }

  function registrarPartida() {
    if (P.contada) return;
    P.contada = true;
    // se você saiu antes do fim, a partida é decidida entre os bots na hora
    if (P.campeao === null) {
      const rand = Math.random;
      while (P.campeao === null && P.numero < 400) {
        const r = Mesa.jogarRodadaBots(P, bots.map((b, i) => b || Bots.criar('medio', rand)), rand);
        if (r && r.empate) continue;
      }
    }
    const venci = P.campeao === EU;
    NUM.partidas++;
    if (venci) NUM.vitorias++;
    NUM.modos[P.modo].p++;
    if (venci) NUM.modos[P.modo].v++;
    for (const nv of new Set(P.jogadores.filter(j => !j.humano).map(j => j.nivel))) {
      NUM.contra[nv].p++;
      if (venci) NUM.contra[nv].v++;
    }
    gravar(CHAVE_NUM, NUM);
    localStorage.removeItem(CHAVE);
  }

  // ---------- Animações ----------
  function voar({ de, para, carta = null, virar = false, paraBaixo = false, dur = 380, rot0 = 0, rot1 = 0, atraso = 0 }) {
    const w = para.width, h = para.height;
    const v = criarEl('div', 'voo');
    v.style.width = w + 'px'; v.style.height = h + 'px';
    const mk = c => { const e = c === null ? Desenho.verso() : Desenho.carta(c, { coringa: c !== null && P && P.rodada && ctx().ehCoringa(c) }); e.style.setProperty('--w', w + 'px'); return e; };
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

  const rotDe = elm => {
    const m = /rotate\((-?[\d.]+)deg\)/.exec(elm.style.transform || '');
    return m ? +m[1] : 0;
  };
  function rectLugar(i) {
    const fan = document.querySelector(`.lugar[data-i="${i}"] .leque-verso`);
    if (!fan) return document.querySelector(`.lugar[data-i="${i}"]`)?.getBoundingClientRect() || $('#centro').getBoundingClientRect();
    const ult = fan.lastElementChild;
    return (ult || fan).getBoundingClientRect();
  }

  async function animarParaLugar(i, de, carta) {
    Som.desliza();
    const para = rectLugar(i);
    const v = await aguardar(voar({ de, para, carta, paraBaixo: carta !== null, dur: 380 * vel() }));
    render();
    v.remove();
  }

  async function animarDoLugarAoLixo(i, c) {
    const de = rectLugar(i);
    balao(i, `Jogou ${nome(c)}`);
    render({ lixoSemTopo: true });
    Som.desliza();
    await animarAoLixo(de, c, true, 0);
  }

  async function animarAoLixo(de, c, virar, rot0) {
    const para = $('#lixo').getBoundingClientRect();
    const rot1 = rotLixo(R().lixo.length - 1);
    render({ lixoSemTopo: true });
    const v = await aguardar(voar({ de, para, carta: c, virar, dur: 400 * vel(), rot0, rot1 }));
    Som.pousa();
    render();
    v.remove();
  }

  const rotLixo = k => ((k * 37) % 11 - 5) * 1.6;

  async function distribuir() {
    const Rd = R();
    const n = P.jogadores.length;
    distribuindo = Array(n).fill(0);
    render();
    const monte = $('#monte');
    Som.embaralha();
    monte.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-3deg) translateX(-4px)' }, { transform: 'rotate(3deg) translateX(4px)' }, { transform: 'rotate(0)' }], { duration: 300, iterations: 3 });
    await pausa(950 * vel());
    const de = monte.getBoundingClientRect();
    const passo = 46 * vel(), dur = 300 * vel();
    const voos = [];
    let t = 0, minhas = 0;
    Rd.entrega.forEach((q, k) => {
      if (k > 0 && Rd.entrega[k - 1] !== q) t += passo * 0.9;
      const atraso = t;
      t += passo;
      const para = q === EU ? alvoMaoDistribuicao(minhas++) : rectLugar(q);
      voos.push(voar({ de, para, carta: null, dur, atraso }).then(v => {
        distribuindo[q]++;
        if (q !== EU) renderLugares();
        else renderMaoDistribuicao();
        if (k % 3 === 0) Som.pousa(0, 0.35);
        v.remove();
      }));
    });
    await aguardar(Promise.all(voos));
    distribuindo = null;
    // a vira
    const vira = $('#vira');
    const para = vira.getBoundingClientRect();
    Som.vira();
    const v = await aguardar(voar({ de: monte.getBoundingClientRect(), para, carta: Rd.vira, virar: true, dur: 520 * vel(), rot1: -4 }));
    render();
    v.remove();
  }

  // Durante a distribuição a minha mão aparece virada para baixo.
  function alvoMaoDistribuicao(k) {
    const m = $('#mao').getBoundingClientRect();
    const cw = medidas.cw, h = cw * 1.4;
    const step = Math.min(cw * 0.6, (m.width - cw) / 8);
    const x0 = m.left + (m.width - (cw + step * 8)) / 2;
    return { left: x0 + k * step, top: m.bottom - h, width: cw, height: h };
  }
  function renderMaoDistribuicao() {
    const mao = $('#mao');
    const cw = medidas.cw;
    const m = mao.getBoundingClientRect();
    const step = Math.min(cw * 0.6, (m.width - cw) / 8);
    const x0 = (m.width - (cw + step * 8)) / 2;
    mao.innerHTML = '';
    for (let k = 0; k < distribuindo[EU]; k++) {
      const c = Desenho.verso();
      c.style.transform = `translate(${x0 + k * step}px, 0)`;
      mao.append(c);
    }
  }

  async function revelarMao() {
    const els = [...$('#mao').querySelectorAll('.carta')];
    els.forEach((e, k) => e.animate([{ transform: e.style.transform + ' rotateY(90deg)', opacity: 0.6 }, { transform: e.style.transform }], { duration: 260 * vel(), delay: k * 30 * vel(), easing: 'ease-out', fill: 'backwards' }));
    Som.vira();
    await pausa((260 + els.length * 30) * vel());
  }

  async function girarRoleta() {
    const minis = [...document.querySelectorAll('#roleta .carta')];
    if (!minis.length) return;
    minis.forEach(m => { m.style.opacity = 0; });
    for (const m of minis) {
      m.style.opacity = '';
      m.animate([{ transform: 'translateY(-10px) scale(1.15)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
      Som.tique();
      await pausa(55 * vel());
    }
  }

  async function animarBatida(i) {
    const reg = R().resultado;
    balao(i, reg.tam === 10 ? 'Bateu de 10!' : 'Bateu!');
    render();
    if (i === EU) Som.bate(); else Som.perdeu();
    // as cartas de quem bateu vão para o centro
    const centro = $('#centro').getBoundingClientRect();
    const origem = i === EU ? $('#mao').getBoundingClientRect() : rectLugar(i);
    const cw = Math.min(medidas.cw * 0.7, 72), h = cw * 1.4;
    const cartas = reg.jogos.flat().map(v => v.c);
    const largura = cartas.length * cw * 0.55 + cw;
    const voos = cartas.map((c, k) => voar({
      de: i === EU ? { left: origem.left + origem.width / 2 - cw / 2, top: origem.bottom - h, width: cw, height: h } : origem,
      para: { left: centro.left + centro.width / 2 - largura / 2 + k * cw * 0.55, top: centro.top + centro.height / 2 - h / 2, width: cw, height: h },
      carta: c, virar: i !== EU, dur: 520 * vel(), atraso: k * 45 * vel(), rot1: (k - cartas.length / 2) * 1.5,
    }));
    const vs = await aguardar(Promise.all(voos));
    await pausa(900 * vel());
    vs.forEach(v => v.remove());
  }

  // ---------- Tela da mesa ----------
  function posicoes(n) {
    if (n === 1) return ['topo'];
    if (n === 2) return ['topo-dir', 'topo-esq'];
    if (n === 3) return ['dir', 'topo', 'esq'];
    return ['dir', 'topo-dir', 'topo-esq', 'esq'];
  }

  function render(op = {}) {
    if (!P || !P.rodada) return;
    renderTopo();
    renderLugares();
    renderCentro(op);
    renderInfo();
    renderMao(op);
    renderAcoes();
    renderAviso();
  }

  function renderTopo() {
    const eu = P.jogadores[EU];
    $('#topo-info').innerHTML = `<span class="rodada-txt">Rodada <b>${P.numero}</b> · ${Mesa.MODOS[P.modo].nome}${modoSala && Salao.S && !movel ? ` · sala <b>${escapar(Salao.S.codigo)}</b>` : ''}</span>
      <span class="meio-chip" title="O meio"><span class="fichinha"></span>Meio <b>${P.meio}</b></span>
      ${movel ? `<span>Você <b>${eu.pontos}</b></span>` : ''}`;
  }

  // Os lugares ficam na tela e mudam só no que mudou. Recriados a cada lance (e a cada carta da distribuição),
  // eles refaziam a entrada e piscavam, e a troca da vez perdia a transição.
  const lugares = new Map(); // i → { el, selos, fan, placa, balao, html: {} }
  function lugarEl(i) {
    const j = P.jogadores[i], Rd = R();
    let L = lugares.get(i);
    if (!L) {
      L = { el: criarEl('div', 'lugar'), selos: criarEl('div', 'selos'), fan: null, placa: criarEl('div', 'placa'), balao: null, html: {} };
      L.el.dataset.i = i;
      L.el.append(L.selos, L.placa);
      lugares.set(i, L);
    }
    const cls = 'lugar' + (Rd.vez === i && Rd.fase !== 'fim' && !distribuindo ? ' vez' : '') + (j.vivo ? '' : ' fora') + (foraDaSala.has(i) ? ' sem-sinal' : '');
    if (L.el.className !== cls) L.el.className = cls;
    const selos = [];
    if (P.dealer === i && Rd.numero) selos.push('<span class="selo dealer" title="Deu as cartas">Deu</span>');
    if (Rd.queimados.includes(i)) selos.push('<span class="selo queimado">Queimado</span>');
    if (!j.vivo) selos.push('<span class="selo fora">Fora</span>');
    const trocar = (k, alvo, html) => { if (L.html[k] !== html) { L.html[k] = html; alvo.innerHTML = html; } };
    trocar('selos', L.selos, selos.join(''));
    if (i !== EU) {
      if (!L.fan) { L.fan = criarEl('div', 'leque-verso'); L.selos.after(L.fan); }
      const qtd = distribuindo ? distribuindo[i] : Rd.maos[i].length;
      while (L.fan.children.length < qtd) L.fan.append(Desenho.verso({ pequena: true }));
      while (L.fan.children.length > qtd) L.fan.lastChild.remove();
    } else if (L.fan) { L.fan.remove(); L.fan = null; }
    const nivel = i === EU ? '<span class="nivel-chip medio">Você</span>' : foraDaSala.has(i) ? '<span class="nivel-chip caiu">Caiu</span>' : j.humano ? '<span class="nivel-chip amigo">Amigo</span>' : `<span class="nivel-chip ${j.nivel}">${Bots.PERFIS[j.nivel].nome}</span>`;
    trocar('placa', L.placa, `<span class="avatar" style="--cor:${j.cor}">${(j.nome.trim()[0] || '?').toUpperCase()}</span>
      <div class="placa-nome"><b>${escapar(j.nome)}</b>${nivel}</div>
      <div class="pontos"><b>${j.pontos}</b><small>${unidade(j.pontos)}</small></div>`);
    // O balão só nasce de novo (e pula) quando a fala muda.
    const b = baloes[i], hb = b ? (b === 'pensando' ? '<span class="pensando"><i></i><i></i><i></i></span>' : b) : '';
    if (L.html.balao !== hb) {
      L.html.balao = hb;
      L.balao?.remove(); L.balao = null;
      if (hb) { L.balao = criarEl('div', 'balao', hb); L.el.append(L.balao); }
    }
    return L.el;
  }

  // Põe os lugares numa caixa sem tirar e repor os que já estão no lugar certo (tirar e repor reinicia as animações).
  function porLugares(box, is) {
    const els = is.map(lugarEl);
    if (els.length !== box.children.length || els.some((el, k) => box.children[k] !== el)) box.replaceChildren(...els);
  }

  function renderLugares() {
    const n = P.jogadores.length - 1;
    const pos = posicoes(n);
    const topo = $('#fila-topo'), esq = $('#lado-esq'), dir = $('#lado-dir');
    if (movel) {
      const is = [];
      for (let i = n; i >= 1; i--) is.push(i);
      porLugares(topo, is); porLugares(esq, []); porLugares(dir, []);
    } else {
      const ordemTopo = ['topo-esq', 'topo', 'topo-dir'];
      const noTopo = [], noEsq = [], noDir = [];
      pos.forEach((p, k) => {
        const i = k + 1;
        if (p === 'esq') noEsq.push(i);
        else if (p === 'dir') noDir.push(i);
        else noTopo.push([ordemTopo.indexOf(p), i]);
      });
      porLugares(esq, noEsq); porLugares(dir, noDir);
      porLugares(topo, noTopo.sort((a, b) => a[0] - b[0]).map(([, i]) => i));
    }
    porLugares($('#eu'), movel ? [] : [EU]);
  }

  function renderCentro(op) {
    const Rd = R();
    const monte = $('#monte');
    monte.innerHTML = '';
    const nm = distribuindo ? Math.max(Rd.monte.length, 1) : Rd.monte.length;
    for (let k = 0; k < Math.min(3, nm); k++) {
      const c = Desenho.verso();
      c.style.transform = `translate(${-k * 1.5}px, ${-k * 1.5}px)`;
      monte.append(c);
    }
    monte.append(criarEl('span', 'contagem', String(Rd.monte.length)));
    monte.append(criarEl('span', 'rotulo-pilha', 'Monte'));
    const vira = $('#vira');
    vira.innerHTML = '';
    if (!distribuindo) vira.append(Desenho.carta(Rd.vira));
    const lixo = $('#lixo');
    lixo.innerHTML = '';
    const ate = Rd.lixo.length - (op.lixoSemTopo ? 1 : 0);
    for (let k = Math.max(0, ate - 3); k < ate; k++) {
      const c = Desenho.carta(Rd.lixo[k], { coringa: ctx().ehCoringa(Rd.lixo[k]) });
      c.style.transform = `rotate(${rotLixo(k)}deg)`;
      lixo.append(c);
    }
    lixo.append(criarEl('span', 'rotulo-pilha', 'Lixo'));

    const minha = minhaVez();
    const comprar = minha && (Rd.fase === 'comprar' || Rd.fase === 'recomprar');
    monte.classList.toggle('ativa', comprar);
    const lixoOk = minha && Rd.fase === 'comprar' && Rd.lixo.length > 0 && Mesa.podeLixo(P, EU);
    lixo.classList.toggle('ativa', lixoOk);
    lixo.classList.toggle('boa', lixoOk && P.dicas && !!lembrar('lixo', bateComLixo));
    lixo.classList.toggle('alvo', minha && Rd.fase === 'descartar' && selecionada !== null);
    monte.setAttribute('aria-label', `Monte, ${Rd.monte.length} cartas${comprar ? ': comprar' : ''}`);
    lixo.setAttribute('aria-label', Rd.lixo.length ? `Lixo: ${Regras.nomeLongo(Rd.lixo[Rd.lixo.length - 1])}` : 'Lixo vazio');
  }

  function bateComLixo() {
    const Rd = R();
    if (!Rd.lixo.length) return null;
    const topo = Rd.lixo[Rd.lixo.length - 1];
    return Regras.melhorBatida([...Rd.maos[EU], topo], ctx(), Rd.roleta, P.cfg, Mesa.vivos(P).length, topo);
  }

  function renderInfo() {
    const Rd = R(), cx = ctx();
    const cor = $('#coringas');
    const nomes = cx.jokerVale.map(nome).join(' ou ');
    // Os quadros só são refeitos quando o que mostram muda (refeitos a cada lance, o brilho dos coringas recomeçava aos pulos).
    const kc = JSON.stringify([nomes, cx.jt1, cx.jt2, Rd.vira]);
    if (cor.dataset.html !== kc) {
      cor.dataset.html = kc;
      cor.innerHTML = `<div class="bloco-titulo"><b>Coringas</b><small>O Joker vale ${nomes}</small></div>`;
      const leque = criarEl('div', 'mini-leque');
      [cx.jt1, cx.jt1, cx.jt2, cx.jt2, Rd.vira].forEach(c => leque.append(Desenho.carta(c, { pequena: true, coringa: true })));
      leque.append(Desenho.carta(JOKER, { pequena: true }));
      cor.append(leque);
    }

    const rol = $('#roleta');
    const mao = Rd.maos[EU];
    const tem = j => {
      const precisa = new Map();
      for (const s of j.slots) precisa.set(s, (precisa.get(s) || 0) + 1);
      for (const [s, k] of precisa) if (mao.filter(c => c === s).length < k) return false;
      return true;
    };
    const ativa = !!(P.cfg.roleta.ativa && !distribuindo && Rd.roleta);
    const ids = ativa ? [...Rd.roleta.trincas, ...(Rd.roleta.quadra !== null ? [Rd.roleta.quadra] : [])] : [];
    const kr = JSON.stringify(ativa ? [P.cfg.roleta.pontosTrinca, P.cfg.roleta.pontosQuadra, ids, ids.map(id => !!(P.dicas && tem(Regras.JOGOS[id])))] : 0);
    if (rol.dataset.html === kr) return;
    rol.dataset.html = kr;
    rol.innerHTML = '';
    if (!ativa) return;
    rol.innerHTML = `<div class="bloco-titulo"><b>Roleta</b><small>+${P.cfg.roleta.pontosTrinca} por trinca, +${P.cfg.roleta.pontosQuadra} a quadra na de 10. Sem coringa.</small></div>`;
    const jogos = criarEl('div', 'mini-jogos');
    ids.forEach((id, k) => {
      const j = Regras.JOGOS[id];
      const g = criarEl('div', 'mini-jogo' + (k === 3 ? ' quadra' : '') + (P.dicas && tem(j) ? ' feito' : ''));
      g.title = j.slots.map(nomeCarta).join(' ');
      for (const s of j.slots) g.append(Desenho.carta(s, { pequena: true }));
      jogos.append(g);
    });
    rol.append(jogos);
  }

  // ---------- A minha mão ----------
  let modoArrumar = 'jogos';
  const autoArrumar = () => (P.ui?.modo || modoArrumar) !== 'livre';

  // Deixa a lista da tela com as mesmas cartas da mão (sem mudar a ordem do que ficou).
  function sincronizar() {
    const mao = R().maos[EU].slice();
    const novos = [];
    for (const s of slots) {
      const k = mao.indexOf(s.c);
      if (k >= 0) { mao.splice(k, 1); novos.push(s); }
    }
    for (const c of mao) novos.push({ id: proxId++, c });
    slots = novos;
  }

  const MODOS_ARRUMAR = { jogos: 'Por jogos', naipe: 'Por naipe', valor: 'Por valor', livre: 'Do seu jeito' };
  let grupos = null; // tamanhos dos grupos para deixar um respiro entre eles
  function arrumar(modo, quieto = false) {
    if (!P || !P.rodada) return;
    modoArrumar = modo;
    P.ui = { ...(P.ui || {}), modo };
    const cx = ctx();
    const peso = c => (c === JOKER ? 999 : cx.ehCoringa(c) ? 900 + c : 0);
    grupos = null;
    if (modo === 'jogos') {
      const g = Busca.agrupar(slots.map(s => s.c), cx);
      const ordem = [...g.grupos.flat(), ...g.soltas];
      const usados = new Set();
      slots = ordem.map(c => { const s = slots.find(x => x.c === c && !usados.has(x.id)); usados.add(s.id); return s; });
      grupos = g.grupos.map(x => x.length);
    } else if (modo === 'naipe') {
      slots.sort((a, b) => peso(a.c) - peso(b.c) || Regras.naipeDe(a.c) - Regras.naipeDe(b.c) || Regras.valorDe(a.c) - Regras.valorDe(b.c));
    } else if (modo === 'valor') {
      slots.sort((a, b) => peso(a.c) - peso(b.c) || Regras.valorDe(a.c) - Regras.valorDe(b.c) || Regras.naipeDe(a.c) - Regras.naipeDe(b.c));
    }
    if (!quieto) { salvar(); render(); Som.desliza(); }
  }

  function layoutMao(n) {
    const cw = medidas.cw, W = medidas.maoW;
    const nGr = grupos ? grupos.filter(x => x > 0).length : 0;
    const respiro = grupos ? cw * 0.22 : 0;
    const passoIdeal = cw * (movel ? 0.62 : 0.8);
    let passo = n > 1 ? Math.min(passoIdeal, (W - cw - respiro * nGr) / (n - 1)) : 0;
    passo = Math.max(passo, cw * 0.28);
    const xs = [];
    let x = 0, k = 0, fimGrupo = new Set();
    if (grupos) { let acc = 0; for (const g of grupos) { acc += g; fimGrupo.add(acc); } }
    for (let i = 0; i < n; i++) {
      xs.push(x);
      x += passo + (fimGrupo.has(i + 1) && i + 1 < n ? respiro : 0);
      k++;
    }
    const total = (xs[n - 1] || 0) + cw;
    const x0 = Math.max(0, (W - total) / 2);
    const meio = (n - 1) / 2;
    // leque: as do meio um pouco mais altas, as das pontas inclinadas
    return xs.map((xx, i) => {
      const d = meio ? (i - meio) / meio : 0;
      return { x: x0 + xx, y: (movel ? 5 : 9) * (d * d - 1), rot: d * (movel ? 3 : 4.5) };
    });
  }

  const elsMao = new Map();
  function elDaMao(id) { return elsMao.get(id); }

  function renderMao(op = {}) {
    if (distribuindo) return;
    const mao = $('#mao');
    if (mao.querySelector('.verso')) mao.innerHTML = '';
    const Rd = R();
    sincronizarSeMudou();
    const cx = ctx();
    const vivos = new Set(slots.map(s => s.id));
    for (const [id, e] of elsMao) if (!vivos.has(id)) { e.remove(); elsMao.delete(id); }
    const pos = layoutMao(slots.length);
    const podeDescartar = minhaVez() && Rd.fase === 'descartar';
    mao.classList.toggle('pode', podeDescartar);
    slots.forEach((s, i) => {
      let e = elsMao.get(s.id);
      if (!e) {
        e = Desenho.carta(s.c, { coringa: cx.ehCoringa(s.c), tag: 'button' });
        e.dataset.id = s.id;
        e.type = 'button';
        elsMao.set(s.id, e);
        mao.append(e);
      }
      const p = pos[i];
      const sobe = (s.id === selecionada ? -22 : 0) + (s.id === sugerida ? -6 : 0);
      e.style.zIndex = i + 1;
      if (!e.classList.contains('arrastando')) e.style.transform = `translate(${p.x}px, ${p.y + sobe}px) rotate(${p.rot}deg)`;
      e.style.setProperty('--sobe', `${sobe}px`);
      e.classList.toggle('sel', s.id === selecionada);
      e.classList.toggle('nova', s.id === novaId);
      e.classList.toggle('sugerida', s.id === sugerida);
      e.style.visibility = op.esconder === s.id ? 'hidden' : '';
      e.tabIndex = podeDescartar ? 0 : -1;
    });
  }

  function sincronizarSeMudou() {
    const a = slots.map(s => s.c).sort((x, y) => x - y).join();
    const b = R().maos[EU].slice().sort((x, y) => x - y).join();
    if (a !== b) { sincronizar(); if (autoArrumar()) arrumar(P.ui?.modo || modoArrumar, true); }
  }

  function renderAcoes() {
    const Rd = R();
    const minha = minhaVez();
    const bater = $('#b-bater');
    const reclamar = podeReclamar();
    const descartando = minha && Rd.fase === 'descartar';
    const res = descartando ? minhaBatida() : null;
    bater.classList.toggle('atravessa', reclamar);
    bater.textContent = reclamar ? (reclamou ? 'Pediu!' : 'Bater atravessado') : 'Bater';
    bater.disabled = reclamar ? reclamou : !(descartando && (!P.dicas || res));
    bater.classList.toggle('brilha', !!(P.dicas && res));
    $('#b-dica').hidden = !P.dicas;
    $('#b-dica').disabled = !minha;
    const recompra = minha && Rd.fase === 'recomprar';
    $('#b-outra').hidden = !recompra;
    $('#b-passar').hidden = !recompra;
    $('#t-arrumar').textContent = movel ? '' : MODOS_ARRUMAR[P.ui?.modo || modoArrumar] || 'Arrumar';
  }

  let avisoFixo = null, avisoAte = 0;
  function avisar(html, ms = 4200) {
    avisoFixo = html.startsWith('<span') ? html : `<span>${html}</span>`;
    avisoAte = Date.now() + ms;
    renderAviso();
    setTimeout(() => { if (Date.now() >= avisoAte) { avisoFixo = null; if (P && P.rodada) renderAviso(); } }, ms + 30);
  }

  function renderAviso() {
    const box = $('#aviso');
    const Rd = R();
    let html;
    if (avisoFixo && Date.now() < avisoAte) html = avisoFixo;
    else if (distribuindo) html = `<span>${escapar(quem(P.dealer))} está dando as cartas…</span>`;
    else if (Rd.fase === 'fim') html = '';
    else if (Rd.vez === EU) {
      const queimado = Rd.queimados.includes(EU) ? ' <span class="falta">queimado: só monte</span>' : '';
      if (Rd.fase === 'comprar') {
        let falta = '';
        if (P.dicas) {
          const b = lembrar('lixo', bateComLixo);
          if (b && Mesa.podeLixo(P, EU)) falta = ` <span class="falta">o <b>${nome(Rd.lixo[Rd.lixo.length - 1])}</b> do lixo fecha a sua mão</span>`;
          else {
            const f = lembrar('falta', () => Busca.falta(Rd.maos[EU], ctx()));
            const d = f.d9;
            falta = d === 0 ? ' <span class="falta"><b>pronta</b>: qualquer carta bate de 9</span>' : ` <span class="falta">falta${d > 1 ? 'm' : ''} <b>${d}</b> carta${d > 1 ? 's' : ''} para bater</span>`;
          }
        }
        html = `<span><span class="forte">Sua vez.</span> Compre do monte${Rd.lixo.length && Mesa.podeLixo(P, EU) ? ' ou do lixo' : ''}.${falta}${queimado}</span>`;
      } else if (Rd.fase === 'recomprar') {
        html = '<span>Primeira jogada: <b>compre outra</b> do monte ou passe a vez.</span>';
      } else {
        const res = P.dicas && minhaBatida();
        if (res) html = `<span><span class="forte">Dá para bater de ${res.tam}!</span> Vale ${res.ganhaPartida ? 'a partida' : `${res.total} ${unidade(res.total)}`}.</span>`;
        else html = `<span>Escolha a carta para descartar${movel ? '' : ': toque nela e toque de novo, ou arraste até o lixo'}.${queimado}</span>`;
      }
    } else {
      const reclamar = podeReclamar();
      html = `<span>Vez de <b>${escapar(quem(Rd.vez))}</b>.${reclamar ? ' Se o lixo fecha a sua mão, toque em <b>Bater atravessado</b>.' : ''}</span>`;
    }
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }

  function balao(i, txt) {
    if (txt) baloes[i] = txt; else delete baloes[i];
    if (P && P.rodada) renderLugares();
  }

  const escapar = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- Dica ----------
  const conselheiro = Bots.criar('dificil', () => 0.5, 1);
  function dica() {
    if (!minhaVez() || !P.dicas) return;
    const Rd = R();
    const v = Mesa.visao(P, EU);
    sugerida = null;
    $('#monte').classList.remove('dica'); $('#lixo').classList.remove('dica');
    if (Rd.fase === 'comprar') {
      if (Rd.lixo.length && Mesa.podeLixo(P, EU)) {
        const topo = Rd.lixo[Rd.lixo.length - 1];
        const b = bateComLixo();
        if (b) { avisar(`Pegue o <b>${nome(topo)}</b> do lixo: com ele você bate de ${b.tam}.`, 6000); return; }
        if (conselheiro.pegaLixo(v, topo, null)) { avisar(`Pegue o <b>${nome(topo)}</b> do lixo: ele encaixa nos seus jogos.`, 6000); return; }
        avisar(`O <b>${nome(topo)}</b> do lixo não ajuda. Compre do monte.`, 6000);
        return;
      }
      avisar('Compre do monte.', 4000);
      return;
    }
    if (Rd.fase === 'recomprar') { avisar('Compre outra: na primeira jogada, quem começa pode trocar a carta.', 5000); return; }
    const res = Mesa.batidaDaVez(P, EU);
    if (res) {
      let extra = '';
      if (res.tam === 9) {
        const espera = Rd.primeira ? null : conselheiro.ganancia(v, Rd.maos[EU], res, Rd.deLixo ? Rd.comprada : null);
        if (espera !== null) {
          const s = slots.find(x => x.c === espera);
          if (s) sugerida = s.id;
          extra = ` Ou, com ganância: descarte o <b>${nome(espera)}</b> e espere a de 10, que vale o dobro.`;
        }
      }
      avisar(`<b>Dá para bater de ${res.tam}!</b> Toque em Bater.${extra}`, 7000);
      render();
      return;
    }
    const x = conselheiro.descarte(v, Rd.maos[EU], Rd.deLixo ? Rd.comprada : null);
    const s = slots.find(k => k.c === x);
    if (s) { sugerida = s.id; selecionada = null; }
    const g = Busca.agrupar(Rd.maos[EU], ctx());
    const solta = g.soltas.includes(x);
    avisar(solta ? `Descarte o <b>${nome(x)}</b>: ele não entra em nenhum jogo.` : `Descarte o <b>${nome(x)}</b>: é a carta que menos faz falta.`, 6000);
    render();
  }

  // ---------- Mexer na mão: tocar, arrastar, teclado ----------
  let arrasto = null;
  function aoApertar(e) {
    const card = e.target.closest('.carta[data-id]');
    if (!card || !P || !P.rodada || distribuindo) return;
    const id = +card.dataset.id;
    arrasto = { id, x0: e.clientX, y0: e.clientY, el: card, mexeu: false, ptr: e.pointerId, base: card.style.transform };
    card.setPointerCapture?.(e.pointerId);
  }
  function aoMover(e) {
    if (!arrasto || e.pointerId !== arrasto.ptr) return;
    const dx = e.clientX - arrasto.x0, dy = e.clientY - arrasto.y0;
    if (!arrasto.mexeu && Math.hypot(dx, dy) < 7) return;
    if (!arrasto.mexeu) {
      arrasto.mexeu = true;
      arrasto.el.classList.add('arrastando');
      const m = $('#mao').getBoundingClientRect(), r = arrasto.el.getBoundingClientRect();
      arrasto.ox = arrasto.x0 - r.left; arrasto.oy = arrasto.y0 - r.top;
      // Medidas tiradas uma vez só, no começo: medir a cada movimento obrigava o navegador a refazer a página no meio do arraste.
      arrasto.m = m; arrasto.h = arrasto.el.offsetHeight; arrasto.lixo = $('#lixo').getBoundingClientRect();
    }
    const { m } = arrasto;
    arrasto.el.style.transform = `translate(${e.clientX - m.left - arrasto.ox}px, ${e.clientY - arrasto.oy - (m.bottom - arrasto.h)}px) rotate(0deg) scale(1.04)`;
    const lixo = $('#lixo');
    const sobreLixo = dentro(e, arrasto.lixo, 24);
    lixo.classList.toggle('alvo', sobreLixo && minhaVez() && R().fase === 'descartar');
    // reordena enquanto arrasta
    const novo = indicePorX(e.clientX - m.left - arrasto.ox + medidas.cw / 2);
    const atual = slots.findIndex(s => s.id === arrasto.id);
    if (!sobreLixo && novo !== atual && Math.abs(e.clientY - (m.top + m.height / 2)) < m.height) {
      const [s] = slots.splice(atual, 1);
      slots.splice(novo, 0, s);
      grupos = null;
      renderMao();
    }
  }
  function aoSoltar(e) {
    if (!arrasto || e.pointerId !== arrasto.ptr) return;
    const a = arrasto;
    arrasto = null;
    a.el.classList.remove('arrastando');
    $('#lixo').classList.remove('alvo');
    if (a.mexeu) {
      if (dentro(e, $('#lixo').getBoundingClientRect(), 24) && minhaVez() && R().fase === 'descartar') {
        humanoDescarta(a.id);
        return;
      }
      P.ui = { ...(P.ui || {}), modo: 'livre' };
      modoArrumar = 'livre';
      grupos = null;
      salvar();
      render();
      return;
    }
    tocarCarta(a.id);
  }
  const dentro = (e, r, folga = 0) => e.clientX >= r.left - folga && e.clientX <= r.right + folga && e.clientY >= r.top - folga && e.clientY <= r.bottom + folga;
  function indicePorX(x) {
    const pos = layoutMao(slots.length);
    let melhor = 0, d = Infinity;
    pos.forEach((p, i) => { const dd = Math.abs(p.x + medidas.cw / 2 - x); if (dd < d) { d = dd; melhor = i; } });
    return melhor;
  }
  function tocarCarta(id) {
    if (!minhaVez()) { if (P && R().vez === EU && !ocupado) { /* nada */ } return; }
    const Rd = R();
    if (Rd.fase !== 'descartar') {
      if (Rd.fase === 'comprar') avisar('Primeiro compre uma carta: toque no monte ou no lixo.', 2500);
      return;
    }
    if (selecionada === id) { humanoDescarta(id); return; }
    selecionada = id;
    Som.tique();
    render();
  }

  function teclado(e) {
    if (!P || !P.rodada || $('#mesa').hidden || !$('#camada').hidden) return;
    if (e.target.matches('input, textarea')) return;
    const k = e.key.toLowerCase();
    if (!$('#pergunta').hidden) return;
    if (k === 'm') humanoCompra('monte');
    else if (k === 'l') humanoCompra('lixo');
    else if (k === 'b') humanoBate();
    else if (k === 'd') dica();
    else if (k === 'a') cicloArrumar();
    else if (k === 'p' && R().fase === 'recomprar') humanoPassa();
    else if ((k === 'arrowright' || k === 'arrowleft') && minhaVez() && R().fase === 'descartar') {
      const i = slots.findIndex(s => s.id === selecionada);
      const n = slots.length;
      const j = i < 0 ? (k === 'arrowright' ? 0 : n - 1) : (i + (k === 'arrowright' ? 1 : -1) + n) % n;
      selecionada = slots[j].id;
      render();
      e.preventDefault();
    } else if ((k === 'enter' || k === ' ') && selecionada !== null && minhaVez() && R().fase === 'descartar') {
      e.preventDefault();
      humanoDescarta(selecionada);
    }
  }

  function cicloArrumar() {
    if (!P || !P.rodada) return;
    const ordem = P.dicas ? ['jogos', 'naipe', 'valor'] : ['naipe', 'valor'];
    const atual = P.ui?.modo || modoArrumar;
    const prox = ordem[(ordem.indexOf(atual) + 1) % ordem.length];
    arrumar(prox);
    avisar(`Mão arrumada: <b>${MODOS_ARRUMAR[prox].toLowerCase()}</b>.`, 1800);
  }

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

  function mostrarResultado(reg) {
    return new Promise(resolve => {
      if (reg.empate) {
        const j = abrirJanela(`<h2>Ninguém bateu</h2><p class="sub">O monte acabou duas vezes e a rodada ficou sem vencedor. Ninguém ganha nem perde nada.</p><div class="rodape"><button class="botao botao-ouro">${modoSala === 'conv' ? 'Ver a mesa' : 'Próxima rodada'}</button></div>`, { estreita: true, fechar: false });
        j.querySelector('.botao-ouro').onclick = () => { fecharJanela(); resolve(); };
        return;
      }
      const eu = reg.vencedor === EU;
      const titulo = eu ? `Você bateu de <span class="ouro">${reg.tam}</span>!` : `${escapar(P.jogadores[reg.vencedor].nome)} bateu de <span class="ouro">${reg.tam}</span>`;
      const como = reg.atravessado ? 'Batida atravessada, com a carta do lixo.' : reg.vezes ? `Na ${reg.vezes}ª vez de jogar.` : '';
      const esperou = R().esperas, deixou = R().deixou || esperou.map(() => 0), w = reg.vencedor;
      const vezes = n => `${n} vez${n > 1 ? 'es' : ''}`;
      const partes = [esperou[w] ? `tinha a de 9 pronta e esperou ${vezes(esperou[w])}` : '', deixou[w] ? `deixou passar a de 9 atravessada ${vezes(deixou[w])}` : ''].filter(Boolean);
      const ganancia = partes.length ? ` Ganância: ${partes.join(' e ')}${reg.tam === 10 ? ', e valeu a pena.' : '.'}` : '';
      const arrisc = esperou.map((n, q) => ((n || deixou[q]) && q !== w ? q : -1)).filter(q => q >= 0);
      const arriscou = arrisc.length ? ` ${arrisc.map(q => escapar(quem(q))).join(' e ')} ${arrisc.length > 1 ? 'tiveram' : 'teve'} a de 9 e ${arrisc.length > 1 ? 'arriscaram' : 'arriscou'} esperar a de 10.` : '';
      const j = abrirJanela(`<h2 class="titulo-batida">${titulo}</h2><p class="sub">${como}${ganancia}${arriscou}</p>
        <div class="mao-batida"></div>
        <h3>A conta</h3><div class="contas"></div>
        <h3>Placar</h3><div class="placar-lista"></div>
        <div class="meio-linha"></div>
        <div class="rodape"><button class="botao botao-ouro"></button></div>`, { fechar: false });
      const mb = j.querySelector('.mao-batida');
      const nomes = reg.jogos.map(g => {
        const iguais = g.every(v => Regras.valorDe(v.r) === Regras.valorDe(g[0].r));
        return `${g.length === 4 ? 'Dobra' : 'Trinca'} ${iguais ? 'de iguais' : 'em sequência'}`;
      });
      reg.jogos.forEach((g, k) => {
        const box = criarEl('div', 'jogo-feito' + (reg.roletaFeita.includes(k) ? ' roleta' : ''));
        box.style.animationDelay = `${k * 0.12}s`;
        const cs = criarEl('div', 'jogo-cartas');
        g.forEach(v => cs.append(Desenho.carta(v.c, { pequena: true, coringa: v.s || ctx().ehCoringa(v.c), vale: v.s ? v.r : null })));
        box.append(cs, criarEl('span', 'jogo-nome', reg.roletaFeita.includes(k) ? `${nomes[k]} da roleta` : nomes[k]));
        mb.append(box);
      });
      if (reg.descarte != null) {
        const box = criarEl('div', 'jogo-feito descartada');
        const cs = criarEl('div', 'jogo-cartas');
        cs.append(Desenho.carta(reg.descarte, { pequena: true }));
        box.append(cs, criarEl('span', 'jogo-nome', 'Descartou'));
        mb.append(box);
      }
      const contas = j.querySelector('.contas');
      reg.linhas.forEach((l, k) => {
        const cor = l.nivel && Regras.NIVEIS[l.nivel] ? Regras.NIVEIS[l.nivel].cor : null;
        const linha = criarEl('div', 'conta', `<span class="rot">${cor && k > 0 ? `<span class="medalha" style="color:${cor};background:${cor}"></span>` : ''}${escapar(l.rotulo)}${l.detalhe ? ` <span class="det">${escapar(l.detalhe)}</span>` : ''}</span><span class="val">${l.ganha ? 'Ganha!' : `+${l.pontos}`}</span>`);
        linha.style.animationDelay = `${0.2 + k * 0.12}s`;
        contas.append(linha);
        if (k > 0) Som.premio(0.3 + k * 0.12);
      });
      if (reg.linhas.length > 1) {
        const t = criarEl('div', 'conta total', `<span class="rot">Total</span><span class="val">${reg.ganhaPartida ? 'Ganha a partida' : `${reg.total} ${unidade(reg.total)}`}</span>`);
        t.style.animationDelay = `${0.2 + reg.linhas.length * 0.12}s`;
        contas.append(t);
      }
      const lista = j.querySelector('.placar-lista');
      const ordem = P.jogadores.map((_, i) => i).sort((a, b) => P.jogadores[b].pontos - P.jogadores[a].pontos || a - b);
      ordem.forEach((i, k) => {
        const jg = P.jogadores[i], ef = reg.efeitos[i];
        const linha = criarEl('div', 'placar-linha' + (ef.saiu || !jg.vivo ? ' saiu' : ''));
        linha.style.animationDelay = `${0.3 + k * 0.06}s`;
        const delta = ef.delta > 0 ? `<span class="delta mais">+${ef.delta}</span>` : ef.delta < 0 ? `<span class="delta menos">${ef.delta}</span>` : '<span class="delta"></span>';
        linha.innerHTML = `<span class="avatar p" style="--cor:${jg.cor}">${(jg.nome.trim()[0] || '?').toUpperCase()}</span>
          <span class="nome">${escapar(jg.nome)}${i === EU ? ' <small>(você)</small>' : ''}${ef.saiu ? ' <span class="saiu-selo">saiu</span>' : ''}</span>${delta}<span class="tot">${jg.pontos}</span>`;
        lista.append(linha);
      });
      const fase = reg.meioDepois > 0 ? `Subida: sobram <b>${reg.meioDepois}</b> no meio.` : reg.meioAntes > 0 ? '<b>O meio acabou</b>: agora é a descida, e quem bate tira de cada um.' : 'Descida: quem bate tira de cada um. Quem zera, sai.';
      j.querySelector('.meio-linha').innerHTML = `<span class="fichinha"></span><span>${fase}</span>`;
      const b = j.querySelector('.rodape .botao-ouro');
      const acabou = P.campeao !== null || (!modoSala && !P.jogadores[EU].vivo);
      b.textContent = acabou ? 'Ver o final' : 'Próxima rodada';
      // quem entrou na sala só olha: quem criou a sala segue para a próxima rodada
      if (modoSala === 'conv') {
        b.textContent = 'Ver a mesa';
        b.className = 'botao botao-fantasma';
        b.insertAdjacentHTML('beforebegin', `<span class="espera-dono">Esperando ${escapar(Salao.S?.lobby?.dono || 'quem criou a sala')} seguir.</span>`);
      }
      b.onclick = () => { fecharJanela(); resolve(); };
      setTimeout(() => b.focus(), 300);
      if (reg.efeitos[EU].delta > 0) for (let k = 0; k < Math.min(reg.efeitos[EU].delta, P.modo === 'classica' ? 3 : 4); k++) Som.ficha(0.5 + k * 0.09);
    });
  }

  function mostrarFim() {
    return new Promise(resolve => {
      const venci = P.campeao === EU;
      const camp = P.jogadores[P.campeao];
      const minhas = P.historico.filter(h => h.vencedor === EU);
      const html = `<h2 class="titulo-batida">${venci ? 'Você <span class="ouro">venceu</span> a partida!' : P.jogadores[EU].vivo ? `${escapar(camp.nome)} venceu` : `Você saiu. ${escapar(camp.nome)} venceu`}</h2>
        <p class="sub">${P.numero} rodada${P.numero > 1 ? 's' : ''} na ${Mesa.MODOS[P.modo].nome.toLowerCase()}. Você bateu ${minhas.length} vez${minhas.length === 1 ? '' : 'es'}${minhas.length ? `, ${minhas.filter(h => h.tam === 10).length} de 10` : ''}.</p>
        <h3>Placar final</h3><div class="placar-lista"></div>
        ${modoSala === 'conv' ? `<p class="sub espera-dono">Esperando ${escapar(Salao.S?.lobby?.dono || 'quem criou a sala')} decidir: jogar de novo ou voltar para a sala.</p><div class="rodape"><button class="botao botao-fantasma" data-a="sair">Sair da sala</button></div>`
          : modoSala ? '<div class="rodape"><button class="botao botao-fantasma" data-a="sala">Voltar para a sala</button><button class="botao botao-ouro" data-a="denovo">Jogar de novo</button></div>'
          : '<div class="rodape"><button class="botao botao-fantasma" data-a="inicio">Mudar a mesa</button><button class="botao botao-ouro" data-a="denovo">Jogar de novo</button></div>'}`;
      const j = abrirJanela(html, { fechar: false });
      const lista = j.querySelector('.placar-lista');
      P.jogadores.map((_, i) => i).sort((a, b) => (b === P.campeao) - (a === P.campeao) || P.jogadores[b].pontos - P.jogadores[a].pontos).forEach((i, k) => {
        const jg = P.jogadores[i];
        const linha = criarEl('div', 'placar-linha' + (i === P.campeao ? ' campeao' : !jg.vivo ? ' saiu' : ''));
        linha.style.animationDelay = `${0.2 + k * 0.08}s`;
        linha.innerHTML = `<span class="avatar p" style="--cor:${jg.cor}">${(jg.nome.trim()[0] || '?').toUpperCase()}</span>
          <span class="nome">${escapar(jg.nome)}${i === EU ? ' <small>(você)</small>' : jg.humano ? ' <small>amigo</small>' : ` <small>${Bots.PERFIS[jg.nivel].nome}</small>`}</span><span class="delta">${i === P.campeao ? '🏆' : ''}</span><span class="tot">${jg.pontos}</span>`;
        lista.append(linha);
      });
      if (venci) { Som.vitoria(); confete(); }
      j.onclick = e => {
        const b = e.target.closest('[data-a]');
        if (!b) return;
        fecharJanela();
        resolve();
        if (modoSala === 'conv') { abandonar(); modoSala = null; Salao.sair(); return; }
        if (modoSala) {
          if (b.dataset.a === 'denovo') Salao.comecar();
          else { abandonar(); modoSala = null; Salao.voltarSala(); }
          return;
        }
        if (b.dataset.a === 'denovo') novaPartida();
        else { abandonar(); mostrar('inicio'); }
      };
    });
  }

  function confete() {
    const box = criarEl('div', 'confete');
    const cores = ['#f2c14e', '#e0566a', '#6fe0a6', '#7dd3fc', '#c084fc', '#fff'];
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

  // ---------- Regras, prêmios, números e menu ----------
  const REGRAS = [
    ['O jogo', [
      'Dois baralhos com os Jokers: 108 cartas. Cada jogador recebe 9 cartas, de 3 em 3.',
      'O jogo anda para a direita (sentido anti-horário). O jogador à direita de quem deu as cartas começa, e na rodada seguinte quem começou passa a dar as cartas.',
      'O objetivo é bater: arrumar a mão toda em jogos antes dos outros.',
    ]],
    ['A vira e os coringas', [
      'Depois de dar as cartas, vira-se uma carta do monte: a vira. Se sair Joker, vira outra.',
      'Coringas valem qualquer carta: as 4 cartas do valor seguinte ao da vira, na mesma cor dela, e o espelho (a outra cópia da vira). São 5 por rodada. Depois do K vem o Ás.',
      'Exemplo: vira 6♠ → coringas 7♠ 7♣ (duas de cada) e o outro 6♠.',
      'O Joker não vale tudo: vale a carta do coringa (valor seguinte ao da vira, na cor da vira), em qualquer uma das duas pintas. Com vira 7♥, o Joker vale 8♥ ou 8♦.',
    ]],
    ['Os jogos', [
      'Trinca (3 cartas): sequência da mesma pinta (4♥ 5♥ 6♥) ou três iguais de pintas diferentes (9♠ 9♥ 9♦).',
      'Dobra (4 cartas), só na batida de 10: sequência de 4 (4♥ 5♥ 6♥ 7♥) ou três pintas diferentes mais uma repetida (9♠ 9♠ 9♥ 9♦). Quatro pintas diferentes não vale.',
      'O Ás pode ser a carta mais baixa (A 2 3) ou a mais alta (Q K A), mas não dá a volta (K A 2 não vale).',
    ]],
    ['A jogada', [
      'Na sua vez: compre uma carta (do monte ou a de cima do lixo) e descarte uma.',
      'A carta que você pegou do lixo não pode voltar para o lixo na mesma jogada.',
      'Primeira jogada da rodada: se a carta comprada não servir, quem começa descarta ela e pode comprar outra do monte.',
      'Se o monte acabar, o lixo (menos a carta de cima) é embaralhado e vira o monte.',
    ]],
    ['Bater', [
      'Bater de 9: 3 trincas, descartando a 10ª carta.',
      'Bater de 10: 2 trincas e 1 dobra, descendo as 10 cartas.',
      'Só quem bate marca. Quem não bateu perde o que estava montando.',
      'Sem dicas, quem bate com a mão errada fica queimado: até o fim da rodada só compra do monte (e não bate atravessado).',
    ]],
    ['Bater atravessado', [
      'Se alguém joga no lixo a carta que falta para você bater, você pode bater com ela fora da sua vez. A carta tem que entrar na batida.',
      'A preferência é do jogador da vez. Se ele for no monte, ou pegar a carta e não bater, os outros podem bater atravessado, e quem está mais perto de quem descartou (na ordem do jogo) tem a preferência.',
      'Com as dicas ligadas, o jogo pergunta quando dá. Sem dicas, fique de olho no lixo e toque em Bater atravessado enquanto o outro ainda decide.',
    ]],
    ['Pontos na Clássica', [
      'O meio começa com 7 tentos. Bater de 9 puxa 1 tento; bater de 10 puxa 2.',
      'Se a batida vale mais do que sobrou no meio, você puxa o que sobrou e o resto desce de cada um dos outros.',
      'Quando o meio acaba, quem está sem tento sai. Daí em diante, quem bate tira o valor da batida de cada um dos outros, e quem zera sai.',
      'Ganha quem sobrar por último. Exemplo com 4 na mesa: três batem de 10 (2 tentos cada) e sobra 1 no meio. O quarto bate de 10: puxa esse 1 e tira 1 de cada um, e todo mundo fica com 1.',
    ]],
    ['Pontos na Premiada', [
      'O meio começa com 100 pontos. Bater de 9 vale 10, bater de 10 vale 20, mais os prêmios e a roleta.',
      'A subida e a descida funcionam como na Clássica: quem bate puxa do meio e, quando ele acaba, tira de cada um.',
      'Os prêmios e a roleta estão em Prêmios.',
    ]],
  ];

  function janelaRegras() {
    const html = `<h2>Regras da Caxeta</h2><p class="sub">As regras da casa, as mesmas do placar.</p>` +
      REGRAS.map(([t, itens]) => `<div class="regras-sec"><h3>${t}</h3><ul>${itens.map(i => `<li>${Desenho.comNaipes(escapar(i))}</li>`).join('')}</ul></div>`).join('');
    abrirJanela(html);
  }

  function janelaPremios() {
    const n = P ? Mesa.vivos(P).length : PREF.qtd + 1;
    const mult = Regras.MULTIPLICADOR_MESA[n] ?? 1;
    const cfg = Regras.CONFIG_PADRAO;
    const html = `<h2>Prêmios da Premiada</h2>
      <p class="sub">Batidas bonitas valem pontos a mais. Os valores são para ${n} na mesa${mult !== 1 ? ` (×${String(mult).replace('.', ',')} do valor de uma mesa de 4)` : ''}. Na batida de 10 o prêmio vale 50% a mais. Cada coringa ou Joker usado no lugar de outra carta tira ${cfg.desconto} pontos de cada prêmio. Quando um prêmio está dentro de outro, vale só o maior.</p>
      <h3>Prêmios</h3>` +
      Regras.PREMIOS.map(p => {
        const v9 = Regras.valorPremio(cfg, p.id, n, 9);
        const v10 = p.ganha10 ? 'ganha a partida' : p.pontos10 === null ? '—' : `<b>${Regras.valorPremio(cfg, p.id, n, 10)}</b>`;
        const cor = Regras.NIVEIS[p.nivel].cor;
        return `<div class="premio-item"><b><span class="medalha" style="color:${cor};background:${cor}"></span>${p.nome} <small style="color:${cor}">${Regras.NIVEIS[p.nivel].nome}</small></b>
          <span class="vals">de 9: <b>${v9}</b> · de 10: ${v10}</span><p>${Desenho.comNaipes(p.descricao)} Ex.: ${Desenho.comNaipes(p.exemplo)}</p></div>`;
      }).join('') +
      `<h3>Roleta</h3><div class="regras-sec"><ul>
        <li>A cada rodada, logo depois da vira, saem 3 trincas e 1 quadra exatas, sem nenhuma carta que seja coringa na rodada.</li>
        <li>Quem bater com uma trinca da roleta feita sem coringa ganha +${cfg.roleta.pontosTrinca}. A quadra vale +${cfg.roleta.pontosQuadra}, só na batida de 10.</li>
        <li>A roleta é um bônus pequeno e não muda com o tamanho da mesa.</li></ul></div>`;
    abrirJanela(html);
  }

  function janelaNumeros() {
    const pct = (v, p) => (p ? Math.round((v / p) * 100) + '%' : '—');
    const premios = Object.entries(NUM.premios).sort((a, b) => b[1] - a[1]).map(([id, k]) => `${Regras.PREMIO[id]?.nome || id}: ${k}`).join(' · ');
    const html = `<h2>Seus números</h2>
      <div class="numeros">
        <div class="numero"><b>${NUM.partidas}</b><span>partidas</span></div>
        <div class="numero"><b>${NUM.vitorias}</b><span>vitórias (${pct(NUM.vitorias, NUM.partidas)})</span></div>
        <div class="numero"><b>${NUM.batidas}</b><span>batidas em ${NUM.rodadas} rodadas</span></div>
        <div class="numero"><b>${NUM.dez}</b><span>batidas de 10</span></div>
        <div class="numero"><b>${NUM.atravessadas}</b><span>atravessadas</span></div>
        <div class="numero"><b>${NUM.melhor || '—'}</b><span>melhor batida na Premiada</span></div>
      </div>
      <h3>Contra cada nível</h3>
      <div class="numeros">${Object.entries(Bots.PERFIS).map(([k, p]) => `<div class="numero"><b>${pct(NUM.contra[k].v, NUM.contra[k].p)}</b><span>${p.nome}: ${NUM.contra[k].v} de ${NUM.contra[k].p}</span></div>`).join('')}</div>
      ${premios ? `<h3>Prêmios feitos</h3><p class="sub">${premios}</p>` : ''}
      <div class="rodape"><button class="botao botao-perigo" id="zerar">Zerar os números</button></div>`;
    const j = abrirJanela(html);
    j.querySelector('#zerar').onclick = () => {
      if (!confirm('Zerar todos os seus números da Caxeta?')) return;
      Object.assign(NUM, JSON.parse(JSON.stringify(NUM_VAZIO)));
      gravar(CHAVE_NUM, NUM);
      janelaNumeros();
    };
  }

  function janelaMenu() {
    const naMesa = !!(P && P.rodada) && !$('#mesa').hidden;
    const j = abrirJanela(`<h2>Menu</h2>
      <div class="menu-lista">
        <label class="chave"><input type="checkbox" data-k="som" ${PREF.som ? 'checked' : ''}><span class="chave-corpo"><b>Som</b><small>Cartas, fichas e avisos.</small></span></label>
        ${naMesa && !modoSala ? `<label class="chave"><input type="checkbox" data-k="dicas" ${P.dicas ? 'checked' : ''}><span class="chave-corpo"><b>Dicas</b><small>Avisa quando dá para bater, pergunta na batida atravessada e sugere a jogada.</small></span></label>` : ''}
        <label class="chave"><input type="checkbox" data-k="rapido" ${PREF.rapido ? 'checked' : ''}><span class="chave-corpo"><b>Bots mais rápidos</b><small>Menos tempo pensando e animações mais curtas.</small></span></label>
        <button class="botao botao-fantasma" data-a="regras">Regras</button>
        <button class="botao botao-fantasma" data-a="premios">Prêmios</button>
        <button class="botao botao-fantasma" data-a="numeros">Seus números</button>
        ${naMesa && !modoSala ? '<button class="botao botao-fantasma" data-a="inicio">Ir para o início (a partida fica salva)</button><button class="botao botao-perigo" data-a="abandonar">Abandonar a partida</button>' : ''}
        ${!$('#mesa').hidden && modoSala ? (modoSala === 'mesa' ? '<button class="botao botao-fantasma" data-a="voltar-sala">Voltar para a sala (a partida acaba)</button><button class="botao botao-perigo" data-a="sair-sala">Fechar a sala</button>' : '<button class="botao botao-perigo" data-a="sair-sala">Sair da sala</button>') : ''}
      </div>`, { estreita: true });
    j.onchange = e => {
      const k = e.target.dataset.k;
      if (k === 'som') { PREF.som = Som.ligado = e.target.checked; salvarPref(); if (PREF.som) Som.vez(); }
      if (k === 'rapido') { PREF.rapido = e.target.checked; salvarPref(); }
      if (k === 'dicas') { P.dicas = e.target.checked; PREF.dicas = P.dicas; salvarPref(); salvar(); render(); }
    };
    j.onclick = e => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      if (a === 'regras') janelaRegras();
      if (a === 'premios') janelaPremios();
      if (a === 'numeros') janelaNumeros();
      if (a === 'inicio') { fecharJanela(); salvar(); abandonar(); mostrar('inicio'); }
      if (a === 'voltar-sala') { if (!confirm('Voltar para a sala? A partida acaba para todos.')) return; fecharJanela(); abandonar(); modoSala = null; localStorage.removeItem(CHAVE_SALA); Salao.voltarSala(); }
      if (a === 'sair-sala') { if (!confirm(modoSala === 'mesa' ? 'Fechar a sala? A partida acaba e todos saem.' : 'Sair da sala? Um bot joga no seu lugar.')) return; fecharJanela(); abandonar(); modoSala = null; localStorage.removeItem(CHAVE_SALA); Salao.sair(); }
      if (a === 'abandonar') {
        if (!confirm('Abandonar a partida? Ela conta como derrota.')) return;
        fecharJanela();
        if (P) { P.campeao = P.campeao ?? -1; }
        NUM.partidas++;
        if (P) for (const nv of new Set(P.jogadores.filter(x => !x.humano).map(x => x.nivel))) NUM.contra[nv].p++;
        if (P) NUM.modos[P.modo].p++;
        gravar(CHAVE_NUM, NUM);
        localStorage.removeItem(CHAVE);
        abandonar();
        mostrar('inicio');
      }
    };
  }

  // ---------- Sala com amigos: na mesa de quem criou ----------
  // A mesa é o juiz: embaralha, confere cada lance e manda para cada pessoa a mesa pronta, virada para o
  // lugar dela (ela sempre se vê embaixo) e só com as cartas dela. O monte nunca sai daqui.
  const ESPERA_FORA = 15000;    // quanto a mesa espera quem caiu antes de um bot jogar no lugar
  const foraDaSala = new Set(); // quem caiu da conexão ou saiu da sala (contado do lugar de quem vê)
  const caiuEm = new Map();     // desde quando cada um está fora (para não esperar de novo a cada vez)
  const kDe = i => (P ? P.jogadores.findIndex(j => j.remoto && j.assento === i) : -1);
  const assentoDe = k => P?.jogadores[k]?.assento;

  // A partida vista do jogador `s`: tudo girado para ele ficar no 0, as mãos dos outros e o monte escondidos.
  function vista(s) {
    const n = P.jogadores.length, g = k => (k - s + n) % n, gi = k => (typeof k === 'number' && k >= 0 ? g(k) : k);
    const rot = a => a.map((_, k) => a[(k + s) % n]);
    const reg = r => (r ? { ...r, vencedor: gi(r.vencedor), ...(r.antes ? { antes: rot(r.antes) } : {}), ...(r.efeitos ? { efeitos: rot(r.efeitos) } : {}) } : r);
    const { ui, rodada, historico, ...resto } = P;
    const V = JSON.parse(JSON.stringify(resto));
    V.jogadores = rot(V.jogadores).map(({ remoto, assento, ...j }) => j);
    V.dealer = gi(V.dealer); V.campeao = gi(V.campeao);
    V.historico = JSON.parse(JSON.stringify(historico)).map(reg);
    V.rodada = null;
    if (rodada) {
      const R0 = rodada;
      const Rv = JSON.parse(JSON.stringify({ ...R0, monte: [], maos: [] }));
      Rv.monte = R0.monte.map(() => -1);
      Rv.maos = rot(R0.maos.map((m, k) => (k === s ? m.slice() : m.map(() => -1))));
      for (const f of ['vezes', 'esperas', 'deixou', 'pegouLixo', 'descartou', 'recusou']) if (Rv[f]) Rv[f] = rot(Rv[f]);
      Rv.entrega = R0.entrega.map(g);
      Rv.vez = gi(R0.vez); Rv.comecou = gi(R0.comecou);
      Rv.queimados = R0.queimados.map(g);
      if (R0.pendente) { Rv.pendente.de = gi(R0.pendente.de); if (R0.pendente.pegou != null) Rv.pendente.pegou = g(R0.pendente.pegou); }
      // a carta que o da vez comprou do monte só ele vê
      if (!R0.deLixo && R0.vez !== s && R0.comprada !== null) Rv.comprada = -1;
      Rv.resultado = reg(Rv.resultado);
      V.rodada = Rv;
    }
    return V;
  }
  // Um recado da partida para cada pessoa da sala, numerado, com a mesa do jeito que ela vê.
  function anunciar(ev) {
    if (modoSala !== 'mesa' || !P) return;
    evN++;
    caixa.clear();
    const lista = [], n = P.jogadores.length;
    P.jogadores.forEach((j, s) => {
      if (!j.remoto) return;
      lista.push({ i: j.assento, msg: { t: 'ev', n: evN, ev: { ...ev, j: typeof ev.j === 'number' ? (ev.j - s + n) % n : ev.j }, P: vista(s) } });
    });
    if (lista.length) Salao.lote(lista);
  }
  // A mesa inteira para uma pessoa (quando ela chega, volta da conexão ou se perdeu).
  function mandarEstado(k) {
    const j = modoSala === 'mesa' && P && P.jogadores[k];
    if (!j || !j.remoto) return;
    Salao.mandarLugar(j.assento, { t: 'ev', n: evN, ev: { tipo: 'estado' }, P: vista(k) });
  }

  // Esperando o recado de quem está na sala. Se a pessoa caiu e não volta em 15 segundos (ou saiu da sala),
  // um bot joga no lugar dela. Um recado que chega antes da hora fica na caixa até a mesa pedir.
  // `limite`: depois desse tempo segue sem resposta (na pergunta da batida atravessada).
  const esperas = [], caixa = new Map();
  function esperarDe(lista, tipos, { limite = 0 } = {}) {
    for (const k of lista) { const x = caixa.get(k); if (x && tipos.includes(x.t)) { caixa.delete(k); return Promise.resolve({ k, x }); } }
    return new Promise(resolve => {
      const desde = Date.now();
      const w = { lista, tipos, resolve: v => { clearInterval(w.relogio); const q = esperas.indexOf(w); if (q >= 0) esperas.splice(q, 1); resolve(v); } };
      w.relogio = setInterval(() => {
        if (limite && Date.now() - desde > limite) { w.resolve({ tempo: true }); return; }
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
  function fecharPergunta() { $('#pergunta').hidden = true; if (perguntaResolver) { const r = perguntaResolver; perguntaResolver = null; r(null); } }

  // A vez de quem está na sala: espera o lance, confere e joga como se fosse aqui.
  async function vezRemota(i) {
    const Rd = R();
    if (Rd.fase !== 'descartar') balao(i, 'pensando');
    render();
    const w = await aguardar(esperarDe([i], ['compra', 'descarta', 'bate', 'passa']));
    if (!w) return;
    if (w.bot) { await vezBot(i); return; }
    const x = w.x;
    balao(i, '');
    ocupado = true;
    try {
      if (x.t === 'compra' && (Rd.fase === 'comprar' || Rd.fase === 'recomprar')) {
        const origem = x.origem === 'lixo' ? 'lixo' : 'monte';
        if (origem === 'lixo' && (Rd.fase !== 'comprar' || !Mesa.podeLixo(P, i))) { mandarEstado(i); return; }
        // foi no monte: agora os outros podem bater atravessado com a carta do lixo
        if (origem === 'monte' && Rd.pendente && Rd.fase === 'comprar' && await rodadaAtravessada(i)) return;
        const de = (origem === 'lixo' ? $('#lixo') : $('#monte')).getBoundingClientRect();
        const c = Mesa.comprar(P, i, origem);
        salvar();
        anunciar({ tipo: 'compra', j: i, origem });
        if (c === null) return;
        balao(i, origem === 'lixo' ? `Pegou ${nome(c)}` : '');
        await animarParaLugar(i, de, origem === 'lixo' ? c : null);
        return;
      }
      if (x.t === 'descarta' && Rd.fase === 'descartar') {
        const c = +x.c;
        if (!Rd.maos[i].includes(c) || (Rd.deLixo && c === Rd.comprada)) { mandarEstado(i); return; }
        // pegou a carta do lixo e não bateu: os outros podem bater atravessado com ela
        if (Rd.deLixo && Rd.pendente && Rd.pendente.pegou === i && await rodadaAtravessada(i)) return;
        const r = Mesa.descartar(P, i, c);
        salvar();
        anunciar({ tipo: 'descarte', j: i, c });
        await animarDoLugarAoLixo(i, c);
        if (r === 'recomprar') await rodadaAtravessada(null);
        return;
      }
      if (x.t === 'passa' && Rd.fase === 'recomprar') { Mesa.naoRecomprar(P, i); salvar(); anunciar({ tipo: 'passa', j: i }); return; }
      if (x.t === 'bate' && Rd.fase === 'descartar') {
        const res = Mesa.batidaDaVez(P, i);
        if (res) { await baterNaMesa(i, res); return; }
        if (P.dicas || Rd.queimados.includes(i)) { mandarEstado(i); return; }
        Mesa.queimar(P, i);
        salvar();
        anunciar({ tipo: 'queimou', j: i });
        avisar(`<b>${escapar(quem(i))}</b> bateu errado e está <b>queimado</b> nesta rodada.`);
        return;
      }
      mandarEstado(i);
    } finally { ocupado = false; render(); }
  }

  // A batida atravessada de quem está na sala. Com dicas, a mesa pergunta (e espera até 20 s); sem dicas,
  // vale o pedido que a pessoa fez tocando em "Bater atravessado".
  async function atravessaDaSala(q, res) {
    const Rd = R();
    if (!P.jogadores[q].vivo || Rd.queimados.includes(q)) return false;
    if (P.dicas) {
      if (!res) return false;
      anunciar({ tipo: 'atravessar', j: q });
      balao(q, 'pensando');
      const w = await aguardar(esperarDe([q], ['atravessa'], { limite: 20000 }));
      balao(q, '');
      const sim = !!w && (w.bot ? cerebro(q).atravessa(Mesa.visao(P, q), res) : !!w.x?.sim);
      if (sim) { await baterNaMesa(q, res, true); return true; }
      return false;
    }
    const x = caixa.get(q);
    if (!x || x.t !== 'reclama') return false;
    caixa.delete(q);
    if (res) { await baterNaMesa(q, res, true); return true; }
    Mesa.queimar(P, q);
    salvar();
    anunciar({ tipo: 'queimou', j: q });
    avisar(`<b>${escapar(quem(q))}</b> bateu errado e está <b>queimado</b> nesta rodada.`);
    render();
    return false;
  }
  // Sem dicas: alguém da sala ainda pode pedir a batida atravessada (os bots esperam um pouco mais).
  function salaReclama() {
    if (modoSala !== 'mesa' || !P || P.dicas) return false;
    const Rd = R(), p = Rd.pendente;
    return !!p && P.jogadores.some((j, q) => j.remoto && j.vivo && q !== p.de && q !== p.pegou && q !== Rd.vez && !Rd.queimados.includes(q));
  }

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
    const nm = escapar(P.jogadores[k].nome);
    avisar(on ? `<b>${nm}</b> voltou.` : `<b>${nm}</b> caiu da conexão. Se não voltar logo, um bot joga no lugar.`, on ? 2200 : 4500);
    if (P.rodada) renderLugares();
  }
  function saiuDaSala(i) {
    const k = kDe(i);
    if (modoSala !== 'mesa' || !P || k < 0) return;
    foraDaSala.add(k);
    avisar(`<b>${escapar(P.jogadores[k].nome)}</b> saiu da sala. Um bot joga no lugar.`);
    if (P.rodada) renderLugares();
  }

  function preparar() {
    bots = P.jogadores.map(j => (j.humano ? null : Bots.criar(j.nivel)));
    reserva = P.jogadores.map(j => (j.remoto ? Bots.criar('medio') : null));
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
        : { nome: l.nome, cor: l.cor, nivel: l.nivel };
      j.assento = i;
      jogadores.push(j);
    });
    P = Mesa.criar({ modo: c.modo, jogadores, dicas: c.dicas !== false });
    P.jogadores.forEach((j, k) => { j.assento = jogadores[k].assento; if (jogadores[k].remoto) j.remoto = jogadores[k].remoto; });
    P.jogadores.forEach((j, k) => { if (j.remoto && !Salao.estaOnline(j.assento)) { foraDaSala.add(k); caiuEm.set(k, Date.now()); } });
    P.sala = S.codigo;
    preparar();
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
    foraDaSala.clear(); caiuEm.clear();
    P = salva;
    preparar();
    evN = 0;
    if (P.rodada) slots = (P.ui?.ordem || []).map(c => ({ id: proxId++, c }));
    mostrar('mesa');
    medir();
    if (P.rodada) { sincronizar(); render(); }
    P.jogadores.forEach((j, k) => { if (j.remoto) mandarEstado(k); });
    jogar();
    return true;
  }

  // ---------- Sala com amigos: no aparelho de quem entrou ----------
  // Os recados da mesa chegam numerados, cada um com a mesa pronta, e aqui só se anima a diferença (a carta
  // saindo do monte, indo para o lixo, a batida). Daqui só sai o meu lance: a mesa confere e devolve para todos.
  let acordar = null, buraco = 0, proximo = 1;
  const chegados = new Map();
  function acorda() { const a = acordar; acordar = null; if (a) a(); }
  // O meu lance vai para a mesa; a vez fica parada até ela responder.
  function enviar(x) {
    enviado = true;
    Salao.mandar({ ...x, n: evN });
    selecionada = null; sugerida = null;
    const r = vezResolver;
    vezResolver = null;
    render();
    if (r) r();
  }

  function entrarConvidado(lobby) {
    abandonar();
    fecharJanela();
    modoSala = 'conv';
    limparMesa();
    foraDaSala.clear();
    fila = []; chegados.clear(); proximo = 1; evN = 0; enviado = false;
    bots = []; reserva = [];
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
  // Quem está conectado. Os lugares da sala contam os vazios; a mesa, não (e gira para eu ficar no 0).
  function genteDaSala(lobby) {
    if (modoSala !== 'conv' || !lobby?.lugares) return;
    const L = lobby.lugares, ocup = L.map((l, i) => i).filter(i => L[i].tipo !== 'vazio' && L[i].tipo !== 'aberto');
    const n = ocup.length, eu = Math.max(0, ocup.indexOf(lobby.eu));
    foraDaSala.clear();
    ocup.forEach((i, k) => { if (L[i].online === false) foraDaSala.add((k - eu + n) % n); });
    if (P && P.rodada) renderLugares();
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

  // A mesa que chegou passa a valer; o jeito de arrumar a mão é daqui.
  function trocar(novo) {
    novo.ui = P?.ui || { modo: novo.dicas ? 'jogos' : 'naipe' };
    P = novo;
  }
  async function processar(msg) {
    const ev = msg.ev;
    for (const k in baloes) if (baloes[k] === 'pensando') delete baloes[k];
    if (ev.tipo === 'estado') {
      fecharJanela(); fecharPergunta();
      $('#voos').innerHTML = '';
      trocar(msg.P); evN = msg.n; enviado = false; reclamou = false;
      distribuindo = null; ocupado = false; selecionada = null; novaId = null; sugerida = null;
      if (!P.rodada) { limparMesa(); $('#aviso').innerHTML = '<span>As cartas já vão sair…</span>'; }
      else { sincronizar(); if (autoArrumar()) arrumar(P.ui.modo, true); render(); }
      if (P.campeao !== null) mostrarFim();
      return;
    }
    if (!P || !msg.P) { Salao.mandar({ t: 'sync' }); return; }
    evN = msg.n; enviado = false;
    if (ev.tipo === 'rodada') {
      fecharJanela();
      trocar(msg.P);
      reclamou = false;
      await rodadaNaTela();
      return;
    }
    if (!P.rodada) { Salao.mandar({ t: 'sync' }); return; }
    if (ev.tipo === 'compra') {
      const de = (ev.origem === 'lixo' ? $('#lixo') : $('#monte')).getBoundingClientRect();
      trocar(msg.P);
      const Rd = R(), c = Rd.comprada;
      reclamou = false;
      if (Rd.fase === 'fim') { render(); return; } // o monte acabou: rodada sem vencedor
      if (ev.j === EU) {
        const s = { id: proxId++, c };
        slots.push(s);
        novaId = s.id;
        if (autoArrumar()) arrumar(P.ui.modo, true);
        Som.desliza();
        render({ esconder: s.id });
        const alvo = elDaMao(s.id);
        const v = await aguardar(voar({ de, para: alvo.getBoundingClientRect(), carta: c, virar: ev.origem === 'monte', dur: 420 * vel(), rot1: rotDe(alvo) }));
        alvo.style.visibility = '';
        v.remove();
        Som.pousa(0, 0.6);
        render();
      } else {
        balao(ev.j, ev.origem === 'lixo' ? `Pegou ${nome(c)}` : '');
        await animarParaLugar(ev.j, de, ev.origem === 'lixo' ? c : null);
      }
    } else if (ev.tipo === 'descarte') {
      if (ev.j === EU) {
        const s = slots.find(x => x.c === ev.c), elm = s && elDaMao(s.id);
        const de = (elm || $('#mao')).getBoundingClientRect(), giro = elm ? rotDe(elm) : 0;
        trocar(msg.P);
        slots = slots.filter(x => x !== s);
        selecionada = null; novaId = null; reclamou = false;
        if (autoArrumar()) arrumar(P.ui.modo, true);
        Som.desliza();
        await animarAoLixo(de, ev.c, false, giro);
        if (R().fase === 'recomprar' && R().vez === EU) avisar('Primeira jogada: a carta não serviu? Dá para <b>comprar outra</b> do monte.');
      } else {
        trocar(msg.P);
        reclamou = false;
        await animarDoLugarAoLixo(ev.j, ev.c);
      }
    } else if (ev.tipo === 'passa' || ev.tipo === 'queimou') {
      trocar(msg.P);
      if (ev.tipo === 'queimou') {
        Som.erro();
        avisar(ev.j === EU ? '<b>Bateu errado!</b> A mão não fechava. Você está <b>queimado</b>: até o fim da rodada, só compra do monte.' : `<b>${escapar(quem(ev.j))}</b> bateu errado e está <b>queimado</b> nesta rodada.`);
      }
      render();
    } else if (ev.tipo === 'bateu') {
      trocar(msg.P);
      reclamou = false;
      await animarBatida(ev.j);
    } else if (ev.tipo === 'fimRodada') {
      trocar(msg.P);
      render();
      mostrarResultado(R().resultado);
    } else if (ev.tipo === 'atravessar') {
      trocar(msg.P);
      render();
      if (ev.j !== EU) { balao(ev.j, 'pensando'); return; }
      const res = Mesa.batidaAtravessada(P, EU), pend = R().pendente;
      if (!res || !pend) { Salao.mandar({ t: 'atravessa', sim: false, n: evN }); return; }
      acordar = fecharPergunta;
      const sim = await perguntarAtravessar(pend, res);
      acordar = null;
      if (sim === null || sim === undefined) return;
      Salao.mandar({ t: 'atravessa', sim, n: evN });
    } else if (ev.tipo === 'fimPartida') {
      trocar(msg.P);
      fecharJanela();
      render();
      mostrarFim();
    }
  }

  // Nada na fila: se é a minha vez, espero eu decidir (ou chegar um recado da mesa).
  async function esperarConvidado() {
    const Rd = P && P.rodada;
    const dorme = () => {
      // mandei e a mesa não respondeu: pede a mesa inteira
      const t = enviado ? setTimeout(() => Salao.mandar({ t: 'sync' }), 9000) : 0;
      return aguardar(new Promise(r => { acordar = r; })).finally(() => clearTimeout(t));
    };
    if (!Rd || enviado || Rd.fase === 'fim' || P.campeao !== null || Salao.caiu()) return dorme();
    if (Rd.vez === EU) {
      if (Rd.fase === 'comprar') Som.vez();
      const pr = new Promise(r => { vezResolver = r; acordar = () => { const v = vezResolver; vezResolver = null; if (v) v(); }; });
      render();
      await aguardar(pr);
      vezResolver = null;
      render();
      return;
    }
    if (!baloes[Rd.vez]) balao(Rd.vez, 'pensando');
    render();
    return dorme();
  }

  Salao.configurar({
    jogo: 'caxeta', titulo: 'Caxeta', entrada: '/caxeta/index.html', min: 2, podeVazio: true,
    nome: () => PREF.nome,
    nomesBots: ROSTOS.map(r => r.nome),
    confPadrao: () => ({ modo: PREF.modo, dicas: PREF.dicas !== false }),
    opcoes: () => [
      { k: 'modo', rotulo: 'Jogo', valores: Object.entries(Mesa.MODOS).map(([k, m]) => [k, m.nome, k === 'classica' ? '7 tentos no meio' : 'prêmios e a roleta']) },
      { k: 'dicas', rotulo: 'Dicas', valores: [[true, 'Com dicas', 'avisa quando dá para bater'], [false, 'Sem dicas', 'bateu errado, queimou']] },
    ],
    ajustarConf: c => { if (!Mesa.MODOS[c.modo]) c.modo = 'classica'; c.dicas = c.dicas !== false; },
    lugares: () => [{ tipo: 'eu' }, { tipo: 'aberto' }, { tipo: 'bot' }, { tipo: 'bot' }, { tipo: 'vazio' }],
    botPadrao: i => { const q = (i + 2) % ROSTOS.length, a = PREF.adversarios[q]; return { nome: a.nome.trim() || ROSTOS[q].nome, cor: a.cor, nivel: a.nivel }; },
    resumo: c => `Caxeta ${Mesa.MODOS[c.modo].nome.toLowerCase()} · ${c.dicas ? 'com dicas' : 'sem dicas'}`,
    som: () => Som.vez(),
    aoComecar: comecarSala, aoRetomar: retomarSala, aoRecado: recadoDaSala, aoChegou: i => mandarEstado(kDe(i)), aoPresenca: presencaNaMesa, aoSaiu: saiuDaSala,
    aoEntrarJogo: entrarConvidado, aoConvidado: chegouDaSala, aoGente: genteDaSala, aoConexao: conexaoDaSala,
    aoSairJogo: () => { abandonar(); modoSala = null; fecharJanela(); },
    aoFim: () => { abandonar(); modoSala = null; fecharJanela(); mostrar('inicio'); },
  });

  // ---------- Ligações ----------
  function ligar() {
    $('#b-comecar').onclick = novaPartida;
    $('#b-regras').onclick = janelaRegras;
    $('#b-premios').onclick = janelaPremios;
    $('#b-numeros').onclick = janelaNumeros;
    $('#b-menu').onclick = janelaMenu;
    $('#monte').onclick = () => { if (minhaVez() && R().fase === 'descartar' && selecionada === null) avisar('Agora é hora de descartar: escolha uma carta da sua mão.', 2500); humanoCompra('monte'); };
    $('#lixo').onclick = () => {
      if (minhaVez() && R().fase === 'descartar' && selecionada !== null) { humanoDescarta(selecionada); return; }
      humanoCompra('lixo');
    };
    for (const id of ['#monte', '#lixo']) $(id).onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $(id).click(); } };
    $('#b-bater').onclick = humanoBate;
    $('#b-dica').onclick = dica;
    $('#b-arrumar').onclick = cicloArrumar;
    $('#b-outra').onclick = () => humanoCompra('monte');
    $('#b-passar').onclick = humanoPassa;
    const mao = $('#mao');
    mao.addEventListener('pointerdown', aoApertar);
    mao.addEventListener('pointermove', aoMover);
    mao.addEventListener('pointerup', aoSoltar);
    mao.addEventListener('pointercancel', aoSoltar);
    mao.addEventListener('dblclick', e => { const c = e.target.closest('.carta[data-id]'); if (c) humanoDescarta(+c.dataset.id); });
    addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$('#camada').hidden && $('#camada .fechar')) fecharJanela();
      teclado(e);
    });
    let t;
    addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => { const antes = movel; medir(); if (P && P.rodada && !distribuindo) render(); else if (antes !== movel) render(); }, 80); });
    addEventListener('pagehide', salvar);
  }

  medir();
  ligar();
  if (!Salao.iniciar()) mostrar('inicio');
})();
