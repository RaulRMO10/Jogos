// Rever e explorar: a partida vira uma árvore. Em qualquer lance dá para ver os melhores caminhos,
// seguir um deles passo a passo ou jogar uma ideia própria no tabuleiro.
const Revisao = {
  entrar(arg) {
    const [id, alvo] = arg.split('/'), r = (this.r = Dados.d.jogos.find(j => String(j.id) === id));
    if (!r?.det) { App.ir('historico'); return; }
    // Cada nó: { i, n (meio-lance), pai, filhos, fen, m, u, d (o que a análise guardou), principal, v (veredito de variante) }
    this.nos = []; this.ficha = {}; this.guia = null; this.aba = 'explorar'; this.vivo = null;
    const c = new Chess(r.fenIni);
    let no = this.novo({ fen: c.fen(), principal: true, n: 0 });
    for (const l of r.det) { const m = c.move({ from: l.u.slice(0, 2), to: l.u.slice(2, 4), promotion: l.u[4] }); no = this.novo({ pai: no, fen: c.fen(), m, u: l.u, d: l, principal: true }); }
    this.fim = no;
    App.tab.girar(r.cor);
    const el = App.corpo(`<div class="abas" role="tablist" aria-label="Revisão"><button type="button" role="tab" id="ab-explorar" aria-controls="p-explorar">Explorar</button><button type="button" role="tab" id="ab-resumo" aria-controls="p-resumo">Resumo da partida</button></div>
      <div id="p-explorar" role="tabpanel" aria-labelledby="ab-explorar"><div id="cand"></div><div class="notas" id="notas"></div></div>
      <div id="p-resumo" role="tabpanel" aria-labelledby="ab-resumo"><h1>${esc(r.abertura || 'Partida')}</h1><p class="sub">${new Date(r.data).toLocaleDateString('pt-BR')} · ${{ v: 'Vitória', d: 'Derrota', e: 'Empate' }[r.res]} · ${esc(r.motivo)}</p>
      <figure class="graf-chance"><figcaption>Sua chance de ganhar, lance a lance</figcaption><div id="graf"></div></figure>${momentos(r)}${oQueTreinar(r.temas) ? `<p class="aula">${oQueTreinar(r.temas)}</p>` : ''}${numeros(r)}${contagem(r)}</div>`);
    el.onclick = e => this.clique(e);
    const cand = $('#cand'), acende = e => this.espiar(e.target.closest('[data-c]'));
    cand.onpointerover = acende; cand.onfocusin = acende; cand.onpointerleave = () => this.espiar(null); cand.onfocusout = () => this.espiar(null);
    // A lista não troca de lugar embaixo do dedo apertado nem do mouse em movimento, prestes a clicar.
    cand.onpointermove = e => { if (e.pointerType === 'mouse') { this.mexeu = performance.now(); clearTimeout(this.arruma); this.arruma = setTimeout(() => this.candidatos(), 800); } };
    cand.onpointerdown = () => { this.segura = true; }; this.solta = () => setTimeout(() => { if (this.segura) { this.segura = false; this.candidatos(); } }, 60); addEventListener('pointerup', this.solta); addEventListener('pointercancel', this.solta);
    this.trocaAba('explorar'); this.grafico();
    const pedido = alvo != null && this.nos[+alvo + 1];
    this.vai(pedido || this.erroDepois(this.nos[0]) || this.fim);
  },
  sair() { $('#dica-graf').hidden = true; removeEventListener('pointerup', this.solta); removeEventListener('pointercancel', this.solta); this.ficha = {}; clearTimeout(this.arruma); Motor.parar(); },
  novo(x) { const no = { filhos: [], pai: null, n: x.pai ? x.pai.n + 1 : 0, ...x, i: this.nos.length }; this.nos.push(no); if (no.pai) no.pai.filhos.push(no); return no; },

  // ---------- quem é quem ----------
  meu(no) { return no.m?.color === this.r.cor; },
  vez: no => no.fen.split(' ')[1],
  paraMim(a, cor) { return cor === this.r.cor ? a : Analise.vira(a); },
  rotulo(no) { const p = no.pai.fen.split(' '); return `${p[5]}${p[1] === 'w' ? '.' : '...'} ${Analise.pt(no.m.san)}`; },
  // Avaliação depois do lance, do seu ponto de vista. Partidas antigas só guardaram a chance das brancas.
  avalDe(no) {
    const d = no.d;
    if (!d) return no.v ? this.paraMim(no.v.avaliacao, no.m.color) : null;
    if (d.x !== undefined) return this.paraMim(decod(d.x), no.m.color);
    return d.w == null ? null : this.paraMim({ cp: d.w >= 100 ? 1500 : d.w <= 0 ? -1500 : Math.round(-Math.log(2 / ((d.w - 50) / 50 + 1) - 1) / 0.00368208), mate: null }, 'w');
  },
  erroDepois(no) { for (let x = no; x; x = x.filhos.find(f => f.principal)) if (x !== no && this.meu(x) && ['erro', 'grave'].includes(x.d.c)) return x; return null; },
  tronco(no) { while (!no.principal) no = no.pai; return no; },
  doJogo: no => (no.principal ? no.filhos.find(f => f.principal) : null),

  // ---------- andar ----------
  vai(no) {
    if (!no) return;
    this.no = no; if (no.pai) no.pai.ultimo = no;
    const f = (this.ficha = {}), fim = new Chess(no.fen).isGameOver(), d = no.d, r = this.r;
    App.tab.mostrar(no.fen, { quem: fim ? null : this.vez(no), ultimo: no.m && [no.m.from, no.m.to] });
    App.jogadores({ [r.cor]: 'Você', [outraCor(r.cor)]: r.nivel ? `${NIVEIS[r.nivel - 1].nome}, nível ${r.nivel}` : r.rival || 'Adversário' }, no.fen);
    if (no.m && RUINS.includes(d?.c || no.v?.classe)) App.tab.marcar({ [no.m.to]: d?.c || no.v.classe });
    this.vivo = null;
    const a = this.avalDe(no); a ? App.barra(a, r.cor, r.cor) : no.principal && App.barra(null);
    this.falaDoLance(); this.notas(); this.candidatos(); this.cursor(); this.pes(fim);
    if (fim && App.tab.jogo.isCheckmate()) $('#barra span').textContent = '#';
    if (fim) Motor.parar(); else Motor.aoVivo(no.fen, (linhas, pronto) => { if (f !== this.ficha) return; this.vivo = { linhas, pronto }; App.barra(linhas[0], this.vez(no), r.cor); this.candidatos(); });
    if (!no.principal && !no.v) this.julga(no, f);
  },
  async julga(no, f) {
    const hist = []; for (let x = no.pai; x?.m; x = x.pai) hist.unshift(x.m);
    const lances = [...hist.map(m => ({ m })), { antes: no.pai.fen, depois: no.fen, uci: no.u, m: enxuto(no.m) }], v = await julgar(lances, lances.length - 1, 800, () => f === this.ficha);
    if (!v) return;
    no.v = v;
    if (f === this.ficha) { this.falaDoLance(); this.notas(); if (RUINS.includes(v.classe)) App.tab.marcar({ [no.m.to]: v.classe }); }
  },
  // Joga um ou mais lances a partir de um nó, reaproveitando os que já existem.
  segue(de, ucis) {
    let no = de;
    for (const u of ucis) {
      const ja = no.filhos.find(x => x.u === u);
      if (ja) { no = ja; continue; }
      const x = Analise.joga(no.fen, u);
      if (!x) break;
      no = this.novo({ pai: no, fen: x.c.fen(), m: x.m, u });
    }
    return no;
  },
  aoJogar(uci) { this.guia = null; const no = this.segue(this.no, [uci]); Som.lance(no.m); this.vai(no); },
  // O próximo passo: o que já foi visitado, a linha escolhida, ou o melhor lance do motor.
  adiante() {
    const no = this.no;
    if (no.principal && this.doJogo(no)) return { no: this.doJogo(no) };
    if (this.guia?.length) { const [de, uci] = this.guia[0]; if (de === no.fen) return { uci }; }
    if (no.filhos.length) return { no: no.ultimo || no.filhos[0] };
    const u = this.vivo?.linhas[0]?.pv[0];
    return u ? { uci: u } : null;
  },
  proximo() {
    const p = this.adiante();
    if (!p) return;
    if (this.guia?.length && this.guia[0][1] === p.uci) this.guia.shift();
    const no = p.no || this.segue(this.no, [p.uci]);
    Som.lance(no.m); this.vai(no);
  },
  anterior() { if (this.no.pai) this.vai(this.no.pai); },
  // Guarda a continuação de uma linha para o botão de avançar seguir por ela.
  escolhe(de, pv, k) {
    const passos = Analise.passos(de.fen, pv), fens = [de.fen, ...passos.map(p => p.fen)];
    this.guia = passos.map((p, i) => [fens[i], p.uci]).slice(k + 1);
    const no = this.segue(de, pv.slice(0, k + 1));
    if (no.m) Som.lance(no.m);
    this.vai(no);
  },
  // "E se eu tivesse jogado o melhor?": volta um lance e entra na linha certa.
  async melhorLinha() {
    const no = this.no, b = no.d?.b || no.v?.melhor, f = this.ficha;
    if (!b) return;
    const l = await Motor.analisar(no.pai.fen, { ms: 800 }), pv = l?.find(x => x.pv[0] === b)?.pv || no.v?.linha || [b];
    if (f === this.ficha) this.escolhe(no.pai, pv, 0);
  },

  // ---------- a fala ----------
  falaDoLance() {
    const no = this.no, r = this.r;
    if (!no.pai) return App.falar('Posição inicial. Avance a partida, escolha um dos lances sugeridos ou jogue o seu no tabuleiro.');
    const meu = this.meu(no), n = this.rotulo(no) + '.', v = no.v, d = no.d, dele = t => (meu ? t : doOutro(t)), com = t => { const s = Analise.pt(no.m.san); return t.startsWith(s + ' ') ? this.rotulo(no) + t.slice(s.length) : `${n} ${t}`; }, blocos = [], bts = [];
    if (no.principal) {
      const ruim = RUINS.includes(d.c);
      blocos.push({ selo: d.c, texto: d.c ? com(dele(d.t || '')) : n }, d.r && dele(d.r));
      if (d.z >= 10 && d.y !== undefined) blocos.push({ texto: this.numeros(decod(d.x), decod(d.y), no.m.color), fraco: true });
      if (d.q) blocos.push(`Na partida, a sua primeira ideia foi ${Analise.pt(d.q)}.`);
      if (d.b) bts.push({ t: `Ver a linha de ${Analise.pt(d.bs)}`, id: 'linha-melhor', principal: ruim, f: () => this.melhorLinha() });
    } else {
      const base = this.tronco(no), jogo = this.nos.find(x => x.principal && x.n === no.n);
      if (v) { blocos.push({ selo: v.classe, texto: com(dele(v.textos.join(' '))) }, v.resposta && dele(v.resposta)); if (v.cp >= 10 && !v.igual) blocos.push({ texto: this.numeros(v.avaliacao, v.topo, no.m.color), fraco: true }); } else {
        const pq = Analise.motivos(no.pai.fen, no.u, no.pai.m); blocos.push(`${n} ${pq.length ? Analise.frase(dele(Analise.junta(pq.slice(0, 2)))) + '.' : ''}`);
      }
      const a = jogo && this.avalDe(jogo), aqui = v && this.paraMim(v.avaliacao, no.m.color);
      if (a && aqui) blocos.push({ texto: `Na partida, neste ponto, você estava em ${Analise.aval(a)}. Aqui está em ${Analise.aval(aqui)}.`, fraco: true });
      else if (!base.pai) blocos.push({ texto: 'Fora da partida desde o começo.', fraco: true });
      if (v && RUINS.includes(v.classe)) bts.push({ t: `Ver a linha de ${Analise.pt(v.melhorSan)}`, id: 'linha-melhor', f: () => this.melhorLinha() });
    }
    const c = no.principal ? d.c : v?.classe;
    App.falar(blocos, { humor: meu && RUINS.includes(c) ? 'alerta' : meu && c === 'melhor' ? 'feliz' : 'normal', botoes: bts });
    if (r && no.principal && d.b && RUINS.concat('bom').includes(d.c)) App.tab.setas([{ de: d.b.slice(0, 2), para: d.b.slice(2, 4), cor: MARCA.melhor }]);
  },
  numeros(ficou, daria, cor) { return `Para você: ficou em ${Analise.aval(this.paraMim(ficou, cor))}, com o melhor${cor === this.r.cor ? '' : ' dele'} ficaria em ${Analise.aval(this.paraMim(daria, cor))}.`; },


  // ---------- próximos lances possíveis ----------
  candidatos() {
    if (this.segura) return;
    const el = $('#cand'), no = this.no, foco = el.contains(document.activeElement) ? document.activeElement.dataset : null, minha = this.vez(no) === this.r.cor, jogo = this.doJogo(no), c = new Chess(no.fen);
    if (c.isGameOver()) { el.innerHTML = `<p class="cand-cab"><b>Fim desta linha</b></p><p class="cand-sub">${c.isCheckmate() ? 'Xeque-mate.' : 'Empate.'}</p>`; return; }
    const v = this.vivo, ult = no.m && enxuto(no.m), cor = this.vez(no);
    let linhas = v?.linhas || [];
    const antes = this.mostradas?.no === no && performance.now() - (this.mexeu || -1e4) < 750 ? this.mostradas.linhas : [];
    if (antes.length) { const ja = antes.map(l => l.pv[0]); linhas = [...antes.map(l => linhas.find(x => x.pv[0] === l.pv[0]) || l), ...linhas.filter(l => !ja.includes(l.pv[0]))]; }
    this.mostradas = { no, linhas }; // o clique usa sempre o que está escrito na tela
    const chip = a => { const m = this.paraMim(a, cor), x = m.mate != null ? m.mate * 1000 : m.cp; return `<em class="av ${x >= 50 ? 'pos' : x <= -50 ? 'neg' : ''}">${m.mate != null ? (m.mate > 0 ? 'mate ' : '−mate ') + Math.abs(m.mate) : Analise.aval(m)}</em>`; };
    no.pq ||= {};
    const itens = linhas.map((l, i) => {
      const ps = Analise.passos(no.fen, l.pv, 6);
      if (!ps.length) return '';
      const pq = (no.pq[l.pv[0]] ??= (minha ? x => x : doOutro)(Analise.motivos(no.fen, l.pv[0], ult)[0] || '')), foi = jogo?.u === l.pv[0];
      return `<li class="${foi ? 'feito' : ''}"><button type="button" class="cand" data-c="${i}" data-k="0"><b>${Analise.pt(ps[0].san)}</b>${chip(l)}<span>${foi ? '<b>Jogado na partida</b>' : ''}${foi && pq ? ', ' : ''}${pq}</span></button>
        ${ps.length > 1 ? `<div class="cont">depois ${ps.slice(1).map((p, k) => `<button type="button" data-c="${i}" data-k="${k + 1}">${Analise.pt(p.san)}</button>`).join('')}</div>` : ''}</li>`;
    });
    if (linhas.length && jogo && !linhas.some(l => l.pv[0] === jogo.u)) {
      const a = this.avalDe(jogo);
      itens.push(`<li class="feito"><button type="button" class="cand" data-c="jogo"><b>${Analise.pt(jogo.m.san)}</b>${a ? chip(this.paraMim(a, cor)) : '<em></em>'}<span><b>Jogado na partida</b></span></button></li>`);
    }
    el.innerHTML = `<p class="cand-cab"><b>${minha ? 'Seus melhores lances' : 'Melhores respostas dele'}</b><small>${linhas.length ? `${v?.pronto ? '' : '<i class="pulsa"></i>'}profundidade ${linhas[0].d}` : 'pensando…'}</small></p>
      <p class="cand-sub">Peões de vantagem para você. Escolha um e siga por ele.</p><ol class="cands">${itens.join('')}</ol>`;
    if (foco) $(`[data-c="${foco.c}"]${foco.k ? `[data-k="${foco.k}"]` : ''}`, el)?.focus({ preventScroll: true });
  },
  // Passar o mouse numa linha mostra no tabuleiro o lance e a resposta.
  espiar(b) {
    const no = this.no;
    if (!b) { this.setasBase(); return; }
    const l = b.dataset.c === 'jogo' ? [this.doJogo(no).u] : this.mostradas.linhas[+b.dataset.c]?.pv;
    if (!l) return;
    const k = +(b.dataset.k || 0);
    App.tab.setas(l.slice(0, Math.max(1, k + 1)).slice(-2).map((u, i, a) => ({ de: u.slice(0, 2), para: u.slice(2, 4), cor: i === a.length - 1 ? MARCA.dica : MARCA.dele, fina: i < a.length - 1 })));
  },
  setasBase() { const d = this.no.d; App.tab.setas(d?.b && RUINS.concat('bom').includes(d.c) ? [{ de: d.b.slice(0, 2), para: d.b.slice(2, 4), cor: MARCA.melhor }] : []); },

  // ---------- os lances, com as variantes no meio ----------
  notas() {
    const botao = (no, num) => { const c = no.d?.c || no.v?.classe, k = c && Analise.CLASSES[c], p = no.pai.fen.split(' '), ruim = RUINS.includes(c);
      return `<span class="lan">${p[1] === 'w' ? `<span class="num">${p[5]}.</span>` : num ? `<span class="num">${p[5]}...</span>` : ''}<button type="button" data-i="${no.i}"${no === this.no ? ' aria-current="true"' : ''}${k ? ` style="--c:${ruim || c === 'melhor' ? k.cor : 'inherit'}" title="${k.nome}"` : ''}>${Analise.pt(no.m.san)}${ruim ? `<i>${k.sinal}</i>` : ''}</button></span>`; };
    const linha = no => {
      let h = '', num = !no.pai;
      for (;;) {
        const p = no.principal ? this.doJogo(no) : no.filhos[0], outros = no.filhos.filter(x => x !== p);
        if (p) h += botao(p, num);
        num = outros.length > 0;
        h += outros.map(x => `<div class="var">${botao(x, true)}${linha(x)}</div>`).join('');
        if (!p) return h;
        no = p;
      }
    };
    const el = $('#notas');
    el.innerHTML = linha(this.nos[0]);
    const a = $('[aria-current]', el), cx = $('#corpo');
    if (a && !$('#p-explorar').hidden && cx.scrollHeight > cx.clientHeight && getComputedStyle(cx).overflowY !== 'visible') { const x = a.getBoundingClientRect(), y = cx.getBoundingClientRect(); if (this.rolou && (x.bottom > y.bottom || x.top < y.top)) cx.scrollTop += x.top - y.top - y.height / 2; }
  },

  // ---------- botões ----------
  pes(fim) {
    const no = this.no, prox = this.erroDepois(this.tronco(no)), fora = !no.principal;
    App.acoes([{ t: '◀', rotulo: 'Lance anterior', id: 'ant', off: !no.pai, f: () => this.anterior() }, { t: '▶', rotulo: fora ? 'Seguir a linha' : 'Próximo lance', id: 'prox', off: fim, f: () => this.proximo() },
      fora ? { t: 'Voltar à partida', id: 'volta-jogo', principal: true, f: () => { this.guia = null; const b = this.tronco(no); this.vai(this.doJogo(b) || b); } } : { t: 'Próximo erro', id: 'prox-erro', principal: true, off: !prox, f: () => this.vai(prox) },
      { t: 'Jogar daqui', id: 'daqui', off: fim, f: () => this.daqui() }]);
  },
  tecla(e) {
    const f = { ArrowLeft: () => this.anterior(), ArrowRight: () => this.proximo(), Home: () => this.vai(this.nos[0]), End: () => this.vai(this.fim) }[e.key];
    if (f) { e.preventDefault(); this.rolou = true; f(); }
  },
  clique(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const { i, c, k, momento } = b.dataset;
    if (b.getAttribute('role') === 'tab') return this.trocaAba(b.id.slice(3));
    if (momento != null) { this.trocaAba('explorar'); $('#corpo').scrollTop = 0; return this.vai(this.nos[+momento + 1]); }
    if (i != null) { this.guia = null; return this.vai(this.nos[+i]); }
    if (c === 'jogo') { Som.lance(this.doJogo(this.no).m); return this.vai(this.doJogo(this.no)); }
    if (c != null && this.mostradas.linhas[+c]) { const l = this.mostradas.linhas[+c]; this.segura = false; this.mexeu = 0; this.escolhe(this.no, l.pv, +k); }
  },
  trocaAba(a) { for (const x of ['explorar', 'resumo']) { $('#p-' + x).hidden = x !== a; $('#ab-' + x).setAttribute('aria-selected', x === a); } },
  daqui() {
    const f = this.no.fen;
    Jogar.propor({ fen: f, fenIni: f, cor: this.r.cor, texto: 'Mesma posição, segunda chance. Escolha o adversário e mostre como faria agora.' });
  },

  // Uma linha só: a chance de quem está revendo. Clicar leva ao lance.
  grafico() {
    const r = this.r, el = $('#graf'), pts = r.det.map((l, i) => ({ i, y: l.w == null ? null : r.cor === 'w' ? l.w : 100 - l.w })).filter(p => p.y != null), W = 440, H = 104, n = Math.max(1, r.det.length - 1), x = i => 38 + (i / n) * (W - 48), y = v => 6 + (1 - v / 100) * (H - 12);
    if (pts.length < 2) { el.innerHTML = '<p class="vazio">Partida curta demais para um gráfico.</p>'; return; }
    this.gx = x;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Chance de vitória ao longo da partida">
      ${[0, 50, 100].map(v => `<line x1="38" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" class="grade${v === 50 ? ' meio' : ''}"/><text x="33" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('')}
      <path class="area" d="M${x(pts[0].i)} ${y(0)}${pts.map(p => `L${x(p.i)} ${y(p.y)}`).join('')}L${x(pts.at(-1).i)} ${y(0)}Z"/><path class="linha" d="${pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i)} ${y(p.y)}`).join('')}"/>
      ${pts.filter(p => this.meu(this.nos[p.i + 1]) && ['erro', 'grave'].includes(r.det[p.i].c)).map(p => `<circle cx="${x(p.i)}" cy="${y(p.y)}" r="5" fill="${Analise.CLASSES[r.det[p.i].c].cor}" class="bola"/>`).join('')}
      <line id="cursor" y1="6" y2="${H - 6}" class="cursor"/><rect x="32" y="0" width="${W - 32}" height="${H}" fill="transparent" id="pega"/></svg>`;
    const pega = $('#pega'), dica = $('#dica-graf'), acha = e => { const b = pega.ownerSVGElement.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W; return pts.reduce((a, p) => (Math.abs(x(p.i) - px) < Math.abs(x(a.i) - px) ? p : a)); };
    pega.onpointermove = e => { const p = acha(e), l = r.det[p.i]; dica.hidden = false; dica.innerHTML = `<b>${p.y}%</b> depois de ${this.rotulo(this.nos[p.i + 1])}<br>${l.c ? Analise.CLASSES[l.c].nome : ''}`; dica.style.left = Math.min(innerWidth - dica.offsetWidth - 8, Math.max(8, e.clientX - dica.offsetWidth / 2)) + 'px'; dica.style.top = e.clientY - dica.offsetHeight - 14 + 'px'; };
    pega.onpointerleave = () => (dica.hidden = true);
    pega.onclick = e => { dica.hidden = true; this.guia = null; this.vai(this.nos[acha(e).i + 1]); };
  },
  cursor() { const c = $('#cursor'); if (c && this.gx) { const x = this.gx(Math.max(0, this.tronco(this.no).i - 1)); c.setAttribute('x1', x); c.setAttribute('x2', x); } },
};
