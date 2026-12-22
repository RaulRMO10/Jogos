// Paciência (Klondike): a tela inicial, a mesa, o monte, o arrastar e o clique nas cartas, as dicas,
// o desfazer, os pontos (padrão ou Vegas), o tempo, os números e a cascata da vitória.
// As regras ficam em motor.js; a mesa (cartas na tela, arrastar, janelas) em mesa.js.
'use strict';
(() => {
  const { $, criarEl, espera, plural, relogio, ler, gravar, abrirJanela, fecharJanela, janelaAberta, avisar } = Mesa;
  const K = Klondike;
  const PILHA = (k) => K.pilha(J, k);
  const carta = (v, n) => (v - 1) * 4 + n;

  // ---------- Guardado no navegador ----------
  const CHAVE = 'paciencia.jogo.v2', CHAVE_PREF = 'paciencia.preferencias.v2', CHAVE_NUM = 'paciencia.numeros.v2';
  localStorage.removeItem('paciencia.jogo.v1'); // o jogo salvo da versão Spider não serve mais
  const PREF = Object.assign({ virar: 1, pontuacao: 'padrao', som: true }, ler(CHAVE_PREF, {}));
  if (PREF.virar !== 3) PREF.virar = 1;
  if (PREF.pontuacao !== 'vegas') PREF.pontuacao = 'padrao';
  const salvarPref = () => gravar(CHAVE_PREF, PREF);
  Som.ligado = PREF.som;
  const vazio = () => ({ jogos: 0, vitorias: 0, melhor: null, rapido: null, seq: 0, melhorSeq: 0 });
  const NUM = (() => { const g = ler(CHAVE_NUM, {}); return { 1: Object.assign(vazio(), g[1]), 3: Object.assign(vazio(), g[3]), vegas: Object.assign({ saldo: 0, jogos: 0, melhor: null }, g.vegas) }; })();
  const salvarNum = () => gravar(CHAVE_NUM, NUM);

  const VIRADAS = {
    1: { nome: 'Virar 1 carta', resumo: 'O monte vira uma carta por vez. Mais fácil.' },
    3: { nome: 'Virar 3 cartas', resumo: 'Vira três de uma vez e só a de cima joga. O clássico.' },
  };
  const CONTAGENS = {
    padrao: { nome: 'Padrão', resumo: 'pontos e tempo' },
    vegas: { nome: 'Vegas', resumo: 'aposta de $52' },
  };
  const dinheiro = v => `${v < 0 ? '−' : ''}$${Math.abs(v)}`;
  const mostrarPontos = (v, contagem) => (contagem === 'vegas' ? dinheiro(v) : String(v));

  // ---------- Estado ----------
  let J = null;
  let G = null;
  let ocupado = false;
  let dicaLista = [], dicaVez = 0, dicaChave = '', dicaTimer = 0, avisoTravado = '';
  const cartas = Mesa.criarCartas($('#cartas'), id => J.cartas[id]);
  const salvar = () => { if (J && !J.fim) gravar(CHAVE, J); };

  // ---------- Telas ----------
  function mostrar(tela) {
    $('#inicio').hidden = tela !== 'inicio';
    $('#jogo').hidden = tela !== 'jogo';
    if (tela === 'inicio') { tirarCascata(); montarInicio(); }
    renderTopo();
  }
  function renderTopo() {
    $('#topo-info').textContent = !$('#jogo').hidden && J ? `Virar ${J.virar} · ${CONTAGENS[J.pontuacao].nome}` : '';
  }

  // ---------- Início ----------
  function montarCapa() {
    const box = $('#capa');
    if (box.childElementCount) return;
    ['A♠', 'A♥', 'A♣', 'A♦'].forEach((t, k) => {
      const e = Desenho.carta(carta(1, '♠♥♣♦'.indexOf(t.slice(-1))));
      e.classList.add('base-capa');
      e.style.setProperty('--w', '62px');
      e.style.left = `calc(50% - 138px + ${k * 72}px)`;
      e.style.animationDelay = k * 60 + 'ms';
      box.append(e);
    });
    const col = criarEl('div', 'coluna-capa');
    [[13, 0], [12, 1], [11, 2], [10, 3], [9, 0], [8, 1]].forEach(([v, n], k) => {
      const e = Desenho.carta(carta(v, n));
      e.style.top = k * 30 + 'px';
      e.style.animationDelay = 240 + k * 70 + 'ms';
      col.append(e);
    });
    box.append(col);
  }

  function feitoDe(v) { const st = NUM[v]; return st.jogos ? `<span class="feito">${plural(st.vitorias, 'vitória', 'vitórias')} em ${plural(st.jogos, 'jogo', 'jogos')}</span>` : ''; }

  function montarOpcoes(box, escolhido, aoEscolher) {
    box.innerHTML = '';
    for (const v of [1, 3]) {
      const b = criarEl('button', 'opcao', `<b>${VIRADAS[v].nome}</b><small>${VIRADAS[v].resumo}</small>${feitoDe(v)}`);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(v === escolhido));
      b.onclick = () => { box.querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-checked', String(x === b))); aoEscolher(v); };
      box.append(b);
    }
  }
  function montarContagens(box, escolhida, aoEscolher) {
    box.innerHTML = '';
    for (const [k, c] of Object.entries(CONTAGENS)) {
      const b = criarEl('button', '', `${c.nome}<small>${c.resumo}</small>`);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(k === escolhida));
      b.onclick = () => { box.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); aoEscolher(k); };
      box.append(b);
    }
  }

  function montarInicio() {
    montarCapa();
    montarOpcoes($('#viradas'), PREF.virar, v => { PREF.virar = v; salvarPref(); });
    montarContagens($('#contagens'), PREF.pontuacao, k => { PREF.pontuacao = k; salvarPref(); });
    const box = $('#continuar');
    box.innerHTML = '';
    const salvo = ler(CHAVE, null);
    if (salvo && salvo.versao === 2 && salvo.jogo === 'paciencia' && !salvo.fim && salvo.comecou) {
      const c = criarEl('div', 'continuar');
      c.innerHTML = `<p><b>Jogo em andamento</b> · virar ${salvo.virar}, ${CONTAGENS[salvo.pontuacao].nome.toLowerCase()}.<br>${plural(K.naBase(salvo), 'carta nas bases', 'cartas nas bases')}, ${plural(salvo.movimentos, 'jogada', 'jogadas')}, ${relogio(salvo.tempo)}.</p>`;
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

  $('#b-comecar').onclick = () => novoJogo(PREF.virar, PREF.pontuacao);
  $('#b-regras').onclick = janelaRegras;
  $('#b-numeros').onclick = janelaNumeros;

  // ---------- Jogo novo ----------
  // No Vegas, o que o jogo ganhou ou perdeu entra no saldo quando ele termina ou é largado.
  function fecharVegas() {
    if (!J || J.pontuacao !== 'vegas' || !J.contado || J.vegasFechado) return;
    J.vegasFechado = true;
    NUM.vegas.saldo += J.pontos;
    NUM.vegas.jogos++;
    if (J.fim) NUM.vegas.melhor = NUM.vegas.melhor === null ? J.pontos : Math.max(NUM.vegas.melhor, J.pontos);
    salvarNum();
  }
  // Um jogo começado e largado sem vencer quebra a sequência de vitórias.
  function encerrarAtual() {
    if (!J || J.fim) return;
    if (J.contado) { NUM[J.virar].seq = 0; salvarNum(); }
    fecharVegas();
  }

  function novoJogo(virar, pontuacao, semente = null) {
    encerrarAtual();
    J = K.criar({ virar, pontuacao, semente });
    PREF.virar = virar; PREF.pontuacao = pontuacao;
    salvarPref();
    gravar(CHAVE, J);
    abrirMesa(true);
  }

  function abrirMesa(distribuir) {
    fecharJanela();
    mostrar('jogo');
    tirarCascata();
    cartas.limpar();
    medir();
    avisoTravado = '';
    dicaChave = '';
    if (distribuir) distribuirInicio();
    else render({ sem: true });
    renderBarra();
  }

  // ---------- Medidas ----------
  function medir() {
    const r = $('#mesa').getBoundingClientRect();
    const W = r.width, H = r.height;
    const mini = W < 640;
    $('#barra').classList.toggle('estreita', W < 560);
    const barraH = $('#barra').offsetHeight || 60;
    const pad = mini ? 5 : Math.round(Math.max(12, Math.min(26, W * 0.016)));
    const gr = mini ? 0.1 : 0.2;
    let cw = (W - 2 * pad) / (7 + 6 * gr);
    if (!mini) cw = Math.min(cw, (H - barraH - 2 * pad) / 4.1);
    cw = Math.floor(Math.max(30, Math.min(cw, 124)));
    const ch = Math.round(cw * 1.4);
    const g = mini ? (W - 2 * pad - 7 * cw) / 6 : Math.round(cw * gr);
    const larg = 7 * cw + 6 * g, x0 = Math.round((W - larg) / 2);
    const yTopo = pad + (mini ? 4 : 6);
    G = {
      W, H, mini, pad, cw, ch, g, x0, yTopo, barraH,
      yCol: yTopo + ch + Math.max(mini ? 10 : 16, Math.round(cw * 0.22)),
      yFim: H - barraH - pad,
      colX: k => x0 + k * (cw + g),
      leque: cw * (mini ? 0.22 : 0.27),
      fd: cw * (mini ? 0.15 : 0.12), fdMin: cw * 0.05,
      fu: cw * (mini ? 0.44 : 0.3), fuMin: cw * (mini ? 0.27 : 0.2),
    };
    $('#mesa').style.setProperty('--cw', cw + 'px');
    cartas.pequena = mini;
    montarVagas();
    posicionarVagas();
  }

  function posicoes() {
    const P = new Map();
    J.monte.forEach((id, k) => { const s = Math.floor(k / 8) * (G.mini ? 0.6 : 1); P.set(id, { x: G.colX(0) - s, y: G.yTopo - s, z: 10 + k, l: 'm', aberta: false }); });
    const n = J.descarte.length, emLeque = J.virar === 3 ? Math.max(1, Math.min(J.leque || 1, n)) : 1;
    J.descarte.forEach((id, k) => { const j = Math.max(0, k - (n - emLeque)); P.set(id, { x: G.colX(1) + j * G.leque, y: G.yTopo, z: 100 + k, l: 'd', aberta: true }); });
    J.bases.forEach((b, i) => b.forEach((id, k) => P.set(id, { x: G.colX(3 + i), y: G.yTopo, z: 200 + k, l: 'b' + i, aberta: true })));
    J.colunas.forEach((col, c) => {
      const ys = Mesa.leque(col.map(id => !!J.aberta[id]), { y0: G.yCol, disp: G.yFim - G.yCol - G.ch, fd: G.fd, fu: G.fu, fdMin: G.fdMin, fuMin: G.fuMin });
      col.forEach((id, i) => P.set(id, { x: G.colX(c), y: ys[i], z: 1000 + i, l: 'c' + c, aberta: !!J.aberta[id] }));
    });
    return P;
  }

  // Onde está a carta: { pilha, i }.
  function onde(id) {
    for (const k of ['m', 'd', 'b0', 'b1', 'b2', 'b3', 'c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6']) { const i = PILHA(k).indexOf(id); if (i >= 0) return { pilha: k, i }; }
    return null;
  }

  function render(op = {}) {
    if (!J) return;
    cartas.render(posicoes(), op);
    marcarMoveis();
    posicionarVagas();
    renderBarra();
  }

  function marcarMoveis() {
    for (const [id, e] of cartas.els) {
      const w = onde(id);
      e.el.classList.toggle('movel', !!w && w.pilha !== 'm' && K.pegavel(J, w.pilha, w.i));
    }
  }

  // ---------- Vagas e monte ----------
  const ICONE_VOLTA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 11-2.05-4.95M19 4v4h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICONE_FIM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  function montarVagas() {
    const box = $('#vagas');
    if (box.childElementCount) return;
    for (let c = 0; c < 7; c++) { const v = criarEl('div', 'vaga vaga-coluna', 'K'); v.dataset.p = 'c' + c; box.append(v); }
    for (let b = 0; b < 4; b++) { const v = criarEl('div', 'vaga vaga-base', 'A'); v.dataset.p = 'b' + b; box.append(v); }
    box.append(criarEl('div', 'vaga vaga-monte', ICONE_VOLTA));
    const t = criarEl('button', 'toque-monte');
    t.id = 'toque-monte';
    t.onclick = virar;
    $('#mesa').append(t);
  }
  const lugar = (el, x, y, w, h) => { el.style.transform = `translate(${x}px, ${y}px)`; if (w != null) { el.style.width = w + 'px'; el.style.height = h + 'px'; } };
  function posicionarVagas() {
    if (!G) return;
    document.querySelectorAll('.vaga-coluna').forEach(v => lugar(v, G.colX(+v.dataset.p.slice(1)), G.yCol));
    document.querySelectorAll('.vaga-base').forEach(v => lugar(v, G.colX(3 + +v.dataset.p.slice(1)), G.yTopo));
    const vm = $('.vaga-monte'), t = $('#toque-monte');
    lugar(vm, G.colX(0), G.yTopo);
    lugar(t, G.colX(0) - 2, G.yTopo - 4, G.cw + 4, G.ch + 6);
    if (!J) return;
    const motivo = K.motivoMonte(J);
    const icone = motivo ? ICONE_FIM : ICONE_VOLTA;
    if (vm.dataset.i !== icone) { vm.innerHTML = icone; vm.dataset.i = icone; }
    t.disabled = J.fim || motivo === 'vazio';
    t.title = J.monte.length ? `Virar ${J.virar === 1 ? 'uma carta' : 'três cartas'} (espaço)` : motivo === 'limite' ? 'As voltas do monte acabaram' : motivo === 'vazio' ? 'O monte acabou' : 'Virar o descarte de volta para o monte (espaço)';
    t.setAttribute('aria-label', t.title);
  }

  function renderBarra() {
    if (!J) return;
    $('#r-pontos').textContent = J.pontuacao === 'vegas' ? 'Vegas' : 'Pontos';
    $('#v-pontos').textContent = mostrarPontos(J.pontos, J.pontuacao);
    $('#v-jogadas').textContent = J.movimentos;
    $('#v-tempo').textContent = relogio(J.tempo);
    $('#b-desfazer').disabled = !K.podeDesfazer(J) || ocupado;
    $('#b-dica').disabled = J.fim;
    $('#mesa').classList.toggle('pronta', !ocupado);
  }

  // ---------- Jogadas ----------
  function depoisDaJogada() {
    if (J.comecou && !J.contado) { J.contado = true; NUM[J.virar].jogos++; salvarNum(); }
    limparDica();
    salvar();
  }

  async function jogar(de, i, para, voar = null) {
    const op = K.mover(J, de, i, para);
    if (!op) return false;
    depoisDaJogada();
    render({ voar });
    if (para[0] === 'b') Som.pousa(0.22); else Som.pousa(0.16);
    if (op.virou) Som.vira(0.24);
    await depois();
    return true;
  }

  async function depois() {
    if (J.fim) { await vitoria(); return; }
    if (K.podeTerminar(J)) { await terminarSozinho(); return; }
    verTravado();
  }

  async function virar() {
    if (ocupado || !J || J.fim || arr.ativo) return;
    if (!J.monte.length) {
      const motivo = K.motivoMonte(J);
      if (motivo === 'limite') {
        Som.erro();
        avisar(J.virar === 1 ? 'No Vegas virando uma, o monte passa <b>uma vez só</b>.' : 'No Vegas virando três, o monte passa <b>três vezes</b>, e elas acabaram.');
        return;
      }
      if (motivo === 'vazio') return;
      const op = K.reciclar(J);
      if (!op) return;
      depoisDaJogada();
      const ids = J.monte.slice(), ordem = new Map(ids.map((id, k) => [id, (ids.length - 1 - k) * 8]));
      render({ atraso: id => ordem.get(id), dur: 260 });
      Som.embaralha();
      if (op.dp) avisar(`O descarte voltou para o monte: <b>${op.dp}</b> pontos.`, 2200);
      verTravado();
      return;
    }
    const op = K.virarMonte(J);
    if (!op) return;
    depoisDaJogada();
    const ordem = new Map(op.ids.map((id, k) => [id, k * 70]));
    render({ atraso: id => ordem.get(id), dur: 280 });
    op.ids.forEach((_, k) => Som.desliza((k * 70) / 1000));
    verTravado();
  }

  function desfazer() {
    if (ocupado || !J || arr.ativo || !K.podeDesfazer(J)) return;
    K.desfazer(J);
    limparDica();
    avisoTravado = '';
    render();
    Som.desliza();
    salvar();
  }

  // Clique numa carta: ela (com as de cima) vai para o melhor lugar, a base primeiro.
  function tocar(id) {
    if (ocupado || !J || J.fim) return;
    const w = onde(id);
    if (!w) return;
    if (w.pilha === 'm') { virar(); return; }
    if (w.pilha[0] === 'b' || !K.pegavel(J, w.pilha, w.i)) return;
    const para = K.melhorDestino(J, w.pilha, w.i);
    if (!para) { cartas.tremer(PILHA(w.pilha).slice(w.i)); return; }
    jogar(w.pilha, w.i, para);
  }

  // Botão direito (ou a tecla B): tudo o que já pode subir vai para as bases.
  async function subirTudo() {
    if (ocupado || !J || J.fim) return;
    let feitas = 0;
    ocupado = true;
    renderBarra();
    try {
      for (let s = menorSubida(); s; s = menorSubida()) {
        K.mover(J, s.de, s.i, s.para);
        feitas++;
        render({ dur: 240 });
        Som.pousa(0.12);
        await espera(130);
      }
    } finally { ocupado = false; }
    if (!feitas) { Som.erro(); avisar('Nenhuma carta pode subir para as bases agora.'); renderBarra(); return; }
    depoisDaJogada();
    renderBarra();
    await depois();
  }
  function menorSubida() {
    const s = K.subidas(J);
    if (!s.length) return null;
    return s.reduce((a, b) => (K.valor(J.cartas[PILHA(b.de)[b.i]]) < K.valor(J.cartas[PILHA(a.de)[a.i]]) ? b : a));
  }

  // Monte e descarte vazios e tudo aberto: as cartas sobem sozinhas, da menor para a maior.
  async function terminarSozinho() {
    ocupado = true;
    renderBarra();
    avisar('Tudo aberto: as cartas sobem sozinhas.', 1800);
    try {
      for (let s = menorSubida(); s && !J.fim; s = menorSubida()) {
        K.mover(J, s.de, s.i, s.para);
        render({ dur: 220 });
        Som.desliza();
        await espera(95);
      }
    } finally { ocupado = false; }
    salvar();
    if (J.fim) await vitoria();
  }

  // ---------- Arrastar ----------
  function pegar(id) {
    if (ocupado || !J || J.fim) return null;
    const w = onde(id);
    if (!w || w.pilha === 'm' || !K.pegavel(J, w.pilha, w.i)) return null;
    return { ids: PILHA(w.pilha).slice(w.i), de: w.pilha, i: w.i };
  }
  function alvo(pego, dx, dy) {
    const e0 = cartas.get(pego.ids[0]), x = e0.x + dx, y = e0.y + dy;
    const area = (ax, ay, aw, ah) => Math.max(0, Math.min(x + G.cw, ax + aw) - Math.max(x, ax)) * Math.max(0, Math.min(y + G.ch, ay + ah) - Math.max(y, ay));
    const cands = [];
    for (let k = 0; k < 7; k++) {
      const p = 'c' + k, col = J.colunas[k];
      if (p === pego.de) continue;
      const fundo = col.length ? cartas.get(col[col.length - 1]).y : G.yCol;
      const a = area(G.colX(k), G.yCol, G.cw, fundo - G.yCol + G.ch);
      if (a > 0) cands.push([a, p]);
    }
    if (pego.ids.length === 1) for (let b = 0; b < 4; b++) { const p = 'b' + b; if (p === pego.de) continue; const a = area(G.colX(3 + b), G.yTopo, G.cw, G.ch); if (a > 0) cands.push([a, p]); }
    cands.sort((p, q) => q[0] - p[0]);
    for (const [, p] of cands) if (K.podeMover(J, pego.de, pego.i, p)) return p;
    return null;
  }
  function marcarAlvo(p) {
    cartas.desmarcar('alvo-arrasto');
    document.querySelectorAll('.vaga.alvo').forEach(v => v.classList.remove('alvo'));
    if (!p) return;
    const q = PILHA(p);
    if (q.length) cartas.marcar('alvo-arrasto', [q[q.length - 1]]);
    else document.querySelector(`.vaga[data-p="${p}"]`).classList.add('alvo');
  }
  function soltar(pego, p) {
    if (p) jogar(pego.de, pego.i, p, pego.ids);
    else render({ voar: pego.ids });
  }
  const arr = Mesa.arrastar($('#cartas'), { pronto: () => !ocupado && !!J && !J.fim, pegar, alvo, marcar: marcarAlvo, soltar, tocar, recusar: () => {}, els: cartas.els });

  $('#mesa').addEventListener('contextmenu', e => { if (!J || $('#jogo').hidden) return; e.preventDefault(); subirTudo(); });

  // ---------- Dicas ----------
  function limparDica() {
    clearTimeout(dicaTimer);
    cartas.desmarcar('dica', 'dica-alvo');
    document.querySelectorAll('.vaga.dica-alvo').forEach(v => v.classList.remove('dica-alvo'));
    const t = $('#toque-monte');
    if (t) t.classList.remove('dica');
  }
  function dica() {
    if (ocupado || !J || J.fim || arr.ativo) return;
    const chave = `${J.movimentos}|${J.historico.length}`;
    if (chave !== dicaChave) { dicaChave = chave; dicaVez = 0; dicaLista = K.jogadas(J); }
    limparDica();
    if (!dicaLista.length) { Som.erro(); avisar('Não há jogadas. Dá para <b>desfazer</b> ou começar outro jogo.', 3600); return; }
    const d = dicaLista[dicaVez % dicaLista.length];
    dicaVez++;
    Som.tique();
    if (d.virar) {
      const t = $('#toque-monte');
      void t.offsetWidth;
      t.classList.add('dica');
      avisar(J.monte.length ? 'Nada na mesa: <b>vire o monte</b>.' : 'Nada na mesa: <b>vire o descarte de volta</b> para o monte.');
    } else {
      cartas.marcar('dica', PILHA(d.de).slice(d.i));
      const q = PILHA(d.para);
      if (q.length) cartas.marcar('dica-alvo', [q[q.length - 1]]);
      else { const v = document.querySelector(`.vaga[data-p="${d.para}"]`); void v.offsetWidth; v.classList.add('dica-alvo'); }
      if (dicaLista.length > 1) avisar(`Dica ${((dicaVez - 1) % dicaLista.length) + 1} de ${dicaLista.length}. Aperte de novo para ver outra.`, 1900);
    }
    dicaTimer = setTimeout(limparDica, 2000);
  }
  function verTravado() {
    if (!J || J.fim || avisoTravado === String(J.movimentos)) return;
    if (!K.semSaida(J)) return;
    avisoTravado = String(J.movimentos);
    setTimeout(() => avisar('Parece que não há mais saída. Dá para <b>desfazer</b> ou começar outro jogo.', 4200), 400);
  }

  // ---------- Vitória ----------
  let cascataEl = null;
  function tirarCascata() { if (cascataEl) { cascataEl.remove(); cascataEl = null; } document.querySelectorAll('.dica-cascata').forEach(x => x.remove()); }

  async function vitoria() {
    if (J.registrado) return;
    J.registrado = true;
    ocupado = true;
    const st = NUM[J.virar], tempo = Math.round(J.tempo), pts = J.pontos;
    if (!J.contado) { J.contado = true; st.jogos++; }
    st.vitorias++;
    st.seq++;
    st.melhorSeq = Math.max(st.melhorSeq, st.seq);
    const rec = { tempo: st.rapido === null || tempo < st.rapido, pontos: false };
    st.rapido = st.rapido === null ? tempo : Math.min(st.rapido, tempo);
    if (J.pontuacao === 'padrao') { rec.pontos = st.melhor === null || pts > st.melhor; st.melhor = st.melhor === null ? pts : Math.max(st.melhor, pts); }
    salvarNum();
    fecharVegas();
    localStorage.removeItem(CHAVE);
    renderBarra();
    Som.vitoria();
    await espera(350);
    // a cascata: os Reis primeiro, depois as Damas… até os Ases
    const lista = [];
    for (let v = 12; v >= 0; v--) for (let b = 0; b < 4; b++) { const id = J.bases[b][v]; if (id === undefined) continue; const e = cartas.get(id); lista.push({ id, c: J.cartas[id], x: e.x, y: e.y }); }
    const aviso = criarEl('div', 'dica-cascata', 'Toque na mesa para continuar');
    $('#mesa').append(aviso);
    cascataEl = await Mesa.cascata($('#mesa'), lista, G.cw, id => { const e = cartas.get(id); if (e) e.el.style.visibility = 'hidden'; });
    aviso.remove();
    ocupado = false;
    janelaVitoria(pts, tempo, rec);
  }

  function janelaVitoria(pts, tempo, rec) {
    const st = NUM[J.virar], v = J.virar, p = J.pontuacao;
    const vegas = p === 'vegas';
    const sub = vegas
      ? `Neste jogo: <b>${dinheiro(pts)}</b>. Saldo no Vegas: <b>${dinheiro(NUM.vegas.saldo)}</b>.`
      : `Virando ${v === 1 ? 'uma' : 'três'}.${J.bonus ? ` Bônus de tempo: <b>${J.bonus}</b>.` : ''}${st.seq > 1 ? ` São <b>${st.seq} vitórias seguidas</b>.` : ''}`;
    const j = abrirJanela(`<h2 class="titulo-fim">Você <span class="ouro">venceu!</span></h2>
      <p class="sub">${sub}</p>
      <div class="resumo-fim">
        <div class="${rec.pontos ? 'recorde' : ''}"><small>${vegas ? 'Vegas' : 'Pontos'}</small><b>${mostrarPontos(pts, p)}</b></div>
        <div class="${rec.tempo ? 'recorde' : ''}"><small>Tempo</small><b>${relogio(tempo)}</b></div>
        <div><small>Jogadas</small><b>${J.movimentos}</b></div>
      </div>
      <div class="rodape"><button class="botao botao-fantasma" data-a="mudar">Mudar o jogo</button><button class="botao botao-ouro" data-a="denovo">Jogar de novo</button></div>`, { estreita: true });
    j.querySelector('[data-a="denovo"]').onclick = () => novoJogo(v, p);
    j.querySelector('[data-a="mudar"]').onclick = janelaNovo;
  }

  // ---------- Janelas ----------
  function janelaNovo() {
    let v = J ? J.virar : PREF.virar, p = J ? J.pontuacao : PREF.pontuacao;
    const conta = J && J.contado && !J.fim;
    const j = abrirJanela(`<h2>Novo jogo</h2><p class="sub">${conta ? 'O jogo de agora fica como não vencido.' : 'Escolha como jogar.'}</p>
      <div class="campo" style="margin-top:14px"><span class="rotulo-campo">Do monte</span><div class="opcoes" data-a="viradas"></div></div>
      <div class="campo" style="margin-top:14px"><span class="rotulo-campo">Pontos</span><div class="segmentos" data-a="contagens"></div></div>
      <div class="rodape"><button class="botao botao-fantasma" data-a="cancelar">Cancelar</button><button class="botao botao-ouro" data-a="comecar">Começar</button></div>`, { estreita: true });
    montarOpcoes(j.querySelector('[data-a="viradas"]'), v, x => { v = x; });
    montarContagens(j.querySelector('[data-a="contagens"]'), p, x => { p = x; });
    j.querySelector('[data-a="cancelar"]').onclick = fecharJanela;
    j.querySelector('[data-a="comecar"]').onclick = () => novoJogo(v, p);
  }

  function janelaMenu() {
    const noJogo = !$('#jogo').hidden && J;
    const j = abrirJanela(`<h2>Menu</h2>
      <div class="menu-lista">
        <label class="chave"><input type="checkbox" data-a="som"${PREF.som ? ' checked' : ''}>Som</label>
        ${noJogo ? '<button class="botao botao-fantasma" data-a="novo">Novo jogo</button>' : ''}
        ${noJogo && !J.fim ? '<button class="botao botao-fantasma" data-a="reiniciar">Recomeçar este jogo (as mesmas cartas)</button>' : ''}
        ${noJogo && !J.fim ? '<button class="botao botao-fantasma" data-a="subir">Mandar para as bases tudo o que pode subir</button>' : ''}
        <button class="botao botao-fantasma" data-a="regras">Regras</button>
        <button class="botao botao-fantasma" data-a="numeros">Seus números</button>
        ${noJogo ? '<button class="botao botao-fantasma" data-a="inicio">Ir para o início (o jogo fica salvo)</button>' : ''}
      </div>`, { estreita: true });
    j.querySelector('[data-a="som"]').onchange = e => { PREF.som = Som.ligado = e.target.checked; salvarPref(); };
    const acao = (a, f) => { const b = j.querySelector(`[data-a="${a}"]`); if (b) b.onclick = f; };
    acao('novo', janelaNovo);
    acao('reiniciar', () => {
      const { virar: v, pontuacao: p, semente } = J;
      if (J.contado && !confirm('Recomeçar com as mesmas cartas? O jogo de agora fica como não vencido.')) return;
      novoJogo(v, p, semente);
    });
    acao('subir', () => { fecharJanela(); subirTudo(); });
    acao('regras', janelaRegras);
    acao('numeros', janelaNumeros);
    acao('inicio', () => { fecharJanela(); salvar(); mostrar('inicio'); });
  }

  const REGRAS = [
    ['O objetivo', [
      'Levar as 52 cartas para as <b>quatro bases</b> lá em cima, uma para cada naipe, do <b>Ás ao Rei</b>.',
    ]],
    ['A mesa', [
      'Sete colunas: a primeira com 1 carta, a segunda com 2, e assim até a sétima, com 7. Só a última carta de cada coluna fica aberta.',
      'As outras 24 cartas ficam no <b>monte</b>, no canto de cima.',
    ]],
    ['As colunas', [
      'Nas colunas as cartas descem em <b>cores alternadas</b>: um 6 vermelho vai sobre um 7 preto, um 5 preto sobre o 6 vermelho, e assim por diante.',
      'Dá para mover várias cartas abertas juntas, desde que a de baixo caiba onde vai.',
      'Uma <b>coluna vazia</b> só recebe um <b>Rei</b> (ou uma sequência que comece com o Rei).',
      'Quando a carta fechada no fim de uma coluna fica descoberta, ela vira.',
    ]],
    ['As bases', [
      'Cada base começa com um <b>Ás</b> e sobe no mesmo naipe: A, 2, 3… até o Rei.',
      'Dá para devolver uma carta da base para as colunas quando ela ajuda (na contagem padrão isso custa 15 pontos).',
    ]],
    ['O monte', [
      'Clique no monte para virar <b>uma carta</b> (ou <b>três</b>, se escolheu virar três). Só a de cima do descarte pode ser jogada.',
      'Quando o monte acaba, clique no lugar dele para virar o descarte de volta e dar outra volta.',
    ]],
    ['Pontos: contagem padrão', [
      'Do descarte para uma coluna: <b>+5</b>. Para uma base, do descarte ou de uma coluna: <b>+10</b>. Virar uma carta fechada da coluna: <b>+5</b>. Da base de volta para uma coluna: <b>−15</b>.',
      'Virando uma, cada volta no monte depois da primeira custa <b>100</b>. Virando três, as três primeiras voltas são livres e cada uma depois custa <b>20</b>.',
      'A cada 10 segundos de jogo saem <b>2 pontos</b>. Os pontos nunca ficam abaixo de zero.',
      'Ao vencer, entra o bônus de tempo: <b>700.000 dividido pelos segundos</b> de jogo (se o jogo levou 30 segundos ou mais).',
    ]],
    ['Pontos: Vegas', [
      'Você aposta <b>$52</b> no começo e ganha <b>$5</b> por carta que chega às bases. O jogo dá lucro a partir de 11 cartas.',
      'Virando uma, o monte passa <b>uma vez só</b>; virando três, passa <b>três vezes</b>.',
      'O saldo de todos os jogos no Vegas fica guardado em “Seus números”.',
    ]],
    ['Como jogar aqui', [
      'Arraste as cartas ou clique nelas: a carta vai para o melhor lugar, a base primeiro.',
      'O <b>botão direito</b> na mesa (ou a tecla <b>B</b>) manda para as bases tudo o que já pode subir. Quando o monte acaba e todas as cartas estão abertas, o jogo termina sozinho.',
      'Atalhos: <b>Ctrl+Z</b> desfaz, <b>H</b> mostra uma dica (aperte de novo para ver a próxima) e o <b>espaço</b> vira o monte.',
    ]],
  ];

  function janelaRegras() {
    const html = `<h2>Regras da Paciência</h2><p class="sub">As mesmas da Paciência clássica do computador.</p>` +
      REGRAS.map(([t, itens], k) => `<h3>${t}</h3>${k === 2 ? '<div class="exemplo-cartas"></div>' : ''}<div class="regras-sec"><ul>${itens.map(x => `<li>${Desenho.comNaipes(x)}</li>`).join('')}</ul></div>`).join('');
    const j = abrirJanela(html);
    const box = j.querySelector('.exemplo-cartas');
    [[13, 0], [12, 1], [11, 2], [10, 3], [9, 0], [8, 1], [7, 2], [6, 3]].forEach(([v, n]) => box.append(Desenho.carta(carta(v, n), { pequena: true })));
  }

  function janelaNumeros() {
    const col = f => [1, 3].map(v => `<td>${f(NUM[v])}</td>`).join('');
    const pct = st => (st.jogos ? Math.round((100 * st.vitorias) / st.jogos) + '%' : '—');
    const vg = NUM.vegas;
    const html = `<h2>Seus números</h2><p class="sub">Guardados neste navegador.</p>
      <table class="tabela-num"><thead><tr><th></th><th>Virar 1</th><th>Virar 3</th></tr></thead><tbody>
      <tr><td>Jogos</td>${col(st => st.jogos)}</tr>
      <tr><td>Vitórias</td>${col(st => st.vitorias)}</tr>
      <tr><td>Aproveitamento</td>${col(pct)}</tr>
      <tr><td>Melhor pontuação</td>${col(st => st.melhor ?? '—')}</tr>
      <tr><td>Menor tempo</td>${col(st => (st.rapido === null ? '—' : relogio(st.rapido)))}</tr>
      <tr><td>Vitórias seguidas agora</td>${col(st => st.seq)}</tr>
      <tr><td>Mais vitórias seguidas</td>${col(st => st.melhorSeq)}</tr>
      </tbody></table>
      <h3>Vegas</h3><div class="linhas">
      <div class="linha-num"><span>Saldo de todos os jogos</span><b class="${vg.saldo >= 0 ? 'positivo' : 'negativo'}">${dinheiro(vg.saldo)}</b></div>
      <div class="linha-num"><span>Jogos no Vegas</span><b>${vg.jogos}</b></div>
      <div class="linha-num"><span>Melhor jogo vencido</span><b>${vg.melhor === null ? '—' : dinheiro(vg.melhor)}</b></div>
      </div>`;
    abrirJanela(html);
  }

  $('#b-menu').onclick = janelaMenu;
  $('#b-desfazer').onclick = desfazer;
  $('#b-dica').onclick = dica;
  $('#b-novo').onclick = janelaNovo;

  // ---------- A distribuição ----------
  async function distribuirInicio() {
    ocupado = true;
    renderBarra();
    const todos = J.cartas.map((_, id) => id);
    cartas.colocar(todos, G.colX(0), G.yTopo, false, 'm');
    posicionarVagas();
    Som.embaralha();
    await espera(520);
    // as 28 das colunas saem do monte na ordem da distribuição (ids 0 a 27)
    const passo = 42;
    render({ atraso: id => (id < 28 ? id * passo : 0), dur: 300 });
    for (let k = 0; k < 28; k += 2) Som.desliza((k * passo) / 1000);
    await espera(28 * passo + 340);
    ocupado = false;
    renderBarra();
  }

  // ---------- Teclado, tempo, tamanho ----------
  addEventListener('keydown', e => {
    if (janelaAberta()) { if (e.key === 'Escape') fecharJanela(); return; }
    if ($('#jogo').hidden || !J) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); desfazer(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'h') dica();
    else if (k === ' ' || k === 'd') { e.preventDefault(); virar(); }
    else if (k === 'b') subirTudo();
  });

  let ultimoTique = performance.now(), tiques = 0;
  setInterval(() => {
    const agora = performance.now(), dt = agora - ultimoTique;
    ultimoTique = agora;
    if (!J || J.fim || !J.comecou || $('#jogo').hidden || document.hidden || janelaAberta()) return;
    J.tempo += Math.min(dt, 2000);
    if (K.tempoPassou(J)) renderBarra(); else $('#v-tempo').textContent = relogio(J.tempo);
    if (++tiques % 5 === 0) salvar();
  }, 1000);
  addEventListener('visibilitychange', () => { if (document.hidden) salvar(); });
  addEventListener('pagehide', salvar);

  let medirTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(medirTimer);
    medirTimer = setTimeout(() => { if (!$('#jogo').hidden && J && !ocupado) { tirarCascata(); medir(); render({ sem: true }); } }, 80);
  });

  mostrar('inicio');
})();
