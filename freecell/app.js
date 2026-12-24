// FreeCell: a tela inicial, a mesa (as células, as bases e as oito colunas), o arrastar e o clique nas
// cartas, as cartas que sobem sozinhas, as dicas, o desfazer, o tempo, os números e a cascata da vitória.
// As regras ficam em motor.js; a mesa (cartas na tela, arrastar, janelas) em ../paciencia/mesa.js.
'use strict';
(() => {
  const { $, criarEl, espera, plural, relogio, ler, gravar, abrirJanela, fecharJanela, janelaAberta, avisar } = Mesa;
  const F = FreeCell;
  const PILHA = k => F.cartasDe(J, k);
  const carta = (v, n) => (v - 1) * 4 + n;
  const milhar = n => n.toLocaleString('pt-BR');
  const valido = n => Number.isInteger(n) && n >= 1 && n <= F.MAXIMO;

  // ---------- Guardado no navegador ----------
  const CHAVE = 'freecell.jogo.v1', CHAVE_PREF = 'freecell.preferencias.v1', CHAVE_NUM = 'freecell.numeros.v1';
  const PREF = Object.assign({ escolha: 'sorteado', numero: 1, som: true }, ler(CHAVE_PREF, {}));
  if (PREF.escolha !== 'numero') PREF.escolha = 'sorteado';
  if (!valido(PREF.numero)) PREF.numero = 1;
  const salvarPref = () => gravar(CHAVE_PREF, PREF);
  Som.ligado = PREF.som;
  const NUM = Object.assign({ jogos: 0, vitorias: 0, seq: 0, melhorSeq: 0, rapido: null, menosJogadas: null, vencidos: [] }, ler(CHAVE_NUM, {}));
  if (!Array.isArray(NUM.vencidos)) NUM.vencidos = [];
  const salvarNum = () => gravar(CHAVE_NUM, NUM);

  // ---------- Estado ----------
  let J = null;
  let G = null;
  let ocupado = false;
  let dicaLista = [], dicaVez = 0, dicaChave = '', dicaTimer = 0, travadoEm = -1, excesso = null;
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
    const noJogo = !$('#jogo').hidden && J && !J.fim;
    $('#topo-info').textContent = noJogo ? `Até ${plural(F.capacidade(J), 'carta', 'cartas')} de uma vez` : '';
  }

  // ---------- Início ----------
  function montarCapa() {
    const box = $('#capa');
    if (box.childElementCount) return;
    const nas = { 1: carta(7, 3), 3: carta(12, 0) };
    for (let k = 0; k < 4; k++) {
      const cel = criarEl('div', 'celula-capa');
      cel.style.left = `calc(50% - 142px + ${k * 72}px)`;
      cel.style.animationDelay = k * 60 + 'ms';
      if (nas[k] !== undefined) { const e = Desenho.carta(nas[k]); e.style.setProperty('--w', '62px'); cel.append(e); }
      box.append(cel);
    }
    const col = criarEl('div', 'coluna-capa');
    [[13, 1], [12, 2], [11, 3], [10, 0], [9, 1], [8, 2]].forEach(([v, n], k) => {
      const e = Desenho.carta(carta(v, n));
      e.style.top = k * 30 + 'px';
      e.style.animationDelay = 240 + k * 70 + 'ms';
      col.append(e);
    });
    box.append(col);
  }

  // A escolha do jogo (sorteado ou pelo número), na tela inicial e na janela de jogo novo.
  const ESCOLHAS = {
    sorteado: { nome: 'Jogo sorteado', resumo: 'Um dos 1.000.000 de jogos, ao acaso.' },
    numero: { nome: 'Escolher o número', resumo: 'Os mesmos números do FreeCell clássico do computador.' },
  };
  const htmlEscolha = () => `<div class="campo"><span class="rotulo-campo">Qual jogo</span><div class="opcoes" role="radiogroup"></div></div>
    <div class="campo campo-numero" hidden>
      <span class="rotulo-campo">Número do jogo (1 a 1.000.000)</span>
      <div class="linha-numero"><input class="entrada" type="text" inputmode="numeric" maxlength="9" autocomplete="off" spellcheck="false" aria-label="Número do jogo"><button class="botao botao-fantasma" type="button" data-a="sortear">Sortear</button></div>
      <small class="nota-numero"></small>
    </div>`;
  function notaDoNumero(n) {
    if (!valido(n)) return ['Escolha um número de 1 a 1.000.000.', true];
    if (n === 11982) return ['Este é o famoso jogo sem solução: dá para tentar, mas ninguém vence.', true];
    if (F.SEM_SOLUCAO.includes(n)) return ['Este é um dos 8 jogos sem solução entre os 1.000.000.', true];
    if (NUM.vencidos.includes(n)) return ['Você já venceu este jogo.', false];
    return ['', false];
  }
  // Devolve () => o número escolhido, null (sortear) ou undefined (número inválido).
  function montarEscolha(raiz) {
    raiz.innerHTML = htmlEscolha();
    const box = raiz.querySelector('.opcoes'), campo = raiz.querySelector('.campo-numero'), ent = raiz.querySelector('input'), nota = raiz.querySelector('.nota-numero');
    let escolha = PREF.escolha;
    ent.value = PREF.numero;
    const lerNumero = () => { const t = ent.value.replace(/[.\s]/g, ''); return /^\d+$/.test(t) ? +t : NaN; };
    const atualizar = () => {
      campo.hidden = escolha !== 'numero';
      const [txt, ruim] = notaDoNumero(lerNumero());
      nota.textContent = txt;
      nota.classList.toggle('aviso-numero', ruim);
    };
    for (const [k, o] of Object.entries(ESCOLHAS)) {
      const b = criarEl('button', 'opcao', `<b>${o.nome}</b><small>${o.resumo}</small>`);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(k === escolha));
      b.onclick = () => {
        box.querySelectorAll('.opcao').forEach(x => x.setAttribute('aria-checked', String(x === b)));
        escolha = PREF.escolha = k;
        salvarPref();
        atualizar();
        if (k === 'numero') ent.focus();
      };
      box.append(b);
    }
    ent.onfocus = () => ent.select();
    ent.oninput = () => { const n = lerNumero(); if (valido(n)) { PREF.numero = n; salvarPref(); } atualizar(); };
    raiz.querySelector('[data-a="sortear"]').onclick = () => { ent.value = PREF.numero = F.sortearNumero(); salvarPref(); atualizar(); Som.tique(); };
    atualizar();
    return () => {
      if (escolha !== 'numero') return null;
      const n = lerNumero();
      if (valido(n)) return n;
      Som.erro();
      ent.focus();
      nota.classList.remove('aviso-numero');
      void nota.offsetWidth;
      nota.classList.add('aviso-numero');
      return undefined;
    };
  }

  let escolhaInicio = null;
  function montarInicio() {
    montarCapa();
    escolhaInicio = montarEscolha($('#escolha-inicio'));
    $('#escolha-inicio input').onkeydown = e => { if (e.key === 'Enter') $('#b-comecar').click(); };
    const box = $('#continuar');
    box.innerHTML = '';
    const salvo = ler(CHAVE, null);
    if (salvo && salvo.versao === 1 && salvo.jogo === 'freecell' && !salvo.fim && salvo.comecou && !F.conferir(salvo)) {
      const c = criarEl('div', 'continuar');
      c.innerHTML = `<p><b>Jogo nº ${milhar(salvo.numero)} em andamento</b>.<br>${plural(F.naBase(salvo), 'carta nas bases', 'cartas nas bases')}, ${plural(salvo.movimentos, 'jogada', 'jogadas')}, ${relogio(salvo.tempo)}.</p>`;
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

  $('#b-comecar').onclick = () => { const n = escolhaInicio(); if (n !== undefined) novoJogo(n); };
  $('#b-regras').onclick = janelaRegras;
  $('#b-numeros').onclick = janelaNumeros;

  // ---------- Jogo novo ----------
  // Um jogo começado e largado sem vencer conta como perdido e quebra a sequência de vitórias.
  function encerrarAtual() {
    if (!J || J.fim) return;
    if (J.contado && NUM.seq) { NUM.seq = 0; salvarNum(); }
  }

  function novoJogo(numero = null) {
    encerrarAtual();
    J = F.criar({ numero });
    gravar(CHAVE, J);
    abrirMesa(true);
  }

  function abrirMesa(distribuir) {
    fecharJanela();
    mostrar('jogo');
    tirarCascata();
    cartas.limpar();
    medir();
    travadoEm = -1;
    dicaChave = '';
    if (distribuir) distribuirInicio();
    else { render({ sem: true }); verTravado(); }
    renderBarra();
  }

  // ---------- Medidas ----------
  function medir() {
    const r = $('#mesa').getBoundingClientRect();
    const W = r.width, H = r.height;
    const mini = W < 640;
    $('#barra').classList.toggle('estreita', W < 560);
    const barraH = $('#barra').offsetHeight || 60;
    const pad = mini ? 4 : Math.round(Math.max(12, Math.min(26, W * 0.016)));
    const gr = mini ? 0.06 : 0.16;
    let cw = (W - 2 * pad) / (8 + 7 * gr);
    if (!mini) cw = Math.min(cw, (H - barraH - 2 * pad) / 5.2);
    cw = Math.floor(Math.max(30, Math.min(cw, 118)));
    const ch = Math.round(cw * 1.4);
    const g = mini ? (W - 2 * pad - 8 * cw) / 7 : Math.round(cw * gr);
    const larg = 8 * cw + 7 * g, x0 = Math.round((W - larg) / 2);
    const yTopo = pad + (mini ? 4 : 6);
    // Em cima, as células ficam juntas à esquerda e as bases juntas à direita, com um vão largo no meio:
    // com tudo cheio, dá para ver de longe quais são as quatro células e quais são as quatro bases.
    const gi = Math.max(2, Math.round(g * 0.4));
    G = {
      W, H, mini, pad, cw, ch, g, gi, x0, larg, yTopo, barraH,
      yCol: yTopo + ch + Math.max(mini ? 12 : 24, Math.round(cw * 0.3)),
      yFim: H - barraH - pad,
      colX: k => x0 + k * (cw + g),
      celX: k => x0 + k * (cw + gi),
      baseX: b => x0 + larg - cw - (3 - b) * (cw + gi),
      fu: cw * (mini ? 0.46 : 0.3), fuMin: cw * (mini ? 0.27 : 0.2),
    };
    $('#mesa').style.setProperty('--cw', cw + 'px');
    cartas.pequena = mini;
    montarVagas();
    posicionarVagas();
  }

  function posicoes() {
    const P = new Map();
    J.celulas.forEach((id, x) => { if (id !== null) P.set(id, { x: G.celX(x), y: G.yTopo, z: 300 + x, l: 'l' + x, aberta: true }); });
    J.bases.forEach((b, i) => b.forEach((id, k) => P.set(id, { x: G.baseX(i), y: G.yTopo, z: 200 + k, l: 'b' + i, aberta: true })));
    J.colunas.forEach((col, c) => {
      const ys = Mesa.leque(col.map(() => true), { y0: G.yCol, disp: G.yFim - G.yCol - G.ch, fd: G.fu, fu: G.fu, fdMin: G.fuMin, fuMin: G.fuMin });
      col.forEach((id, i) => P.set(id, { x: G.colX(c), y: ys[i], z: 1000 + i, l: 'c' + c, aberta: true }));
    });
    return P;
  }

  // Onde está a carta: { pilha, i }.
  function onde(id) {
    const x = J.celulas.indexOf(id);
    if (x >= 0) return { pilha: 'l' + x, i: 0 };
    for (let b = 0; b < 4; b++) { const i = J.bases[b].indexOf(id); if (i >= 0) return { pilha: 'b' + b, i }; }
    for (let c = 0; c < 8; c++) { const i = J.colunas[c].indexOf(id); if (i >= 0) return { pilha: 'c' + c, i }; }
    return null;
  }

  function render(op = {}) {
    if (!J) return;
    cartas.render(posicoes(), op);
    marcarMoveis();
    renderBarra();
    renderTopo();
  }

  function marcarMoveis() {
    for (const [id, e] of cartas.els) {
      const w = onde(id);
      e.el.classList.toggle('movel', !!w && F.pegavel(J, w.pilha, w.i));
    }
  }

  // ---------- Vagas ----------
  function montarVagas() {
    const box = $('#vagas');
    if (box.childElementCount) return;
    box.append(criarEl('div', 'grupo grupo-celulas', '<span>Células livres</span>'), criarEl('div', 'grupo grupo-bases', '<span>Bases · do Ás ao Rei</span>'));
    for (let x = 0; x < 4; x++) { const v = criarEl('div', 'vaga vaga-celula'); v.dataset.p = 'l' + x; box.append(v); }
    for (let b = 0; b < 4; b++) { const v = criarEl('div', 'vaga vaga-base', 'A'); v.dataset.p = 'b' + b; box.append(v); }
    for (let c = 0; c < 8; c++) { const v = criarEl('div', 'vaga vaga-coluna'); v.dataset.p = 'c' + c; box.append(v); }
  }
  const lugar = (el, x, y) => { el.style.transform = `translate(${x}px, ${y}px)`; };
  function posicionarVagas() {
    if (!G) return;
    document.querySelectorAll('.vaga-celula').forEach(v => lugar(v, G.celX(+v.dataset.p.slice(1)), G.yTopo));
    document.querySelectorAll('.vaga-base').forEach(v => lugar(v, G.baseX(+v.dataset.p.slice(1)), G.yTopo));
    // A moldura de cada grupo passa um pouco das cartas: continua à vista com as oito vagas cheias.
    const m = G.mini ? 3 : Math.max(5, Math.round(G.cw * 0.07)), larg4 = 4 * G.cw + 3 * G.gi + 2 * m;
    for (const [sel, x] of [['.grupo-celulas', G.celX(0)], ['.grupo-bases', G.baseX(0)]]) {
      const el = document.querySelector(sel);
      lugar(el, x - m, G.yTopo - m);
      el.style.width = larg4 + 'px'; el.style.height = G.ch + 2 * m + 'px';
    }
    document.querySelectorAll('.vaga-coluna').forEach(v => lugar(v, G.colX(+v.dataset.p.slice(1)), G.yCol));
  }

  function renderBarra() {
    if (!J) return;
    $('#v-numero').textContent = milhar(J.numero);
    $('#v-jogadas').textContent = J.movimentos;
    $('#v-tempo').textContent = relogio(J.tempo);
    $('#v-faltam').textContent = 52 - F.naBase(J);
    $('#b-desfazer').disabled = !F.podeDesfazer(J) || ocupado;
    $('#b-dica').disabled = J.fim;
    $('#mesa').classList.toggle('pronta', !ocupado);
  }

  // ---------- Jogadas ----------
  function depoisDaJogada() {
    if (J.comecou && !J.contado) { J.contado = true; NUM.jogos++; salvarNum(); }
    limparDica();
    salvar();
  }

  // A jogada desliza primeiro; as cartas que sobem sozinhas vão depois, uma de cada vez.
  // Devolve quanto tempo a animação leva.
  function animar(ops, voar = null) {
    const atrasos = new Map(), conta = {};
    let fim = 300;
    for (let k = ops.length - 1; k >= 1; k--) {
      const o = ops[k], b = PILHA(o.para);
      conta[o.para] = (conta[o.para] || 0) + 1;
      const d = 200 + (k - 1) * 110;
      atrasos.set(b[b.length - conta[o.para]], d);
      Som.pousa(d / 1000 + 0.2, 0.7);
      fim = Math.max(fim, d + 300);
    }
    render({ voar, atraso: atrasos.size ? id => atrasos.get(id) || 0 : null });
    return fim;
  }

  async function jogar(de, i, para, voar = null) {
    const ops = F.mover(J, de, i, para);
    if (!ops) return false;
    depoisDaJogada();
    Som.pousa(para[0] === 'b' ? 0.22 : 0.16);
    const t = animar(ops, voar);
    if (ops.length > 1) {
      ocupado = true;
      renderBarra();
      await espera(t - 120);
      ocupado = false;
      renderBarra();
    }
    await depois();
    return true;
  }

  async function depois() {
    if (J.fim) { await espera(260); await vitoria(); return; }
    if (F.podeTerminar(J)) { await terminarSozinho(); return; }
    verTravado();
  }

  function desfazer() {
    if (ocupado || !J || arr.ativo || !F.podeDesfazer(J)) return;
    F.desfazer(J);
    limparDica();
    travadoEm = -1;
    render();
    Som.desliza();
    salvar();
  }

  function avisoCapacidade(para) {
    const vazia = !J.colunas[+para.slice(1)].length, cap = F.capacidade(J, vazia), l = F.celulasLivres(J), v = F.colunasVazias(J) - (vazia ? 1 : 0);
    Som.erro();
    avisar(`Agora dá para mover <b>${plural(cap, 'carta', 'cartas')}</b> de uma vez${vazia ? ' para a coluna vazia' : ''}: ${plural(l, 'célula livre', 'células livres')} e ${vazia ? plural(v, 'outra coluna vazia', 'outras colunas vazias') : plural(v, 'coluna vazia', 'colunas vazias')}.`, 4200);
  }

  // Clique numa carta: ela (com as de cima) vai para a base, uma coluna ou uma célula livre.
  function tocar(id, pego) {
    if (ocupado || !J || J.fim || !pego) return;
    if (pego.erro) { cartas.tremer(pego.ids); return; }
    const para = F.melhorDestino(J, pego.de, pego.i);
    if (para) { jogar(pego.de, pego.i, para); return; }
    for (let k = 0; k < 8; k++) if (F.excedeCapacidade(J, pego.de, pego.i, 'c' + k)) { cartas.tremer(pego.ids); avisoCapacidade('c' + k); return; }
    cartas.tremer(pego.ids);
  }

  function menorSubida() {
    const s = F.subidas(J);
    if (!s.length) return null;
    return s.reduce((a, b) => (F.valor(J.cartas[PILHA(b.de)[b.i]]) < F.valor(J.cartas[PILHA(a.de)[a.i]]) ? b : a));
  }

  // Botão direito (ou a tecla B): tudo o que já pode subir vai para as bases.
  async function subirTudo() {
    if (ocupado || !J || J.fim) return;
    let feitas = 0;
    ocupado = true;
    renderBarra();
    try {
      for (let s = menorSubida(); s && !J.fim; s = menorSubida()) {
        F.mover(J, s.de, s.i, s.para);
        feitas++;
        render({ dur: 240 });
        Som.pousa(0.12);
        await espera(150);
      }
    } finally { ocupado = false; }
    if (!feitas) { Som.erro(); avisar('Nenhuma carta pode subir para as bases agora.'); renderBarra(); return; }
    depoisDaJogada();
    renderBarra();
    await depois();
  }

  // Todas as colunas em ordem: o resto sobe sozinho, da menor para a maior.
  async function terminarSozinho() {
    ocupado = true;
    renderBarra();
    avisar('Tudo em ordem: as cartas sobem sozinhas.', 1800);
    try {
      for (let s = menorSubida(); s && !J.fim; s = menorSubida()) {
        F.mover(J, s.de, s.i, s.para, { automatico: false });
        render({ dur: 220 });
        Som.desliza();
        await espera(85);
      }
    } finally { ocupado = false; }
    if (J.fim) { await espera(300); await vitoria(); } else salvar();
  }

  // ---------- Arrastar ----------
  function pegar(id) {
    if (ocupado || !J || J.fim) return null;
    const w = onde(id);
    if (!w || w.pilha[0] === 'b') return null;
    const ids = PILHA(w.pilha).slice(w.i);
    if (!F.pegavel(J, w.pilha, w.i)) return { ids, erro: true };
    return { ids, de: w.pilha, i: w.i };
  }
  function alvo(pego, dx, dy) {
    excesso = null;
    if (pego.erro) return null;
    const e0 = cartas.get(pego.ids[0]), x = e0.x + dx, y = e0.y + dy;
    const area = (ax, ay, aw, ah) => Math.max(0, Math.min(x + G.cw, ax + aw) - Math.max(x, ax)) * Math.max(0, Math.min(y + G.ch, ay + ah) - Math.max(y, ay));
    const cands = [];
    for (let k = 0; k < 8; k++) {
      const p = 'c' + k, col = J.colunas[k];
      if (p === pego.de) continue;
      const fundo = col.length ? cartas.get(col[col.length - 1]).y : G.yCol;
      const a = area(G.colX(k), G.yCol, G.cw, fundo - G.yCol + G.ch);
      if (a > 0) cands.push([a, p]);
    }
    if (pego.ids.length === 1) {
      for (let k = 0; k < 4; k++) { const p = 'l' + k; if (p === pego.de) continue; const a = area(G.celX(k), G.yTopo, G.cw, G.ch); if (a > 0) cands.push([a, p]); }
      for (let b = 0; b < 4; b++) { const a = area(G.baseX(b), G.yTopo, G.cw, G.ch); if (a > 0) cands.push([a, 'b' + b]); }
    }
    cands.sort((p, q) => q[0] - p[0]);
    for (const [, p] of cands) {
      if (F.podeMover(J, pego.de, pego.i, p)) return p;
      if (!excesso && F.excedeCapacidade(J, pego.de, pego.i, p)) excesso = p;
    }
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
    if (p) { jogar(pego.de, pego.i, p, pego.ids); return; }
    render({ voar: pego.ids });
    if (excesso) avisoCapacidade(excesso);
  }
  const arr = Mesa.arrastar($('#cartas'), { pronto: () => !ocupado && !!J && !J.fim, pegar, alvo, marcar: marcarAlvo, soltar, tocar, recusar: pego => cartas.tremer(pego.ids), els: cartas.els });

  $('#mesa').addEventListener('contextmenu', e => { if (!J || $('#jogo').hidden) return; e.preventDefault(); subirTudo(); });

  // ---------- Dicas ----------
  function limparDica() {
    clearTimeout(dicaTimer);
    cartas.desmarcar('dica', 'dica-alvo');
    document.querySelectorAll('.vaga.dica-alvo').forEach(v => v.classList.remove('dica-alvo'));
  }
  function dica() {
    if (ocupado || !J || J.fim || arr.ativo) return;
    const chave = `${J.movimentos}|${J.historico.length}`;
    if (chave !== dicaChave) { dicaChave = chave; dicaVez = 0; dicaLista = F.jogadas(J); }
    limparDica();
    if (!dicaLista.length) {
      Som.erro();
      avisar(F.temJogada(J) ? 'Nenhuma jogada boa à vista. Guarde uma carta numa <b>célula livre</b> ou <b>desfaça</b>.' : 'Não há jogadas. Dá para <b>desfazer</b> ou começar outro jogo.', 3800);
      return;
    }
    const d = dicaLista[dicaVez % dicaLista.length];
    dicaVez++;
    Som.tique();
    cartas.marcar('dica', PILHA(d.de).slice(d.i));
    const q = PILHA(d.para);
    if (q.length) cartas.marcar('dica-alvo', [q[q.length - 1]]);
    else { const v = document.querySelector(`.vaga[data-p="${d.para}"]`); void v.offsetWidth; v.classList.add('dica-alvo'); }
    if (dicaLista.length > 1) avisar(`Dica ${((dicaVez - 1) % dicaLista.length) + 1} de ${dicaLista.length}. Aperte de novo para ver outra.`, 1900);
    dicaTimer = setTimeout(limparDica, 2000);
  }

  // Sem nenhuma jogada possível: o jogo acabou, a não ser que desfaça.
  function verTravado() {
    if (!J || J.fim || travadoEm === J.movimentos || F.temJogada(J)) return;
    travadoEm = J.movimentos;
    setTimeout(() => {
      if (!J || J.fim || F.temJogada(J) || janelaAberta() || $('#jogo').hidden) return;
      Som.erro();
      const j = abrirJanela(`<h2>Sem jogadas</h2><p class="sub">Não sobrou nenhuma jogada: as células estão cheias e nenhuma carta cabe em outro lugar. Dá para desfazer e tentar outro caminho.</p>
        <div class="rodape"><button class="botao botao-fantasma" data-a="novo">Outro jogo</button><button class="botao botao-fantasma" data-a="reiniciar">Recomeçar este</button>${F.podeDesfazer(J) ? '<button class="botao botao-ouro" data-a="desfazer">Desfazer</button>' : ''}</div>`, { estreita: true });
      const bd = j.querySelector('[data-a="desfazer"]');
      if (bd) bd.onclick = () => { fecharJanela(); desfazer(); };
      j.querySelector('[data-a="reiniciar"]').onclick = () => novoJogo(J.numero);
      j.querySelector('[data-a="novo"]').onclick = janelaNovo;
    }, 450);
  }

  // ---------- Vitória ----------
  let cascataEl = null;
  function tirarCascata() { if (cascataEl) { cascataEl.remove(); cascataEl = null; } document.querySelectorAll('.dica-cascata').forEach(x => x.remove()); }

  async function vitoria() {
    if (J.registrado) return;
    J.registrado = true;
    ocupado = true;
    const tempo = Math.round(J.tempo), jog = J.movimentos;
    if (!J.contado) { J.contado = true; NUM.jogos++; }
    NUM.vitorias++;
    NUM.seq++;
    NUM.melhorSeq = Math.max(NUM.melhorSeq, NUM.seq);
    const rec = { tempo: NUM.rapido === null || tempo < NUM.rapido, jogadas: NUM.menosJogadas === null || jog < NUM.menosJogadas };
    NUM.rapido = NUM.rapido === null ? tempo : Math.min(NUM.rapido, tempo);
    NUM.menosJogadas = NUM.menosJogadas === null ? jog : Math.min(NUM.menosJogadas, jog);
    const repetido = NUM.vencidos.includes(J.numero);
    if (!repetido) { NUM.vencidos.push(J.numero); if (NUM.vencidos.length > 2000) NUM.vencidos.splice(0, NUM.vencidos.length - 2000); }
    salvarNum();
    localStorage.removeItem(CHAVE);
    renderBarra();
    renderTopo();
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
    janelaVitoria(tempo, jog, rec, repetido);
  }

  function janelaVitoria(tempo, jog, rec, repetido) {
    const sub = `Jogo nº <b>${milhar(J.numero)}</b>${repetido ? ', que você já tinha vencido' : ''}.${NUM.seq > 1 ? ` São <b>${NUM.seq} vitórias seguidas</b>.` : ''}`;
    const j = abrirJanela(`<h2 class="titulo-fim">Você <span class="ouro">venceu!</span></h2>
      <p class="sub">${sub}</p>
      <div class="resumo-fim">
        <div class="${rec.tempo ? 'recorde' : ''}"><small>Tempo</small><b>${relogio(tempo)}</b></div>
        <div class="${rec.jogadas ? 'recorde' : ''}"><small>Jogadas</small><b>${jog}</b></div>
        <div><small>Vitórias</small><b>${NUM.vitorias}</b></div>
      </div>
      <div class="rodape"><button class="botao botao-fantasma" data-a="escolher">Escolher o número</button><button class="botao botao-ouro" data-a="outro">Outro jogo</button></div>`, { estreita: true });
    j.querySelector('[data-a="outro"]').onclick = () => novoJogo(null);
    j.querySelector('[data-a="escolher"]').onclick = () => { PREF.escolha = 'numero'; salvarPref(); janelaNovo(); };
  }

  // ---------- Janelas ----------
  function janelaNovo() {
    const conta = J && J.contado && !J.fim;
    const j = abrirJanela(`<h2>Novo jogo</h2><p class="sub">${conta ? 'O jogo de agora fica como perdido.' : 'Sorteie um jogo ou escolha pelo número.'}</p>
      <div class="escolha" style="margin-top:16px"></div>
      <div class="rodape"><button class="botao botao-fantasma" data-a="cancelar">Cancelar</button><button class="botao botao-ouro" data-a="comecar">Começar</button></div>`, { estreita: true });
    const escolher = montarEscolha(j.querySelector('.escolha'));
    j.querySelector('[data-a="cancelar"]').onclick = fecharJanela;
    j.querySelector('[data-a="comecar"]').onclick = () => { const n = escolher(); if (n !== undefined) novoJogo(n); };
    j.querySelector('input').onkeydown = e => { if (e.key === 'Enter') j.querySelector('[data-a="comecar"]').click(); };
  }

  function janelaMenu() {
    const noJogo = !$('#jogo').hidden && J;
    const j = abrirJanela(`<h2>Menu</h2>
      <div class="menu-lista">
        <label class="chave"><input type="checkbox" data-a="som"${PREF.som ? ' checked' : ''}>Som</label>
        ${noJogo ? '<button class="botao botao-fantasma" data-a="novo">Novo jogo</button>' : ''}
        ${noJogo && !J.fim ? `<button class="botao botao-fantasma" data-a="reiniciar">Recomeçar o jogo nº ${milhar(J.numero)}</button>` : ''}
        ${noJogo && !J.fim ? '<button class="botao botao-fantasma" data-a="subir">Mandar para as bases tudo o que pode subir</button>' : ''}
        <button class="botao botao-fantasma" data-a="regras">Regras</button>
        <button class="botao botao-fantasma" data-a="numeros">Seus números</button>
        ${noJogo ? '<button class="botao botao-fantasma" data-a="inicio">Ir para o início (o jogo fica salvo)</button>' : ''}
      </div>`, { estreita: true });
    j.querySelector('[data-a="som"]').onchange = e => { PREF.som = Som.ligado = e.target.checked; salvarPref(); };
    const acao = (a, f) => { const b = j.querySelector(`[data-a="${a}"]`); if (b) b.onclick = f; };
    acao('novo', janelaNovo);
    acao('reiniciar', () => {
      if (J.contado && !confirm('Recomeçar com as mesmas cartas? O jogo de agora fica como perdido.')) return;
      novoJogo(J.numero);
    });
    acao('subir', () => { fecharJanela(); subirTudo(); });
    acao('regras', janelaRegras);
    acao('numeros', janelaNumeros);
    acao('inicio', () => { fecharJanela(); salvar(); mostrar('inicio'); });
  }

  const REGRAS = [
    ['O objetivo', [
      'Levar as 52 cartas para as <b>quatro bases</b>, em cima à direita, uma para cada naipe, do <b>Ás ao Rei</b>.',
    ]],
    ['A mesa', [
      'As 52 cartas são dadas <b>abertas</b> em oito colunas: quatro com 7 cartas e quatro com 6. Nada fica escondido: todo jogo pode ser pensado do começo ao fim.',
      'Em cima, à esquerda, ficam as <b>quatro células livres</b>; à direita, as quatro bases.',
    ]],
    ['As colunas', [
      'Nas colunas as cartas descem em <b>cores alternadas</b>: um 6 vermelho vai sobre um 7 preto, um 5 preto sobre o 6 vermelho, e assim por diante.',
      'Só a última carta de cada coluna pode sair. Uma <b>coluna vazia</b> recebe qualquer carta.',
    ]],
    ['As células livres', [
      'Cada célula guarda <b>uma carta qualquer</b>, pelo tempo que precisar. De lá ela volta para uma coluna ou sobe para a base.',
    ]],
    ['Várias cartas de uma vez', [
      'A regra é mover uma carta por vez, mas uma sequência em cores alternadas anda junta quando caberia passando carta por carta pelas células livres e colunas vazias.',
      'Dá para mover <b>(células livres + 1) × 2 para cada coluna vazia</b>. Com 2 células livres e nenhuma coluna vazia: 3 cartas. Com 2 células e 1 coluna vazia: 6. Indo para uma coluna vazia, ela não conta.',
    ]],
    ['As bases', [
      'Cada base começa com um <b>Ás</b> e sobe no mesmo naipe: A, 2, 3… até o Rei. Carta que chegou à base não volta.',
      'As cartas que ninguém mais vai precisar <b>sobem sozinhas</b>: Ás e 2 sempre; as outras quando as duas bases da outra cor já chegaram ao valor de baixo (o 5♥ sobe quando o 4♠ e o 4♣ já estão nas bases).',
      'Quando todas as colunas ficam em ordem, do maior para o menor, o jogo termina sozinho.',
    ]],
    ['Os números dos jogos', [
      'São <b>1.000.000 de jogos</b> numerados, com as mesmas cartas dos números do FreeCell clássico do computador: o jogo nº 1 daqui é o nº 1 de lá.',
      'Quase todos têm solução. Só 8 não têm, e o mais famoso é o <b>nº 11.982</b>. O sorteio pula esses 8.',
    ]],
    ['Como jogar aqui', [
      'Arraste as cartas ou clique nelas: a carta vai para a base, para uma coluna ou, se não houver lugar, para uma célula livre. Clicando no meio de uma sequência, ela vai junto com as de cima.',
      'O <b>botão direito</b> na mesa (ou a tecla <b>B</b>) manda para as bases tudo o que já pode subir.',
      'Atalhos: <b>Ctrl+Z</b> desfaz (quantas vezes quiser), <b>H</b> mostra uma dica (aperte de novo para ver a próxima) e <b>F2</b> começa outro jogo.',
    ]],
  ];

  function janelaRegras() {
    const html = `<h2>Regras do FreeCell</h2><p class="sub">As mesmas do FreeCell clássico do computador.</p>` +
      REGRAS.map(([t, itens], k) => `<h3>${t}</h3>${k === 2 ? '<div class="exemplo-cartas"></div>' : ''}<div class="regras-sec"><ul>${itens.map(x => `<li>${Desenho.comNaipes(x)}</li>`).join('')}</ul></div>`).join('');
    const j = abrirJanela(html);
    const box = j.querySelector('.exemplo-cartas');
    [[13, 1], [12, 0], [11, 3], [10, 2], [9, 1], [8, 0], [7, 3], [6, 2]].forEach(([v, n]) => box.append(Desenho.carta(carta(v, n), { pequena: true })));
  }

  function janelaNumeros() {
    const pct = NUM.jogos ? Math.round((100 * NUM.vitorias) / NUM.jogos) + '%' : '—';
    const linhas = [
      ['Jogos', NUM.jogos], ['Vitórias', NUM.vitorias], ['Aproveitamento', pct],
      ['Vitórias seguidas agora', NUM.seq], ['Mais vitórias seguidas', NUM.melhorSeq],
      ['Menor tempo', NUM.rapido === null ? '—' : relogio(NUM.rapido)], ['Menos jogadas', NUM.menosJogadas ?? '—'],
      ['Jogos diferentes vencidos', NUM.vencidos.length],
    ];
    abrirJanela(`<h2>Seus números</h2><p class="sub">Guardados neste navegador. Jogo começado e largado conta como derrota.</p>
      <div class="linhas" style="margin-top:14px">${linhas.map(([a, b]) => `<div class="linha-num"><span>${a}</span><b>${b}</b></div>`).join('')}</div>`, { estreita: true });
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
    cartas.colocar(todos, Math.round((G.W - G.cw) / 2), G.yCol + G.ch * 0.4, false, 'm');
    Som.embaralha();
    await espera(480);
    // as cartas saem uma a uma, da esquerda para a direita, viradas para cima (como no jogo dado na mão)
    const passo = 20;
    render({ atraso: id => id * passo, dur: 320 });
    for (let k = 0; k < 52; k += 3) Som.desliza((k * passo) / 1000);
    await espera(52 * passo + 380);
    // Ases (e 2) que já ficaram no fim de uma coluna sobem sozinhos
    const ops = F.subirSozinhas(J);
    if (ops.length) { const t = animar([null, ...ops]); await espera(t); }
    gravar(CHAVE, J);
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
    else if (k === 'b') subirTudo();
    else if (e.key === 'F2') { e.preventDefault(); janelaNovo(); }
  });

  let ultimoTique = performance.now(), tiques = 0;
  setInterval(() => {
    const agora = performance.now(), dt = agora - ultimoTique;
    ultimoTique = agora;
    if (!J || J.fim || !J.comecou || $('#jogo').hidden || document.hidden || janelaAberta()) return;
    J.tempo += Math.min(dt, 2000);
    $('#v-tempo').textContent = relogio(J.tempo);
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
