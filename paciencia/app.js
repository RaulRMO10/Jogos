// Paciência Spider: a tela inicial, a mesa, o arrastar e o clique nas cartas, as dicas, o desfazer,
// o tempo, os números e a vitória. As regras ficam em motor.js; o baralho desenhado (cartas.css,
// desenho.js, figuras.js) e os sons vêm da Caxeta.
'use strict';
(() => {
  const $ = s => document.querySelector(s);
  const criarEl = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const plural = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;
  const S = Spider;
  const { VALORES } = Regras;
  const NIVEIS = [1, 2, 4];
  const PINTAS = { 1: '♠', 2: '♠♥', 4: '♠♥♣♦' };
  const SELO = { 1: 'facil', 2: 'medio', 4: 'dificil' };

  // ---------- Guardado no navegador ----------
  const CHAVE = 'paciencia.jogo.v1', CHAVE_PREF = 'paciencia.preferencias.v1', CHAVE_NUM = 'paciencia.numeros.v1';
  const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço: segue na memória */ } };
  const PREF = Object.assign({ naipes: 1, som: true }, ler(CHAVE_PREF, {}));
  if (!S.NIVEIS[PREF.naipes]) PREF.naipes = 1;
  const salvarPref = () => gravar(CHAVE_PREF, PREF);
  Som.ligado = PREF.som;
  const nivelVazio = () => ({ jogos: 0, vitorias: 0, melhor: null, rapido: null, seq: 0, melhorSeq: 0 });
  const NUM = {};
  { const guardado = ler(CHAVE_NUM, {}); for (const n of NIVEIS) NUM[n] = Object.assign(nivelVazio(), guardado[n] || {}); }
  const salvarNum = () => gravar(CHAVE_NUM, NUM);

  // ---------- Estado ----------
  let J = null;               // o jogo (motor.js)
  const els = new Map();      // id da carta → { el, giro, x, y, t }
  let feitasMini = null;      // as cartas foram feitas no tamanho de celular?
  let G = null;               // as medidas da mesa
  let ocupado = false;        // enquanto uma animação de várias etapas acontece
  let arrasto = null;
  let dicaLista = null, dicaVez = 0, dicaChave = '', dicaTimer = 0;
  let avisoTimer = 0, avisoTravado = '';
  const salvar = () => { if (J && !J.fim) gravar(CHAVE, J); };

  // ---------- Telas ----------
  function mostrar(tela) {
    $('#inicio').hidden = tela !== 'inicio';
    $('#jogo').hidden = tela !== 'jogo';
    if (tela === 'inicio') montarInicio();
    renderTopo();
  }

  function renderTopo() {
    const info = $('#topo-info');
    if (!$('#jogo').hidden && J) info.innerHTML = `<span class="naipes-mini">${Desenho.comNaipes(PINTAS[J.naipes])}</span>${S.NIVEIS[J.naipes].nome}`;
    else info.innerHTML = '';
  }

  // ---------- Início ----------
  function montarNiveis(box, escolhido, aoEscolher) {
    box.innerHTML = '';
    for (const n of NIVEIS) {
      const nv = S.NIVEIS[n], st = NUM[n];
      const feito = st.jogos ? `<span class="feito">${plural(st.vitorias, 'vitória', 'vitórias')} em ${plural(st.jogos, 'jogo', 'jogos')}</span>` : '';
      const b = criarEl('button', 'nivel', `<span class="pintas">${Desenho.comNaipes(PINTAS[n])}</span><span><b>${nv.nome}</b><small>${nv.resumo}</small>${feito}</span><span class="selo ${SELO[n]}">${nv.dificuldade}</span>`);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(n === escolhido));
      b.onclick = () => { box.querySelectorAll('.nivel').forEach(x => x.setAttribute('aria-checked', String(x === b))); aoEscolher(n); };
      box.append(b);
    }
  }

  function montarCapa() {
    const box = $('#cascata-capa');
    if (box.childElementCount) return;
    const col = criarEl('div', 'coluna-capa');
    ['K', 'Q', 'J', '10', '9', '8'].forEach((v, k) => {
      const e = Desenho.carta(VALORES.indexOf(v) * 4);
      e.style.top = k * 32 + 'px';
      e.style.animationDelay = k * 70 + 'ms';
      col.append(e);
    });
    box.append(col);
    box.insertAdjacentHTML('beforeend', `<svg class="aranha-capa" viewBox="0 0 46 150" aria-hidden="true"><path d="M23 0v114" stroke="rgba(255,255,255,.5)" stroke-width="1.2"/><g transform="translate(23 128)"><g fill="none" stroke="#f2c14e" stroke-width="2.3" stroke-linecap="round"><path d="M-5-4Q-14-15-19-6M-6 0Q-16-4-21 4M-6 5Q-16 8-19 17M-5 9Q-12 16-13 24M5-4Q14-15 19-6M6 0Q16-4 21 4M6 5Q16 8 19 17M5 9Q12 16 13 24"/></g><ellipse cy="5" rx="7.5" ry="9.5" fill="#f2c14e"/><circle cy="-8" r="5.5" fill="#f2c14e"/><circle cx="-2.2" cy="-9" r="1.3" fill="#3a2604"/><circle cx="2.2" cy="-9" r="1.3" fill="#3a2604"/><path d="M-3 2q3 3 6 0" stroke="#c98a12" stroke-width="1.4" fill="none"/></g></svg>`);
  }

  function montarInicio() {
    montarCapa();
    montarNiveis($('#niveis'), PREF.naipes, n => { PREF.naipes = n; salvarPref(); });
    const box = $('#continuar');
    box.innerHTML = '';
    const salvo = ler(CHAVE, null);
    if (salvo && salvo.versao === 1 && !salvo.fim && salvo.comecou && S.NIVEIS[salvo.naipes]) {
      const c = criarEl('div', 'continuar');
      c.innerHTML = `<p><b>Jogo em andamento</b> · ${S.NIVEIS[salvo.naipes].nome}.<br>${plural(salvo.fundacao.length, 'sequência completa', 'sequências completas')} de 8, ${plural(salvo.movimentos, 'jogada', 'jogadas')}, ${relogio(salvo.tempo)}.</p>`;
      const linha = criarEl('div', 'linha-botoes');
      const b1 = criarEl('button', 'botao botao-ouro', 'Continuar');
      b1.onclick = () => { J = salvo; abrirMesa(false); };
      const b2 = criarEl('button', 'botao botao-fantasma', 'Abandonar');
      b2.onclick = () => { J = salvo; encerrarAtual(); J = null; localStorage.removeItem(CHAVE); montarInicio(); };
      linha.append(b1, b2);
      c.append(linha);
      box.append(c);
    }
  }

  $('#b-comecar').onclick = () => novoJogo(PREF.naipes);
  $('#b-regras').onclick = janelaRegras;
  $('#b-numeros').onclick = janelaNumeros;

  // ---------- Jogo novo ----------
  // Um jogo começado e largado sem vencer quebra a sequência de vitórias.
  function encerrarAtual() {
    if (J && J.contado && !J.fim) { NUM[J.naipes].seq = 0; salvarNum(); }
  }

  function novoJogo(naipes, semente) {
    encerrarAtual();
    J = S.criar({ naipes, semente });
    PREF.naipes = naipes;
    salvarPref();
    gravar(CHAVE, J);
    abrirMesa(true);
  }

  function abrirMesa(distribuir) {
    fecharJanela();
    mostrar('jogo');
    limparCartas();
    medir();
    avisoTravado = '';
    if (distribuir) distribuirInicio();
    else render({ sem: true });
    renderBarra();
  }

  function limparCartas() {
    for (const e of els.values()) { clearTimeout(e.t); e.el.remove(); }
    els.clear();
    feitasMini = null;
  }

  // ---------- Medidas ----------
  function medir() {
    const r = $('#mesa').getBoundingClientRect();
    const W = r.width, H = r.height;
    const mini = W < 700;
    const pad = mini ? 4 : Math.round(Math.max(12, Math.min(24, W * 0.014)));
    const gr = mini ? 0.08 : 0.15;
    const barraH = mini ? 62 : 0;
    let cw = (W - 2 * pad) / (10 + 9 * gr);
    if (!mini) cw = Math.min(cw, (H - barraH) / 6.4);
    cw = Math.floor(Math.max(26, Math.min(cw, 128)));
    const ch = cw * 1.4;
    const g = mini ? (W - 2 * pad - 10 * cw) / 9 : cw * gr;
    const larg = 10 * cw + 9 * g, x0 = Math.round((W - larg) / 2);
    const yTopo = pad + (mini ? 2 : 4);
    const yCol = yTopo + ch + Math.max(mini ? 8 : 14, cw * 0.2);
    const fo = cw * (mini ? 0.22 : 0.3), mo = cw * (mini ? 0.14 : 0.17);
    G = {
      W, H, mini, pad, cw, ch, g, larg, x0, yTopo, yCol, barraH, fo, mo,
      yFim: H - barraH - pad,
      colX: k => x0 + k * (cw + g),
      fundX: x0,
      monteX: x0 + larg - cw - 4 * mo,
      fd: cw * (mini ? 0.16 : 0.13), fdMin: cw * 0.05,
      fu: cw * (mini ? 0.54 : 0.36), fuMin: cw * (mini ? 0.42 : 0.25),
    };
    $('#mesa').style.setProperty('--cw', cw + 'px');
    $('#mesa').classList.toggle('mini', mini);
    if (feitasMini !== null && feitasMini !== mini) limparCartas();
    montarVagas();
  }

  // Onde fica cada carta da coluna, apertando as cartas quando a coluna não cabe na mesa.
  function alturasColuna(k) {
    const col = J.colunas[k], n = col.length;
    if (!n) return [];
    let nf = 0, nu = 0;
    for (let i = 0; i < n - 1; i++) (J.aberta[col[i]] ? nu++ : nf++);
    const disp = G.yFim - G.yCol - G.ch;
    let fd = G.fd, fu = G.fu;
    const altura = () => nf * fd + nu * fu;
    if (altura() > disp) {
      fu = Math.max(G.fuMin, (disp - nf * fd) / Math.max(1, nu));
      if (altura() > disp) fd = Math.max(G.fdMin, (disp - nu * fu) / Math.max(1, nf));
      if (altura() > disp) { const f = disp / altura(); fd *= f; fu *= f; }
    }
    const ys = [];
    let y = G.yCol;
    for (let i = 0; i < n; i++) { ys.push(y); y += J.aberta[col[i]] ? fu : fd; }
    return ys;
  }

  function posicoes() {
    const P = new Map();
    J.monte.forEach((id, k) => P.set(id, { x: G.monteX + Math.floor(k / 10) * G.mo, y: G.yTopo, z: 10 + k, l: 'm' }));
    J.fundacao.forEach((f, i) => f.ids.forEach((id, k) => P.set(id, { x: G.fundX + i * G.fo, y: G.yTopo, z: 200 + i * 20 + (13 - k), l: 'f' })));
    J.colunas.forEach((col, c) => { const ys = alturasColuna(c); col.forEach((id, i) => P.set(id, { x: G.colX(c), y: ys[i], z: 1000 + i, l: 'c' + c })); });
    return P;
  }

  // Onde está a carta agora: { col, i } ou { monte: true } ou { fundacao: true }.
  function onde(id) {
    for (let c = 0; c < 10; c++) { const i = J.colunas[c].indexOf(id); if (i >= 0) return { col: c, i }; }
    if (J.monte.includes(id)) return { monte: true };
    return { fundacao: true };
  }

  // ---------- Desenho ----------
  function criarCarta(id) {
    const c = J.cartas[id], v = Regras.valorDe(c), n = Regras.naipeDe(c);
    const el = criarEl('div', 'pc');
    el.dataset.id = id;
    const giro = criarEl('div', 'giro');
    const frente = Desenho.carta(c, { pequena: G.mini });
    frente.insertAdjacentHTML('beforeend', `<span class="tira" aria-hidden="true"><b${v === 10 ? ' class="dez"' : ''}>${VALORES[v - 1]}</b>${Desenho.naipe(n)}</span>`);
    giro.append(frente, Desenho.verso({ pequena: G.mini }));
    el.append(giro);
    return { el, giro, frente, x: null, y: null, l: null, t: 0 };
  }

  // Põe cada carta no lugar. As que mudam de pilha deslizam por cima das outras; as que só se ajeitam na
  // mesma coluna (quando ela aperta ou solta) ficam na altura de sempre.
  // atraso(id): espera antes de sair (para distribuir uma a uma); voar: ids que devem subir mesmo sem mudar de lugar.
  function render({ sem = false, atraso = null, voar = null, dur = 300 } = {}) {
    if (!J) return;
    const P = posicoes(), box = $('#cartas');
    if (feitasMini === null) feitasMini = G.mini;
    const novas = [];
    for (const [id, p] of P) {
      let e = els.get(id);
      if (!e) { e = criarCarta(id); els.set(id, e); box.append(e.el); novas.push(e); }
      const el = e.el, d = atraso ? atraso(id) || 0 : 0;
      const instante = sem || e.x === null;
      const mudou = (e.l !== p.l && (e.x !== p.x || e.y !== p.y)) || (voar && voar.includes(id));
      if (instante) { el.style.transition = 'none'; e.giro.style.transition = 'none'; }
      else { el.style.transition = ''; e.giro.style.transition = ''; el.style.transitionDelay = d ? d + 'ms' : ''; e.giro.style.transitionDelay = d ? d + 'ms' : ''; el.style.transitionDuration = dur !== 300 ? dur + 'ms' : ''; }
      el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      el.classList.toggle('fechada', p.l === 'm' || (p.l !== 'f' && !J.aberta[id]));
      clearTimeout(e.t);
      if (mudou && !instante) { el.style.zIndex = 4000 + p.z; e.t = setTimeout(() => { el.style.zIndex = p.z; }, d + dur + 60); }
      else el.style.zIndex = p.z;
      e.x = p.x; e.y = p.y; e.l = p.l;
    }
    marcarMoveis();
    if (sem || novas.length) {
      void box.offsetWidth;
      for (const e of (sem ? els.values() : novas)) { e.el.style.transition = ''; e.giro.style.transition = ''; }
    }
    posicionarVagas();
    renderBarra();
  }

  // As cartas abertas que podem ser pegas (para o cursor de mão).
  function marcarMoveis() {
    const moveis = new Set();
    J.colunas.forEach((col, c) => { const i = S.inicioDoPedaco(J, c); if (i >= 0) for (let k = i; k < col.length; k++) moveis.add(col[k]); });
    for (const [id, e] of els) e.el.classList.toggle('movel', moveis.has(id));
  }

  // ---------- Vagas, monte e barra ----------
  const ARANHA = `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><path d="M10.4 11 6.6 7.4 3.4 8.2M10.2 12.4 5.4 11.2 2.6 13.4M10.4 13.8 6 15.4 4 18.8M11 15.2 8.4 18.6 8.2 22M13.6 11l3.8-3.6 3.2.8M13.8 12.4l4.8-1.2 2.8 2.2M13.6 13.8l4.4 1.6 2 3.4M13 15.2l2.6 3.4.2 3.4"/></g><ellipse cx="12" cy="14.4" rx="2.9" ry="3.7" fill="currentColor"/><circle cx="12" cy="9.4" r="1.9" fill="currentColor"/></svg>`;

  function montarVagas() {
    const box = $('#vagas');
    if (box.childElementCount) return;
    for (let c = 0; c < 10; c++) { const v = criarEl('div', 'vaga vaga-coluna'); v.dataset.col = c; box.append(v); }
    box.append(criarEl('div', 'vaga vaga-fundacao', `${ARANHA}<span id="conta-fundacao">0 de 8</span>`));
    box.append(criarEl('div', 'vaga vaga-monte', '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/></svg>'));
    const t = criarEl('button', 'toque-monte');
    t.id = 'toque-monte';
    t.onclick = () => darCartas();
    $('#mesa').append(t);
    const conta = criarEl('div', 'conta-monte');
    conta.id = 'conta-monte';
    $('#mesa').append(conta);
  }

  const lugar = (el, x, y, w, h) => { el.style.transform = `translate(${x}px, ${y}px)`; if (w != null) { el.style.width = w + 'px'; el.style.height = h + 'px'; } };

  function posicionarVagas() {
    document.querySelectorAll('.vaga-coluna').forEach(v => lugar(v, G.colX(+v.dataset.col), G.yCol));
    lugar($('.vaga-fundacao'), G.fundX, G.yTopo);
    $('#conta-fundacao').textContent = `${J.fundacao.length} de 8`;
    lugar($('.vaga-monte'), G.monteX + 4 * G.mo, G.yTopo);
    $('.vaga-monte').style.opacity = J.monte.length ? 0 : 1;
    const montinhos = J.monte.length / 10, t = $('#toque-monte'), conta = $('#conta-monte');
    const largMonte = G.cw + Math.max(0, montinhos - 1) * G.mo;
    lugar(t, montinhos ? G.monteX : G.monteX + 4 * G.mo, G.yTopo, montinhos ? largMonte : G.cw, G.ch);
    t.disabled = !montinhos || J.fim;
    t.setAttribute('aria-label', montinhos ? `Dar cartas (o monte dá mais ${plural(montinhos, 'vez', 'vezes')})` : 'O monte acabou');
    t.title = montinhos ? `Dar uma carta para cada coluna (D). Faltam ${plural(montinhos, 'vez', 'vezes')}.` : 'O monte acabou';
    conta.textContent = montinhos;
    conta.style.opacity = montinhos ? 1 : 0;
    conta.style.left = Math.min(G.monteX + largMonte - 4, G.W - 16) + 'px';
    conta.style.top = G.yTopo + 4 + 'px';
    // a barra: no meio da fileira de cima ou, no celular, embaixo
    const barra = $('#barra');
    if (G.mini) {
      barra.className = 'barra embaixo estreita';
      Object.assign(barra.style, { left: '0px', top: G.H - G.barraH + 'px', width: G.W + 'px', height: G.barraH + 'px' });
    } else {
      const ini = G.fundX + G.cw + 7 * G.fo + G.g, fim = G.monteX - G.g, larg = fim - ini;
      barra.className = 'barra' + (larg < 430 ? ' estreita' : '');
      Object.assign(barra.style, { left: ini + 'px', top: G.yTopo + 'px', width: larg + 'px', height: G.ch + 'px' });
    }
    $('#aviso').style.bottom = (G.mini ? G.barraH + 10 : 18) + 'px';
  }

  const relogio = ms => { const s = Math.floor((ms || 0) / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`; };

  function renderBarra() {
    if (!J) return;
    $('#v-pontos').textContent = S.pontos(J);
    $('#v-jogadas').textContent = J.movimentos;
    $('#v-tempo').textContent = relogio(J.tempo);
    $('#b-desfazer').disabled = !S.podeDesfazer(J) || ocupado;
    $('#b-dica').disabled = J.fim;
    $('#mesa').classList.toggle('pronta', !ocupado);
  }

  // ---------- Avisos ----------
  function avisar(html, ms = 2800) {
    const a = $('#aviso');
    a.innerHTML = html;
    a.classList.add('mostra');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => a.classList.remove('mostra'), ms);
  }

  function tremer(ids) {
    for (const id of ids) { const e = els.get(id); if (!e) continue; e.el.classList.remove('treme'); void e.el.offsetWidth; e.el.classList.add('treme'); }
  }

  // ---------- Jogadas ----------
  function depoisDaJogada() {
    if (J.comecou && !J.contado) { J.contado = true; NUM[J.naipes].jogos++; salvarNum(); }
    limparDica();
    salvar();
  }

  async function mover(de, i, para, voar = null) {
    const r = S.mover(J, de, i, para);
    if (!r) return false;
    depoisDaJogada();
    render({ voar });
    Som.pousa(0.16);
    if (r.virou) Som.vira(0.24);
    await completarSePrecisar();
    return true;
  }

  // As sequências completas voam para a pilha da esquerda, do Ás ao Rei.
  async function completarSePrecisar() {
    const feitas = S.completar(J);
    if (!feitas.length) { salvar(); verTravado(); return; }
    ocupado = true;
    renderBarra();
    salvar();
    await espera(260);
    const atrasos = new Map();
    const passo = 34, porSequencia = 13 * passo + 200;
    feitas.forEach((f, fi) => {
      f.ids.slice().reverse().forEach((id, k) => atrasos.set(id, fi * porSequencia + k * passo));
      const col = J.colunas[f.col];
      if (f.virou && col.length) atrasos.set(col[col.length - 1], fi * porSequencia + 13 * passo);
    });
    render({ atraso: id => atrasos.get(id), dur: 380 });
    feitas.forEach((f, fi) => { for (let k = 0; k < 13; k += 2) Som.desliza((fi * porSequencia + k * passo) / 1000); Som.premio((fi * porSequencia + 13 * passo + 200) / 1000); });
    await espera(feitas.length * porSequencia + 400);
    ocupado = false;
    renderBarra();
    if (J.fim) await vitoria();
    else verTravado();
  }

  async function darCartas() {
    if (ocupado || !J || J.fim || arrasto) return;
    const motivo = S.motivoSemDar(J);
    if (motivo === 'vazia') {
      Som.erro();
      avisar('Não dá para dar cartas com uma <b>coluna vazia</b>. Ponha uma carta nela antes.');
      document.querySelectorAll('.vaga-coluna').forEach(v => { if (!J.colunas[+v.dataset.col].length) { v.classList.remove('dica-alvo'); void v.offsetWidth; v.classList.add('dica-alvo'); setTimeout(() => v.classList.remove('dica-alvo'), 1700); } });
      return;
    }
    if (motivo) return;
    const r = S.dar(J);
    depoisDaJogada();
    const passo = 55, ordem = new Map(r.ids.map((id, k) => [id, k * passo]));
    ocupado = true;
    render({ atraso: id => ordem.get(id), dur: 340 });
    r.ids.forEach((id, k) => Som.desliza((k * passo) / 1000));
    await espera(10 * passo + 360);
    ocupado = false;
    renderBarra();
    await completarSePrecisar();
  }

  function desfazer() {
    if (ocupado || !J || arrasto || !S.podeDesfazer(J)) return;
    const op = S.desfazer(J);
    limparDica();
    avisoTravado = '';
    if (op.t === 'd') {
      const ids = J.monte.slice(-10), ordem = new Map(ids.map((id, k) => [id, (9 - k) * 35]));
      render({ atraso: id => ordem.get(id) });
    } else render();
    Som.desliza();
    salvar();
  }

  // Clique numa carta: ela (e as de cima) vão para o melhor lugar.
  function tocar(id) {
    if (ocupado || !J || J.fim) return;
    const w = onde(id);
    if (w.monte) { darCartas(); return; }
    if (w.col === undefined || !J.aberta[id]) return;
    const ids = J.colunas[w.col].slice(w.i);
    if (!S.andaJunto(J, w.col, w.i)) {
      tremer(ids);
      avisar('Só andam juntas as cartas do <b>mesmo naipe</b>, em ordem.');
      return;
    }
    const para = S.melhorDestino(J, w.col, w.i);
    if (para < 0) { tremer(ids); return; }
    mover(w.col, w.i, para);
  }

  // ---------- Arrastar ----------
  function colunaAlvo(a, dx) {
    const x = (els.get(a.ids[0]).x || 0) + dx, cands = [];
    for (let c = 0; c < 10; c++) {
      const cx = G.colX(c), sobre = Math.min(x + G.cw, cx + G.cw) - Math.max(x, cx);
      if (sobre > 0 && c !== a.col) cands.push([sobre, c]);
    }
    cands.sort((p, q) => q[0] - p[0]);
    for (const [, c] of cands) if (S.podeMover(J, a.col, a.i, c)) return c;
    return -1;
  }

  function marcarAlvo(c) {
    document.querySelectorAll('.pc.alvo-arrasto, .vaga.alvo').forEach(x => x.classList.remove('alvo-arrasto', 'alvo'));
    if (c < 0) return;
    const col = J.colunas[c];
    if (col.length) els.get(col[col.length - 1]).el.classList.add('alvo-arrasto');
    else document.querySelector(`.vaga-coluna[data-col="${c}"]`).classList.add('alvo');
  }

  $('#cartas').addEventListener('pointerdown', e => {
    if (ocupado || !J || J.fim || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = e.target.closest('.pc');
    if (!el) return;
    const id = +el.dataset.id, w = onde(id);
    if (w.monte) { e.preventDefault(); darCartas(); return; }
    if (w.col === undefined || !J.aberta[id]) return;
    e.preventDefault();
    arrasto = { id, col: w.col, i: w.i, x0: e.clientX, y0: e.clientY, ativo: false, pid: e.pointerId, ids: J.colunas[w.col].slice(w.i), pode: S.andaJunto(J, w.col, w.i), alvo: -1 };
    try { el.setPointerCapture(e.pointerId); } catch { /* segue sem captura */ }
  });

  addEventListener('pointermove', e => {
    const a = arrasto;
    if (!a || e.pointerId !== a.pid) return;
    const dx = e.clientX - a.x0, dy = e.clientY - a.y0;
    if (!a.ativo) {
      if (Math.hypot(dx, dy) < 6) return;
      if (!a.pode) { tremer(a.ids); avisar('Só andam juntas as cartas do <b>mesmo naipe</b>, em ordem.'); arrasto = null; return; }
      a.ativo = true;
      limparDica();
      a.ids.forEach((id, k) => { const x = els.get(id); clearTimeout(x.t); x.el.classList.add('arrastando'); x.el.style.zIndex = 6000 + k; });
    }
    for (const id of a.ids) { const x = els.get(id); x.el.style.transform = `translate(${x.x + dx}px, ${x.y + dy}px)`; }
    const alvo = colunaAlvo(a, dx);
    if (alvo !== a.alvo) { a.alvo = alvo; marcarAlvo(alvo); }
  });

  function soltar(e, cancelou) {
    const a = arrasto;
    if (!a || e.pointerId !== a.pid) return;
    arrasto = null;
    if (!a.ativo) { if (!cancelou) tocar(a.id); return; }
    marcarAlvo(-1);
    a.ids.forEach(id => els.get(id).el.classList.remove('arrastando'));
    const para = cancelou ? -1 : colunaAlvo(a, e.clientX - a.x0);
    if (para >= 0) mover(a.col, a.i, para, a.ids);
    else render({ voar: a.ids });
  }
  addEventListener('pointerup', e => soltar(e, false));
  addEventListener('pointercancel', e => soltar(e, true));

  // ---------- Dicas ----------
  function limparDica() {
    clearTimeout(dicaTimer);
    document.querySelectorAll('.pc.dica, .pc.dica-alvo, .vaga.dica-alvo').forEach(x => x.classList.remove('dica', 'dica-alvo'));
    const t = $('#toque-monte');
    if (t) t.classList.remove('dica');
  }

  function dica() {
    if (ocupado || !J || J.fim || arrasto) return;
    const chave = `${J.movimentos}|${J.monte.length}|${J.fundacao.length}`;
    if (chave !== dicaChave) { dicaChave = chave; dicaVez = 0; dicaLista = S.dicas(J); }
    limparDica();
    if (!dicaLista.length) {
      Som.erro();
      avisar('Não há mais jogadas que ajudem. Dá para <b>desfazer</b> ou começar outro jogo.', 3600);
      return;
    }
    const d = dicaLista[dicaVez % dicaLista.length];
    dicaVez++;
    Som.tique();
    if (d.dar) {
      const t = $('#toque-monte');
      void t.offsetWidth;
      t.classList.add('dica');
      avisar('Nenhuma jogada boa na mesa: <b>dê mais cartas</b>.');
    } else {
      J.colunas[d.de].slice(d.i).forEach(id => els.get(id).el.classList.add('dica'));
      const alvo = J.colunas[d.para];
      if (alvo.length) els.get(alvo[alvo.length - 1]).el.classList.add('dica-alvo');
      else { const v = document.querySelector(`.vaga-coluna[data-col="${d.para}"]`); void v.offsetWidth; v.classList.add('dica-alvo'); }
      if (d.encher) avisar('Ponha uma carta na <b>coluna vazia</b> para poder dar mais cartas.');
      else if (dicaLista.length > 1) avisar(`Dica ${((dicaVez - 1) % dicaLista.length) + 1} de ${dicaLista.length}. Aperte de novo para ver outra.`, 1900);
    }
    dicaTimer = setTimeout(limparDica, 2000);
  }

  // Avisa (uma vez) quando não sobra nada de útil para fazer.
  function verTravado() {
    if (!J || J.fim) return;
    const chave = `${J.movimentos}`;
    if (S.dicas(J).length || avisoTravado === chave) return;
    avisoTravado = chave;
    setTimeout(() => avisar('Não há mais jogadas que ajudem. Dá para <b>desfazer</b> ou começar outro jogo.', 4200), 400);
  }

  // ---------- Vitória ----------
  async function vitoria() {
    if (J.registrado) return;
    J.registrado = true;
    const st = NUM[J.naipes], pts = S.pontos(J), tempo = J.tempo;
    const rec = { pontos: st.melhor === null || pts > st.melhor, tempo: st.rapido === null || tempo < st.rapido };
    if (!J.contado) { J.contado = true; st.jogos++; }
    st.vitorias++;
    st.seq++;
    st.melhorSeq = Math.max(st.melhorSeq, st.seq);
    st.melhor = st.melhor === null ? pts : Math.max(st.melhor, pts);
    st.rapido = st.rapido === null ? tempo : Math.min(st.rapido, tempo);
    salvarNum();
    localStorage.removeItem(CHAVE);
    renderBarra();
    Som.vitoria();
    confete();
    // os oito reis pulam, um depois do outro
    J.fundacao.forEach((f, i) => {
      const e = els.get(f.ids[0]);
      if (!e) return;
      const base = `translate(${e.x}px, ${e.y}px)`;
      e.el.animate([{ transform: base }, { transform: `${base} translateY(-${G.cw * 0.35}px) rotate(-6deg)` }, { transform: base }], { duration: 520, delay: 300 + i * 110, easing: 'cubic-bezier(.3,.7,.4,1)' });
    });
    await espera(1500);
    janelaVitoria(pts, tempo, rec);
  }

  function confete() {
    const box = criarEl('div', 'confete');
    const cores = ['#f2c14e', '#ff6b7d', '#6fe0a6', '#7dd3fc', '#c084fc', '#fff'];
    for (let k = 0; k < 110; k++) {
      const i = criarEl('i');
      i.style.left = Math.random() * 100 + 'vw';
      i.style.background = cores[k % cores.length];
      i.style.animationDuration = 2.4 + Math.random() * 2.2 + 's';
      i.style.animationDelay = Math.random() * 0.9 + 's';
      i.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.append(i);
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 6000);
  }

  function janelaVitoria(pts, tempo, rec) {
    const st = NUM[J.naipes], n = J.naipes;
    const j = abrirJanela(`<h2 class="titulo-fim">Você <span class="ouro">venceu!</span></h2>
      <p class="sub">As oito sequências, em ${S.NIVEIS[n].nome}.${st.seq > 1 ? ` São <b>${st.seq} vitórias seguidas</b> neste nível.` : ''}</p>
      <div class="resumo-fim">
        <div class="${rec.pontos ? 'recorde' : ''}"><small>Pontos</small><b>${pts}</b></div>
        <div><small>Jogadas</small><b>${J.movimentos}</b></div>
        <div class="${rec.tempo ? 'recorde' : ''}"><small>Tempo</small><b>${relogio(tempo)}</b></div>
      </div>
      <div class="rodape"><button class="botao botao-fantasma" data-a="mudar">Mudar o nível</button><button class="botao botao-ouro" data-a="denovo">Jogar de novo</button></div>`, { estreita: true });
    j.querySelector('[data-a="denovo"]').onclick = () => novoJogo(n);
    j.querySelector('[data-a="mudar"]').onclick = janelaNovo;
  }

  // ---------- Janelas ----------
  function fecharJanela() { $('#camada').hidden = true; $('#camada').innerHTML = ''; }

  function abrirJanela(html, { estreita = false } = {}) {
    const camada = $('#camada');
    camada.innerHTML = '';
    const j = criarEl('div', 'janela' + (estreita ? ' estreita' : ''), html);
    j.setAttribute('role', 'dialog');
    j.setAttribute('aria-modal', 'true');
    const b = criarEl('button', 'botao-icone fechar', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>');
    b.setAttribute('aria-label', 'Fechar');
    b.onclick = fecharJanela;
    j.append(b);
    camada.append(j);
    camada.hidden = false;
    camada.onclick = e => { if (e.target === camada) fecharJanela(); };
    return j;
  }

  function janelaNovo() {
    let escolha = J ? J.naipes : PREF.naipes;
    const conta = J && J.contado && !J.fim;
    const j = abrirJanela(`<h2>Novo jogo</h2><p class="sub">${conta ? 'O jogo de agora fica como não vencido.' : 'Escolha o nível.'}</p><div class="niveis"></div>
      <div class="rodape"><button class="botao botao-fantasma" data-a="cancelar">Cancelar</button><button class="botao botao-ouro" data-a="comecar">Começar</button></div>`, { estreita: true });
    montarNiveis(j.querySelector('.niveis'), escolha, n => { escolha = n; });
    j.querySelector('[data-a="cancelar"]').onclick = fecharJanela;
    j.querySelector('[data-a="comecar"]').onclick = () => novoJogo(escolha);
  }

  function janelaMenu() {
    const noJogo = !$('#jogo').hidden && J;
    const j = abrirJanela(`<h2>Menu</h2>
      <div class="menu-lista">
        <label class="chave"><input type="checkbox" data-a="som"${PREF.som ? ' checked' : ''}>Som</label>
        ${noJogo ? '<button class="botao botao-fantasma" data-a="novo">Novo jogo</button>' : ''}
        ${noJogo && !J.fim ? '<button class="botao botao-fantasma" data-a="reiniciar">Recomeçar este jogo (as mesmas cartas)</button>' : ''}
        <button class="botao botao-fantasma" data-a="regras">Regras</button>
        <button class="botao botao-fantasma" data-a="numeros">Seus números</button>
        ${noJogo ? '<button class="botao botao-fantasma" data-a="inicio">Ir para o início (o jogo fica salvo)</button>' : ''}
      </div>`, { estreita: true });
    j.querySelector('[data-a="som"]').onchange = e => { PREF.som = Som.ligado = e.target.checked; salvarPref(); };
    const acao = (a, f) => { const b = j.querySelector(`[data-a="${a}"]`); if (b) b.onclick = f; };
    acao('novo', janelaNovo);
    acao('reiniciar', () => {
      const n = J.naipes, s = J.semente;
      if (J.contado && !confirm('Recomeçar com as mesmas cartas? O jogo de agora fica como não vencido.')) return;
      novoJogo(n, s);
    });
    acao('regras', janelaRegras);
    acao('numeros', janelaNumeros);
    acao('inicio', () => { fecharJanela(); salvar(); mostrar('inicio'); });
  }

  const REGRAS = [
    ['O objetivo', [
      'Montar <b>oito sequências do Rei ao Ás</b>, cada uma de um naipe só. Quando uma sequência fica completa no fim de uma coluna, ela sai da mesa sozinha.',
    ]],
    ['A mesa', [
      'São dois baralhos, <b>104 cartas</b>. Cinquenta e quatro vão para dez colunas: seis nas quatro primeiras e cinco nas outras. Só a última carta de cada coluna fica aberta.',
      'As outras 50 ficam no <b>monte</b>, em cinco montinhos de dez.',
    ]],
    ['As jogadas', [
      'Uma carta vai sobre outra que valha <b>um ponto a mais</b>, de qualquer naipe: um 6 de copas vai sobre qualquer 7.',
      'Várias cartas só andam juntas quando são do <b>mesmo naipe</b> e estão em ordem, como 9♠&nbsp;8♠&nbsp;7♠.',
      'Uma <b>coluna vazia</b> recebe qualquer carta ou sequência.',
      'Quando a carta fechada no fim de uma coluna fica descoberta, ela vira.',
    ]],
    ['O monte', [
      'Cada clique no monte dá <b>uma carta para cada coluna</b>. Dá para fazer isso cinco vezes.',
      'Não dá para dar cartas com uma <b>coluna vazia</b>: antes, ponha alguma carta nela.',
    ]],
    ['Os níveis', [
      '<b>1 naipe</b>: só espadas, o mais fácil. <b>2 naipes</b>: espadas e copas. <b>4 naipes</b>: os quatro, o mais difícil.',
    ]],
    ['Os pontos', [
      'O jogo começa com <b>500 pontos</b>. Cada jogada tira 1, e isso vale também para dar cartas e para desfazer. Cada sequência completa vale <b>100</b>.',
      'Dá para desfazer quantas jogadas quiser, até a última sequência completa: essa não volta.',
    ]],
    ['Como jogar aqui', [
      'Arraste as cartas ou clique nelas: a carta clicada (com as de cima) vai para o melhor lugar, de preferência sobre o mesmo naipe.',
      'Atalhos: <b>Ctrl+Z</b> desfaz, <b>H</b> mostra uma dica (aperte de novo para ver a próxima) e <b>D</b> dá cartas.',
    ]],
  ];

  function janelaRegras() {
    const html = `<h2>Regras da Paciência Spider</h2><p class="sub">As mesmas da versão clássica do computador.</p>` +
      REGRAS.map(([t, itens], k) => `<h3>${t}</h3>${k === 0 ? '<div class="exemplo-cartas"></div>' : ''}<div class="regras-sec"><ul>${itens.map(x => `<li>${Desenho.comNaipes(x)}</li>`).join('')}</ul></div>`).join('');
    const j = abrirJanela(html);
    const box = j.querySelector('.exemplo-cartas');
    for (let v = 13; v >= 1; v--) box.append(Desenho.carta((v - 1) * 4, { pequena: true }));
  }

  function janelaNumeros() {
    const col = f => NIVEIS.map(n => `<td>${f(NUM[n])}</td>`).join('');
    const pct = st => (st.jogos ? Math.round((100 * st.vitorias) / st.jogos) + '%' : '—');
    const html = `<h2>Seus números</h2><p class="sub">Guardados neste navegador.</p>
      <table class="tabela-num"><thead><tr><th></th>${NIVEIS.map(n => `<th>${S.NIVEIS[n].nome}</th>`).join('')}</tr></thead><tbody>
      <tr><td>Jogos</td>${col(st => st.jogos)}</tr>
      <tr><td>Vitórias</td>${col(st => st.vitorias)}</tr>
      <tr><td>Aproveitamento</td>${col(pct)}</tr>
      <tr><td>Melhor pontuação</td>${col(st => st.melhor ?? '—')}</tr>
      <tr><td>Menor tempo</td>${col(st => (st.rapido === null ? '—' : relogio(st.rapido)))}</tr>
      <tr><td>Vitórias seguidas agora</td>${col(st => st.seq)}</tr>
      <tr><td>Mais vitórias seguidas</td>${col(st => st.melhorSeq)}</tr>
      </tbody></table>`;
    abrirJanela(html);
  }

  $('#b-menu').onclick = janelaMenu;
  $('#b-desfazer').onclick = desfazer;
  $('#b-dica').onclick = dica;
  $('#b-novo').onclick = janelaNovo;

  // ---------- Distribuição do começo ----------
  async function distribuirInicio() {
    ocupado = true;
    // todas as cartas começam no monte, fechadas
    const box = $('#cartas'), x = G.monteX + 4 * G.mo;
    feitasMini = G.mini;
    J.cartas.forEach((_, id) => {
      const e = criarCarta(id);
      els.set(id, e);
      e.el.style.transition = 'none';
      e.giro.style.transition = 'none';
      e.el.style.transform = `translate(${x}px, ${G.yTopo}px)`;
      e.el.style.zIndex = 10 + id;
      e.el.classList.add('fechada');
      e.x = x; e.y = G.yTopo; e.l = 'm';
      box.append(e.el);
    });
    void box.offsetWidth;
    for (const e of els.values()) { e.el.style.transition = ''; e.giro.style.transition = ''; }
    posicionarVagas();
    Som.embaralha();
    await espera(700);
    const passo = 17;
    render({ atraso: id => (id < 54 ? id * passo : 54 * passo), dur: 320 });
    for (let k = 0; k < 54; k += 3) Som.desliza((k * passo) / 1000);
    await espera(54 * passo + 380);
    ocupado = false;
    renderBarra();
  }

  // ---------- Teclado, tempo, tamanho ----------
  addEventListener('keydown', e => {
    if (!$('#camada').hidden) { if (e.key === 'Escape') fecharJanela(); return; }
    if ($('#jogo').hidden || !J) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); desfazer(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'h') dica();
    else if (k === 'd') darCartas();
  });

  let ultimoTique = performance.now(), tiques = 0;
  setInterval(() => {
    const agora = performance.now(), dt = agora - ultimoTique;
    ultimoTique = agora;
    if (!J || J.fim || !J.comecou || $('#jogo').hidden || document.hidden || !$('#camada').hidden) return;
    J.tempo += Math.min(dt, 2000);
    $('#v-tempo').textContent = relogio(J.tempo);
    if (++tiques % 5 === 0) salvar();
  }, 1000);
  addEventListener('visibilitychange', () => { if (document.hidden) salvar(); });
  addEventListener('pagehide', salvar);

  let medirTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(medirTimer);
    medirTimer = setTimeout(() => { if (!$('#jogo').hidden && J) { medir(); render({ sem: true }); } }, 80);
  });

  // ---------- Começo ----------
  mostrar('inicio');
})();
