// O tabuleiro: desenha a posição, aceita arrastar ou clicar, move as peças, mostra setas e destaques.
const CALMO = matchMedia('(prefers-reduced-motion: reduce)');
const peca = p => `<i class="pc pc-${p}" aria-hidden="true"></i>`;

class Tabuleiro {
  constructor(raiz, aoJogar) {
    this.aoJogar = aoJogar;
    this.cor = 'w'; this.quem = null; this.fen = ''; this.sel = null; this.pecas = new Map();
    raiz.classList.add('tabuleiro');
    raiz.innerHTML = `<div class="tb-casas" role="group" aria-label="Tabuleiro"></div><div class="tb-pecas" aria-hidden="true"></div>
      <svg class="tb-setas" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="tb-promo" hidden></div><div class="tb-capa" hidden></div>`;
    [this.elCasas, this.elPecas, this.elSetas, this.elPromo, this.elCapa] = raiz.children;
    this.raiz = raiz; this.casas = {};
    for (let i = 0; i < 64; i++) { const b = document.createElement('button'); b.type = 'button'; b.className = 'casa'; b.tabIndex = -1; this.elCasas.append(b); }
    this.arrumaCasas();
    this.ouvintes = [];
    const ouve = (alvo, ev, f) => { alvo.addEventListener(ev, f); this.ouvintes.push([alvo, ev, f]); };
    ouve(raiz, 'pointerdown', e => this.pega(e));
    ouve(raiz, 'contextmenu', e => e.preventDefault());
    ouve(raiz, 'mousedown', e => e.preventDefault()); // clicar não rouba o foco do teclado
    ouve(window, 'pointermove', e => this.move(e));
    ouve(window, 'pointerup', e => this.solta(e));
    ouve(window, 'pointercancel', () => this.largaArraste());
    this.elCasas.addEventListener('keydown', e => this.tecla(e));
    // Imagem do tamanho certo para esta tela: encolher demais deixa as bordas serrilhadas.
    const mede = () => { const px = ((raiz.clientWidth * devicePixelRatio) / 1.11 / 8) * 1.08; if (!px) return; raiz.dataset.nitidez = px <= 66 ? 'p' : px <= 132 ? 'm' : 'g'; raiz.dataset.fundo = px <= 82 ? 'p' : 'g'; };
    this.ro = new ResizeObserver(mede); this.ro.observe(raiz); mede();
  }
  // ---------- troca entre o plano e o 3D ----------
  estado() { return { cor: this.cor, fen: this.fen, quem: this.quem, ultimo: this.ultimo, marcas: this.marcas, setas: this.setasV }; }
  restaura(s) { this.girar(s.cor); this.mostrar(s.fen, { quem: s.quem, ultimo: s.ultimo, anima: false }); this.marcar(s.marcas); this.setas(s.setas); }
  destruir() {
    this.largaArraste(); this.fechaPromo(); this.ro.disconnect();
    for (const [a, ev, f] of this.ouvintes) a.removeEventListener(ev, f);
    this.raiz.classList.remove('tabuleiro'); delete this.raiz.dataset.nitidez; delete this.raiz.dataset.fundo; this.raiz.replaceChildren();
  }
  // coluna e linha na tela (0 a 7, de cima para baixo) e a volta
  xy(casa) { const c = casa.charCodeAt(0) - 97, l = 8 - casa[1]; return this.cor === 'w' ? [c, l] : [7 - c, 7 - l]; }
  nome(x, y) { return this.cor === 'w' ? String.fromCharCode(97 + x) + (8 - y) : String.fromCharCode(104 - x) + (y + 1); }
  arrumaCasas() {
    [...this.elCasas.children].forEach((b, i) => {
      const x = i % 8, y = i >> 3, n = this.nome(x, y);
      b.dataset.casa = n; b.className = 'casa ' + ((x + y) % 2 ? 'escura' : 'clara');
      b.dataset.col = y === 7 ? n[0] : ''; b.dataset.lin = x === 0 ? n[1] : '';
      this.casas[n] = b;
    });
    this.foco ||= 'e2'; this.casas[this.foco].tabIndex = 0;
  }
  girar(cor = this.cor === 'w' ? 'b' : 'w') {
    if (cor === this.cor) return;
    Object.values(this.casas).forEach(b => (b.tabIndex = -1));
    this.largaArraste(); this.cor = cor; this.arrumaCasas(); this.sel = null;
    const { marcas, setasV } = this;
    for (const [c, el] of this.pecas) this.poe(el, ...this.xy(c), { dur: 360 });
    if (!this.jogo) return;
    this.setas(setasV); this.marcar(marcas); this.rotula();
  }
  // quem: 'w' ou 'b' (pode mexer essa cor), null (parado)
  mostrar(fen, { ultimo = null, quem = this.quem, anima = true } = {}) {
    this.largaArraste(); this.fechaPromo(); this.levanta();
    this.quem = quem; this.ultimo = ultimo; this.marcas = {}; this.sel = null;
    this.jogo = new Chess(fen);
    const novas = new Map(this.jogo.board().flat().filter(Boolean).map(p => [p.square, p.color + p.type]));
    let chega = 0;
    if (fen !== this.fen) chega = this.arruma(novas, ultimo, anima);
    this.fen = fen; this.solto = null;
    this.setas([]); this.pinta();
    this.legais = this.quem === this.jogo.turn() ? this.jogo.moves({ verbose: true }) : [];
    this.rotula();
    if (this.jogo.isCheckmate()) this.derruba(chega);
  }
  rotula() {
    for (const [c, b] of Object.entries(this.casas)) {
      const p = this.jogo.get(c);
      const rot = c + (p ? `, ${Analise.NOME[p.type]} ${p.color === 'w' ? 'claro' : 'escuro'}` : ', vazia');
      if (b.getAttribute('aria-label') !== rot) b.setAttribute('aria-label', rot);
      b.classList.toggle('pegavel', !!this.legais?.some(m => m.from === c));
    }
  }

  // ---------- movimento ----------
  // Leva as peças da posição anterior para a nova. Devolve quando a principal chega (ms).
  arruma(novas, ultimo, anima) {
    const sobra = [], falta = [], [de, para] = ultimo || [];
    for (const [c, el] of this.pecas) if (novas.get(c) !== el.dataset.p) { sobra.push({ c, el, p: el.dataset.p }); this.pecas.delete(c); }
    for (const [c, p] of novas) if (!this.pecas.has(c)) falta.push({ c, p });
    const pulo = falta.length > 2 || sobra.length > 3, tira = i => sobra.splice(i, 1)[0];
    let chega = 0;
    // Quem fez o último lance vai primeiro, para o resto se acertar com a chegada dela.
    falta.sort((a, b) => (b.c === para) - (a.c === para));
    for (const { c, p } of falta) {
      const fim = this.xy(c);
      let i = c === para ? sobra.findIndex(x => x.c === de && x.p === p) : -1, promove = false;
      if (i < 0) { let menor = 99; sobra.forEach((x, k) => { if (x.p !== p) return; const [a, b] = this.xy(x.c), d = Math.hypot(a - fim[0], b - fim[1]); if (d < menor) { menor = d; i = k; } }); }
      if (i < 0 && c === para) { i = sobra.findIndex(x => x.c === de && x.p[0] === p[0] && x.p[1] === 'p'); promove = i >= 0; }
      if (i < 0) { const el = this.criaPeca(p); this.pecas.set(c, el); this.poe(el, ...fim); if (anima && this.fen) this.surge(el); continue; }
      const { el, c: era } = tira(i), roque = p[1] === 'r' && c !== para && de && novas.get(para)?.[1] === 'k';
      this.pecas.set(c, el);
      const dur = !anima ? 0 : pulo ? 230 : this.duracao(era, c, p), salto = pulo ? 0 : p[1] === 'n' ? 0.42 : roque ? 0.5 : 0.07;
      const t = this.poe(el, ...fim, { dur, salto, atraso: roque ? 70 : 0 });
      if (c === para || !chega) chega = Math.max(chega, t);
      if (promove && t) { el.dataset.p = p; setTimeout(() => { if (el.dataset.p === p) { this.veste(el, p); this.surge(el); } }, t * 0.9); } else if (el.dataset.p !== p) this.veste(el, p);
    }
    sobra.forEach(x => this.some(x.el, anima && this.fen ? (x.c === para || !pulo ? chega * 0.62 : 0) : -1));
    return chega;
  }
  // Resolve quando nenhuma peça está andando nem na mão (no máximo 1,5 s): contas pesadas esperam por isso.
  ocioso() {
    return new Promise(ok => {
      const t0 = performance.now(), ve = () => (!this.arr && ![...this.pecas.values()].some(el => el.vai)) || performance.now() - t0 > 1500 ? ok() : requestAnimationFrame(ve);
      ve();
    });
  }
  duracao(a, b, p) { const [x, y] = this.xy(a), [u, v] = this.xy(b); return Math.min(430, 165 + 52 * Math.hypot(x - u, y - v) + (p[1] === 'n' ? 50 : 0)); }
  // Em quantos segundos o lance toca a casa: o som espera por isso.
  chegada(de, para) { const el = this.pecas.get(de); return CALMO.matches || this.solto === para || !el ? 0 : (this.duracao(de, para, el.dataset.p) * 0.8) / 1000; }
  criaPeca(p) {
    const s = document.createElement('div');
    s.className = 'peca'; s.innerHTML = '<i class="sb"></i><i class="pc"></i>'; this.veste(s, p); this.elPecas.append(s);
    return s;
  }
  veste(el, p) { el.dataset.p = p; el.lastChild.className = 'pc pc-' + p; }
  // Onde a peça aparece agora, em casas, mesmo no meio de um movimento.
  onde(el) {
    if (!el.vai) return el.xy;
    const m = new DOMMatrix(getComputedStyle(el).transform), t = el.offsetWidth || 1;
    return [m.m41 / t, m.m42 / t];
  }
  poe(el, x, y, { dur = 0, atraso = 0, salto = 0 } = {}) {
    if (el.xy && el.xy[0] === x && el.xy[1] === y) return 0;
    const de = el.xy && this.onde(el), em = v => `translate(${v[0] * 100}%, ${v[1] * 100}%)`;
    // Cancela as animações desta peça (guardadas nela: perguntar ao navegador por elas forçava recalcular a página toda).
    el.vai?.cancel(); el.vai = null; el.saltos?.forEach(a => a.cancel()); el.saltos = null;
    el.xy = [x, y]; el.style.transform = em(el.xy); el.style.zIndex = Math.round(y) + 1;
    if (!de || !dur || CALMO.matches) return 0;
    el.style.zIndex = 20;
    const tempo = { duration: dur, delay: atraso, fill: 'backwards' };
    const a = (el.vai = el.animate([{ transform: em(de) }, { transform: em(el.xy) }], { ...tempo, easing: 'cubic-bezier(.32,.06,.18,1)' }));
    a.onfinish = () => { if (el.vai === a) { el.vai = null; el.style.zIndex = Math.round(el.xy[1]) + 1; } };
    if (salto) {
      el.saltos = [el.lastChild.animate([{ transform: 'none', easing: 'cubic-bezier(.3,.6,.5,1)' }, { transform: `translateY(${-salto * 100}%) scale(${1 + salto * 0.2})`, offset: 0.42, easing: 'cubic-bezier(.5,0,.6,.7)' }, { transform: 'none' }], tempo),
      el.firstChild.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${salto * 34}%, ${salto * 16}%) scale(${1 + salto * 0.5})`, opacity: 1 - salto, offset: 0.42 }, { transform: 'none', opacity: 1 }], tempo)];
    }
    return dur + atraso;
  }
  surge(el) { if (!CALMO.matches) (el.saltos ||= []).push(el.lastChild.animate([{ opacity: 0, transform: 'scale(.82)' }, { opacity: 1, transform: 'none' }], { duration: 190, easing: 'ease-out' })); }
  // A capturada espera a outra encostar e só então sai.
  some(el, atraso) {
    delete el.dataset.p; el.style.zIndex = 0;
    if (atraso < 0 || CALMO.matches) return el.remove();
    el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, delay: atraso, fill: 'both', easing: 'ease-in' }).onfinish = () => el.remove();
  }
  // Mate: o rei tomba. Qualquer outra posição põe ele de pé.
  derruba(espera) {
    const p = this.jogo.board().flat().find(x => x && x.type === 'k' && x.color === this.jogo.turn()), el = p && this.pecas.get(p.square);
    if (!el) return;
    const lado = el.xy[0] > 3 ? -1 : 1, t = g => ({ transform: `translate(${lado * g * 0.16}%, ${g * 0.05}%) rotate(${lado * g}deg)` });
    this.tombo = el.lastChild.animate([t(0), { ...t(84), offset: 0.55, easing: 'ease-out' }, { ...t(74), offset: 0.75, easing: 'ease-in' }, t(82)], { duration: CALMO.matches ? 1 : 720, delay: CALMO.matches ? 0 : espera + 180, fill: 'forwards', easing: 'ease-in' });
    this.tombado = el; el.classList.add('caido');
  }
  levanta() { this.tombo?.cancel(); this.tombado?.classList.remove('caido'); this.tombo = this.tombado = null; }

  // ---------- destaques ----------
  pinta() {
    const reiEmXeque = this.jogo.inCheck() ? this.jogo.board().flat().find(p => p && p.type === 'k' && p.color === this.jogo.turn()).square : null;
    for (const [c, b] of Object.entries(this.casas)) {
      b.classList.toggle('ultimo', !!this.ultimo?.includes(c));
      b.classList.toggle('xeque', c === reiEmXeque);
      b.classList.toggle('sel', c === this.sel);
      const alvo = this.mostraDicas !== false && this.sel && this.legais.some(m => m.from === this.sel && m.to === c);
      b.classList.toggle('alvo', !!alvo && !this.jogo.get(c)); b.classList.toggle('alvo-cheio', !!alvo && !!this.jogo.get(c));
      const m = this.marcas[c] || '';
      if (b.dataset.marca !== m) b.dataset.marca = m;
    }
  }
  marcar(m) { this.marcas = m || {}; this.pinta(); }
  // setas: [{ de, para, cor, fina }]
  setas(v) {
    this.setasV = v || [];
    this.elSetas.innerHTML = this.setasV.map(({ de, para, cor, fina }) => {
      const [a, b] = this.xy(de), [c, d] = this.xy(para), dx = c - a, dy = d - b, t = Math.hypot(dx, dy), ux = dx / t, uy = dy / t, g = fina ? 0.62 : 1;
      const x1 = a + 0.5 + ux * 0.32, y1 = b + 0.5 + uy * 0.32, px = c + 0.5 - ux * 0.1, py = d + 0.5 - uy * 0.1, L = 0.36 * g, l = 0.22 * g, w = 0.075 * g;
      const bx = px - ux * L, by = py - uy * L, P = (x, y, k) => `${(x - uy * k).toFixed(3)} ${(y + ux * k).toFixed(3)}`;
      return `<g fill="${cor}"${fina ? ' opacity=".7"' : ''}><path stroke="#fff" stroke-opacity=".75" stroke-width=".035" stroke-linejoin="round" d="M${P(x1, y1, w)}L${P(bx, by, w)}L${P(bx, by, l)}L${px.toFixed(3)} ${py.toFixed(3)}L${P(bx, by, -l)}L${P(bx, by, -w)}L${P(x1, y1, -w)}Z"/></g>`;
    }).join('');
  }

  // ---------- mouse e toque ----------
  casaEm(e, r = this.elCasas.getBoundingClientRect()) {
    const x = Math.floor(((e.clientX - r.left) / r.width) * 8), y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    return x >= 0 && x < 8 && y >= 0 && y < 8 ? this.nome(x, y) : null;
  }
  pega(e) {
    if (e.button || !this.elPromo.hidden || !this.legais?.length || this.arr) return;
    const c = this.casaEm(e);
    if (!c) return;
    if (this.sel && this.legais.some(m => m.from === this.sel && m.to === c)) return this.joga(this.sel, c);
    if (this.legais.some(m => m.from === c)) {
      e.preventDefault();
      const ja = this.sel === c, el = this.pecas.get(c);
      this.sel = c; this.pinta();
      this.arr = { de: c, el, x: e.clientX, y: e.clientY, id: e.pointerId, ja, caixa: this.elCasas.getBoundingClientRect() };
      el.classList.add('naMao'); el.classList.toggle('dedo', e.pointerType === 'touch'); this.elCapa.hidden = false;
    } else if (this.sel) { this.sel = null; this.pinta(); }
  }
  move(e) {
    const a = this.arr;
    if (!a || e.pointerId !== a.id) return;
    if (!a.andou && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 5) return;
    if (!a.andou) { a.andou = true; a.el.vai?.cancel(); a.el.vai = null; a.el.classList.add('voando'); a.el.style.zIndex = 30; }
    a.ex = e.clientX; a.ey = e.clientY;
    // Uma atualização por quadro da tela: a peça anda colada no ponteiro, sem engasgar.
    a.quadro ||= requestAnimationFrame(() => {
      a.quadro = 0;
      if (this.arr !== a) return;
      const t = a.caixa.width / 8;
      a.el.xy = [(a.ex - a.caixa.left) / t - 0.5, (a.ey - a.caixa.top) / t - 0.5];
      a.el.style.transform = `translate(${a.el.xy[0] * 100}%, ${a.el.xy[1] * 100}%)`;
    });
    const c = this.casaEm(e, a.caixa);
    if (c !== a.sobre) { this.casas[a.sobre]?.classList.remove('sobre'); a.sobre = c; if (this.legais.some(m => m.from === a.de && m.to === c)) this.casas[c].classList.add('sobre'); }
  }
  solta(e) {
    const a = this.arr;
    if (!a || e.pointerId !== a.id) return;
    const c = this.casaEm(e);
    if (a.andou && c && this.legais.some(m => m.from === a.de && m.to === c)) {
      this.largaArraste(true); this.solto = c;
      this.poe(a.el, ...this.xy(c), { dur: 95 });
      return this.joga(a.de, c);
    }
    this.largaArraste();
    if (!a.andou && a.ja) { this.sel = null; this.pinta(); }
  }
  largaArraste(fica) {
    const a = this.arr;
    if (!a) return;
    this.arr = null; cancelAnimationFrame(a.quadro); a.el.classList.remove('voando', 'naMao', 'dedo'); this.casas[a.sobre]?.classList.remove('sobre'); this.elCapa.hidden = true;
    if (!fica) this.poe(a.el, ...this.xy(a.de), { dur: 210, salto: 0.05 });
  }
  async joga(de, para) {
    const ops = this.legais.filter(m => m.from === de && m.to === para);
    let promo = '';
    if (ops[0].promotion) { promo = await this.pedePromo(para, ops[0].color); if (!promo) { this.solto = null; this.poe(this.pecas.get(de), ...this.xy(de), { dur: 210 }); this.sel = null; return this.pinta(); } }
    this.sel = null;
    this.aoJogar(de + para + promo);
  }
  pedePromo(casa, cor) {
    const [x, y] = this.xy(casa), p = this.elPromo;
    p.innerHTML = ['q', 'n', 'r', 'b'].map(t => `<button type="button" data-t="${t}" aria-label="Promover a ${Analise.NOME[t]}">${peca(cor + t)}</button>`).join('');
    p.style.left = x * 12.5 + '%'; p.style.top = y ? 'auto' : '0'; p.style.bottom = y ? '0' : 'auto'; p.hidden = false; p.firstChild.focus();
    return new Promise(ok => {
      this.okPromo = ok;
      p.onclick = e => { const b = e.target.closest('button'); if (b) { p.hidden = true; ok(b.dataset.t); } };
      setTimeout(() => { this.foraPromo = e => { if (!p.contains(e.target)) this.fechaPromo(); }; addEventListener('pointerdown', this.foraPromo); });
    });
  }
  fechaPromo() { removeEventListener('pointerdown', this.foraPromo); this.elPromo.hidden = true; const ok = this.okPromo; this.okPromo = null; ok?.(''); }

  // ---------- teclado: setas andam pelas casas, Enter escolhe ----------
  tecla(e) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], c = e.target.dataset.casa;
    if (!c) return;
    if (d) {
      e.preventDefault(); e.stopPropagation();
      const [x, y] = this.xy(c), n = this.nome(Math.min(7, Math.max(0, x + d[0])), Math.min(7, Math.max(0, y + d[1])));
      e.target.tabIndex = -1; this.foco = n; this.casas[n].tabIndex = 0; this.casas[n].focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (this.sel && this.legais.some(m => m.from === this.sel && m.to === c)) return this.joga(this.sel, c);
      this.sel = this.sel !== c && this.legais?.some(m => m.from === c) ? c : null; this.pinta();
    } else if (e.key === 'Escape') { this.sel = null; this.pinta(); }
  }
}
