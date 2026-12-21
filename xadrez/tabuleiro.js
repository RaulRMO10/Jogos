// O tabuleiro: desenha a posição, aceita arrastar ou clicar, mostra setas e destaques.
class Tabuleiro {
  constructor(raiz, aoJogar) {
    this.aoJogar = aoJogar;
    this.cor = 'w'; this.quem = null; this.fen = ''; this.sel = null; this.pecas = new Map();
    raiz.classList.add('tabuleiro');
    raiz.innerHTML = `<div class="tb-casas" role="group" aria-label="Tabuleiro"></div><div class="tb-pecas" aria-hidden="true"></div>
      <svg class="tb-setas" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="tb-promo" hidden></div>`;
    [this.elCasas, this.elPecas, this.elSetas, this.elPromo] = raiz.children;
    this.raiz = raiz; this.casas = {};
    for (let i = 0; i < 64; i++) { const b = document.createElement('button'); b.type = 'button'; b.className = 'casa'; b.tabIndex = -1; this.elCasas.append(b); }
    this.arrumaCasas();
    raiz.addEventListener('pointerdown', e => this.pega(e));
    raiz.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('pointermove', e => this.move(e));
    addEventListener('pointerup', e => this.solta(e));
    addEventListener('pointercancel', () => this.largaArraste());
    this.elCasas.addEventListener('keydown', e => this.tecla(e));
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
    this.cor = cor; this.arrumaCasas(); this.sel = null;
    const { fen, ultimo, marcas, setasV } = this; this.fen = '';
    this.mostrar(fen, { ultimo, anima: false }); this.marcar(marcas); this.setas(setasV);
  }
  // quem: 'w' ou 'b' (pode mexer essa cor), null (parado)
  mostrar(fen, { ultimo = null, quem = this.quem, anima = true } = {}) {
    this.largaArraste(); this.fechaPromo();
    this.quem = quem; this.ultimo = ultimo; this.marcas = {}; this.sel = null;
    this.jogo = new Chess(fen);
    const novas = new Map(this.jogo.board().flat().filter(Boolean).map(p => [p.square, p.color + p.type]));
    if (fen !== this.fen) {
      const sobra = [], falta = [];
      for (const [c, el] of this.pecas) if (novas.get(c) !== el.dataset.p) { sobra.push([c, el]); this.pecas.delete(c); }
      for (const [c, p] of novas) if (!this.pecas.has(c)) falta.push([c, p]);
      for (const [c, p] of falta) {
        // Reaproveita a peça que saiu de outra casa, para ela deslizar até aqui.
        let i = sobra.findIndex(([de, el]) => el.dataset.p === p && ultimo && de === ultimo[0]);
        if (i < 0) i = sobra.findIndex(([, el]) => el.dataset.p === p);
        if (i < 0 && ultimo && c === ultimo[1]) i = sobra.findIndex(([de, el]) => de === ultimo[0] && el.dataset.p[0] === p[0]);
        const el = i >= 0 ? sobra.splice(i, 1)[0][1] : this.criaPeca();
        if (el.dataset.p !== p) { el.dataset.p = p; el.querySelector('use').setAttribute('href', '#p-' + p); }
        this.pecas.set(c, el);
      }
      sobra.forEach(([, el]) => el.remove());
      this.elPecas.classList.toggle('parado', !anima);
      for (const [c, el] of this.pecas) this.poe(el, ...this.xy(c));
      this.fen = fen;
    }
    this.setas([]); this.pinta();
    this.legais = this.quem === this.jogo.turn() ? this.jogo.moves({ verbose: true }) : [];
    for (const [c, b] of Object.entries(this.casas)) {
      const p = novas.get(c);
      b.setAttribute('aria-label', c + (p ? `, ${Analise.NOME[p[1]]} ${p[0] === 'w' ? 'claro' : 'escuro'}` : ', vazia'));
      b.classList.toggle('pegavel', this.legais.some(m => m.from === c));
    }
  }
  criaPeca() {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 40 40'); s.setAttribute('class', 'peca'); s.innerHTML = '<use></use>'; this.elPecas.append(s);
    return s;
  }
  poe(el, x, y) { el.style.transform = `translate(${x * 100}%, ${y * 100}%)`; }
  pinta() {
    const reiEmXeque = this.jogo.inCheck() ? this.jogo.board().flat().find(p => p && p.type === 'k' && p.color === this.jogo.turn()).square : null;
    for (const [c, b] of Object.entries(this.casas)) {
      b.classList.toggle('ultimo', !!this.ultimo?.includes(c));
      b.classList.toggle('xeque', c === reiEmXeque);
      b.classList.toggle('sel', c === this.sel);
      const alvo = this.sel && this.legais.some(m => m.from === this.sel && m.to === c);
      b.classList.toggle('alvo', !!alvo && !this.jogo.get(c)); b.classList.toggle('alvo-cheio', !!alvo && !!this.jogo.get(c));
      b.dataset.marca = this.marcas[c] || '';
    }
  }
  marcar(m) { this.marcas = m || {}; this.pinta(); }
  // setas: [{ de, para, cor }]
  setas(v) {
    this.setasV = v || [];
    this.elSetas.innerHTML = this.setasV.map(({ de, para, cor }) => {
      const [a, b] = this.xy(de), [c, d] = this.xy(para), dx = c - a, dy = d - b, t = Math.hypot(dx, dy), ux = dx / t, uy = dy / t;
      const x1 = a + 0.5 + ux * 0.3, y1 = b + 0.5 + uy * 0.3, px = c + 0.5 - ux * 0.12, py = d + 0.5 - uy * 0.12, bx = px - ux * 0.36, by = py - uy * 0.36;
      return `<g fill="${cor}" stroke="${cor}"><line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke-width=".15" stroke-linecap="round"/><path stroke="none" d="M${px} ${py}L${bx - uy * 0.24} ${by + ux * 0.24}L${bx + uy * 0.24} ${by - ux * 0.24}Z"/></g>`;
    }).join('');
  }

  // ---------- mouse e toque ----------
  casaEm(e) {
    const r = this.elCasas.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * 8), y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    return x >= 0 && x < 8 && y >= 0 && y < 8 ? this.nome(x, y) : null;
  }
  pega(e) {
    if (e.button || !this.elPromo.hidden || !this.legais?.length) return;
    const c = this.casaEm(e);
    if (!c) return;
    if (this.sel && this.legais.some(m => m.from === this.sel && m.to === c)) return this.joga(this.sel, c);
    if (this.legais.some(m => m.from === c)) {
      e.preventDefault();
      const ja = this.sel === c;
      this.sel = c; this.pinta();
      this.arr = { de: c, el: this.pecas.get(c), x: e.clientX, y: e.clientY, id: e.pointerId, ja };
    } else if (this.sel) { this.sel = null; this.pinta(); }
  }
  move(e) {
    const a = this.arr;
    if (!a || e.pointerId !== a.id) return;
    if (!a.andou && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 5) return;
    if (!a.andou) { a.andou = true; a.el.classList.add('voando'); }
    const r = this.elCasas.getBoundingClientRect(), t = r.width / 8;
    this.poe(a.el, (e.clientX - r.left) / t - 0.5, (e.clientY - r.top) / t - 0.5);
    const c = this.casaEm(e);
    if (c !== a.sobre) { this.casas[a.sobre]?.classList.remove('sobre'); a.sobre = c; if (this.legais.some(m => m.from === a.de && m.to === c)) this.casas[c].classList.add('sobre'); }
  }
  solta(e) {
    const a = this.arr;
    if (!a || e.pointerId !== a.id) return;
    const c = this.casaEm(e);
    if (a.andou && c && this.legais.some(m => m.from === a.de && m.to === c)) { this.largaArraste(true); return this.joga(a.de, c, true); }
    this.largaArraste();
    if (!a.andou && a.ja) { this.sel = null; this.pinta(); }
  }
  largaArraste(fica) {
    const a = this.arr;
    if (!a) return;
    this.arr = null; a.el.classList.remove('voando'); this.casas[a.sobre]?.classList.remove('sobre');
    if (!fica) this.poe(a.el, ...this.xy(a.de));
  }
  async joga(de, para) {
    const ops = this.legais.filter(m => m.from === de && m.to === para);
    let promo = '';
    if (ops[0].promotion) { promo = await this.pedePromo(para, ops[0].color); if (!promo) { this.poe(this.pecas.get(de), ...this.xy(de)); this.sel = null; return this.pinta(); } }
    this.sel = null;
    this.aoJogar(de + para + promo);
  }
  pedePromo(casa, cor) {
    const [x, y] = this.xy(casa), p = this.elPromo;
    p.innerHTML = ['q', 'n', 'r', 'b'].map(t => `<button type="button" data-t="${t}" aria-label="Promover a ${Analise.NOME[t]}"><svg viewBox="0 0 40 40"><use href="#p-${cor}${t}"/></svg></button>`).join('');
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
