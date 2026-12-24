// A mesa das paciências (a Paciência e o FreeCell): as cartas na tela, o deslizar de uma pilha para
// outra, o arrastar e o toque, as janelas, os avisos, o relógio e a cascata de cartas da vitória.
// Cada jogo põe as regras (no motor.js dele) e diz onde fica cada carta; a mesa cuida do resto.
// O baralho desenhado (cartas.css, desenho.js e figuras.js) e os sons vêm da Caxeta.
'use strict';
const Mesa = (() => {
  const $ = s => document.querySelector(s);
  const criarEl = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const plural = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;
  const relogio = ms => { const s = Math.floor((ms || 0) / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`; };
  const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço: segue na memória */ } };
  const VALORES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const calmo = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- As cartas na mesa ----------
  // Cada carta é um elemento fixo que desliza (transform) de um lugar para outro e vira em 3D.
  // `cartaDe(id)` dá a carta (0 a 51) de cada id.
  function criarCartas(caixa, cartaDe) {
    const els = new Map(); // id → { el, giro, x, y, l, t }
    let pequena = null;

    function criar(id) {
      const c = cartaDe(id), v = (c >> 2) + 1, n = c & 3;
      const el = criarEl('div', 'pc');
      el.dataset.id = id;
      const giro = criarEl('div', 'giro');
      const frente = Desenho.carta(c, { pequena });
      frente.insertAdjacentHTML('beforeend', `<span class="tira" aria-hidden="true"><b${v === 10 ? ' class="dez"' : ''}>${VALORES[v - 1]}</b>${Desenho.naipe(n)}</span>`);
      giro.append(frente, Desenho.verso({ pequena }));
      el.append(giro);
      return { el, giro, x: null, y: null, l: null, t: 0 };
    }

    // P: Map id → { x, y, z, l (a pilha), aberta }. As cartas que mudam de pilha deslizam por cima
    // das outras; as que só se ajeitam na mesma pilha ficam na altura de sempre.
    // atraso(id): espera antes de sair; voar: ids que sobem mesmo sem mudar de pilha.
    function render(P, { sem = false, atraso = null, voar = null, dur = 300 } = {}) {
      const novas = [], vira = [];
      for (const [id, p] of P) {
        let e = els.get(id);
        if (!e) { e = criar(id); els.set(id, e); caixa.append(e.el); novas.push(e); }
        const el = e.el, d = atraso ? atraso(id) || 0 : 0;
        const instante = sem || e.x === null;
        const mudou = (e.l !== p.l && (e.x !== p.x || e.y !== p.y)) || (voar && voar.includes(id));
        if (instante) { el.style.transition = 'none'; e.giro.style.transition = 'none'; }
        else {
          el.style.transition = ''; e.giro.style.transition = '';
          el.style.transitionDelay = d ? d + 'ms' : ''; e.giro.style.transitionDelay = d ? d + 'ms' : '';
          el.style.transitionDuration = dur !== 300 ? dur + 'ms' : '';
        }
        el.style.transform = `translate(${p.x}px, ${p.y}px)`;
        if (el.classList.contains('fechada') === p.aberta) {
          if (instante || calmo()) { clearTimeout(e.vira); el.classList.remove('virando'); el.classList.toggle('fechada', !p.aberta); }
          else vira.push([e, !p.aberta, d]);
        }
        el.style.visibility = '';
        clearTimeout(e.t);
        if (mudou && !instante) {
          el.style.zIndex = 4000 + p.z; e.t = setTimeout(() => { el.style.zIndex = p.z; }, d + dur + 60);
          // No caminho a carta sobe um pouco da mesa (as que acabaram de ser soltas já vêm erguidas do arrasto).
          if (!el.style.transformOrigin && !calmo()) el.animate([{ scale: 1 }, { scale: 1.07, offset: 0.4 }, { scale: 1 }], { duration: dur, delay: d, easing: 'ease-out' });
        }
        else el.style.zIndex = p.z;
        e.x = p.x; e.y = p.y; e.l = p.l;
      }
      if (vira.length) virar(vira);
      if (sem || novas.length) {
        void caixa.offsetWidth;
        for (const e of (sem ? els.values() : novas)) { e.el.style.transition = ''; e.giro.style.transition = ''; }
      }
    }

    // Põe as cartas num lugar sem animar (para começar a distribuição de um ponto só).
    function colocar(ids, x, y, aberta, l) {
      ids.forEach((id, k) => {
        let e = els.get(id);
        if (!e) { e = criar(id); els.set(id, e); caixa.append(e.el); }
        e.el.style.transition = 'none';
        e.giro.style.transition = 'none';
        e.el.style.transform = `translate(${x}px, ${y}px)`;
        e.el.style.zIndex = 10 + k;
        clearTimeout(e.vira); e.el.classList.remove('virando');
        e.el.classList.toggle('fechada', !aberta);
        e.x = x; e.y = y; e.l = l;
      });
      void caixa.offsetWidth;
      ids.forEach(id => { const e = els.get(id); e.el.style.transition = ''; e.giro.style.transition = ''; });
    }

    // A virada: a carta entra no 3D já na posição em que está (sem animar essa troca), vira, e volta a ser plana no fim.
    function virar(lista) {
      for (const [e] of lista) { e.giro.style.transitionProperty = 'none'; e.el.classList.add('virando'); }
      void getComputedStyle(lista[0][0].giro).transform;
      for (const [e, fechar, d] of lista) {
        e.giro.style.transitionProperty = '';
        e.el.classList.toggle('fechada', fechar);
        clearTimeout(e.vira);
        e.vira = setTimeout(() => aplainar(e), d + 500);
      }
    }
    function aplainar(e) {
      e.giro.style.transitionProperty = 'none';
      e.el.classList.remove('virando');
      void getComputedStyle(e.giro).transform;
      e.giro.style.transitionProperty = '';
    }

    function limpar() { for (const e of els.values()) { clearTimeout(e.t); clearTimeout(e.vira); e.el.remove(); } els.clear(); }
    // Recomeça o tremor de todas as cartas com uma medição só (uma por carta fazia o navegador refazer a página várias vezes).
    function tremer(ids) {
      const es = ids.map(id => els.get(id)).filter(Boolean);
      es.forEach(e => e.el.classList.remove('treme'));
      if (es.length) void es[0].el.offsetWidth;
      es.forEach(e => e.el.classList.add('treme'));
    }
    function marcar(cls, ids) { for (const id of ids) { const e = els.get(id); if (e) e.el.classList.add(cls); } }
    function desmarcar(...cls) { for (const e of els.values()) e.el.classList.remove(...cls); }

    return {
      els, render, colocar, limpar, tremer, marcar, desmarcar,
      get: id => els.get(id),
      get pequena() { return pequena; },
      set pequena(v) { if (pequena !== v) { limpar(); pequena = v; } },
    };
  }

  // Onde fica cada carta de uma coluna em leque, apertando quando não cabe.
  // abertas: true/false de cada carta, de baixo para cima.
  function leque(abertas, { y0, disp, fd, fu, fdMin, fuMin }) {
    const n = abertas.length;
    if (!n) return [];
    let nf = 0, nu = 0;
    for (let i = 0; i < n - 1; i++) (abertas[i] ? nu++ : nf++);
    const altura = () => nf * fd + nu * fu;
    if (altura() > disp) {
      fu = Math.max(fuMin, (disp - nf * fd) / Math.max(1, nu));
      if (altura() > disp) fd = Math.max(fdMin, (disp - nu * fu) / Math.max(1, nf));
      if (altura() > disp) { const f = disp / altura(); fd *= f; fu *= f; }
    }
    const ys = [];
    let y = y0;
    for (let i = 0; i < n; i++) { ys.push(y); y += abertas[i] ? fu : fd; }
    return ys;
  }

  // ---------- Arrastar e tocar ----------
  // pegar(id, evento) → null (não dá para pegar), { ids, erro } (treme e avisa) ou { ids, ... } (o que o
  // jogo precisar). alvo(pego, dx, dy) → o destino debaixo das cartas, ou null. marcar(destino) acende
  // o destino. soltar(pego, destino) faz a jogada (destino null: as cartas voltam). tocar(id) é o clique.
  function arrastar(caixa, { pronto, pegar, alvo, marcar, soltar, tocar, recusar, els }) {
    let a = null;
    caixa.addEventListener('pointerdown', e => {
      if (!pronto() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const el = e.target.closest('.pc');
      if (!el) return;
      const id = +el.dataset.id;
      const pego = pegar(id, e);
      if (!pego) return;
      e.preventDefault();
      a = { id, pego, x0: e.clientX, y0: e.clientY, ativo: false, pid: e.pointerId, alvo: null, chave: '', lx: e.clientX, t: e.timeStamp, v: 0, vAlvo: 0, raf: 0 };
      try { el.setPointerCapture(e.pointerId); } catch { /* segue sem captura */ }
    });
    addEventListener('pointermove', e => {
      if (!a || e.pointerId !== a.pid) return;
      const dx = e.clientX - a.x0, dy = e.clientY - a.y0;
      if (!a.ativo) {
        if (Math.hypot(dx, dy) < 6) return;
        if (a.pego.erro) { recusar(a.pego); a = null; return; }
        a.ativo = true;
        a.pego.ids.forEach((id, k) => {
          const x = els.get(id), r = x.el.getBoundingClientRect();
          clearTimeout(x.t); clearTimeout(x.solta);
          x.el.style.transitionDelay = ''; x.el.style.transitionDuration = '';
          x.el.style.transformOrigin = `${(a.x0 - r.left).toFixed(1)}px ${(a.y0 - r.top).toFixed(1)}px`;
          x.el.classList.add('arrastando'); x.el.style.zIndex = 6000 + k;
        });
        if (!calmo()) a.raf = requestAnimationFrame(inclinar);
      }
      const dt = Math.max(8, e.timeStamp - a.t);
      a.vAlvo += ((e.clientX - a.lx) / dt - a.vAlvo) * 0.5; a.lx = e.clientX; a.t = e.timeStamp;
      for (const id of a.pego.ids) { const x = els.get(id); x.el.style.transform = `translate(${x.x + dx}px, ${x.y + dy}px)`; }
      const d = alvo(a.pego, dx, dy), k = JSON.stringify(d);
      if (k !== a.chave) { a.chave = k; a.alvo = d; marcar(d); }
    });
    // A inclinação segue a velocidade e volta sozinha quando o mouse para.
    function inclinar() {
      if (!a || !a.ativo) return;
      a.vAlvo *= 0.82;
      a.v += (a.vAlvo - a.v) * 0.25;
      const giro = Math.max(-10, Math.min(10, a.v * 9)).toFixed(2) + 'deg';
      for (const id of a.pego.ids) els.get(id).el.style.rotate = giro;
      a.raf = requestAnimationFrame(inclinar);
    }
    function fim(e, cancelou) {
      if (!a || e.pointerId !== a.pid) return;
      const x = a;
      a = null;
      if (!x.ativo) { if (!cancelou) tocar(x.id, x.pego); return; }
      cancelAnimationFrame(x.raf);
      marcar(null);
      x.pego.ids.forEach(id => {
        const c = els.get(id);
        c.el.classList.remove('arrastando'); c.el.style.rotate = '';
        c.solta = setTimeout(() => { c.el.style.transformOrigin = ''; }, 420);
      });
      soltar(x.pego, cancelou ? null : alvo(x.pego, e.clientX - x.x0, e.clientY - x.y0));
    }
    addEventListener('pointerup', e => fim(e, false));
    addEventListener('pointercancel', e => fim(e, true));
    return { get ativo() { return !!a; } };
  }

  // ---------- Janelas e avisos ----------
  function fecharJanela() { const c = $('#camada'); c.hidden = true; c.innerHTML = ''; }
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
  const janelaAberta = () => !$('#camada').hidden;

  let avisoTimer = 0;
  function avisar(html, ms = 2800) {
    const a = $('#aviso');
    a.innerHTML = html;
    a.classList.add('mostra');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => a.classList.remove('mostra'), ms);
  }

  // ---------- A cascata da vitória ----------
  // As cartas das bases pulam uma a uma, quicam no chão da mesa e deixam o rastro na tela.
  const imagens = new Map();
  function imagemCarta(c, w, dpr) {
    const k = `${c}|${w}|${dpr}`;
    if (imagens.has(k)) return imagens.get(k);
    const h = Math.round(w * 1.4), cv = document.createElement('canvas');
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const v = (c >> 2) + 1, n = c & 3, cor = n % 2 ? '#c8102e' : '#1c1c22', r = w * 0.1;
    const caixa = (x, y, ww, hh, rr) => { g.beginPath(); g.moveTo(x + rr, y); g.arcTo(x + ww, y, x + ww, y + hh, rr); g.arcTo(x + ww, y + hh, x, y + hh, rr); g.arcTo(x, y + hh, x, y, rr); g.arcTo(x, y, x + ww, y, rr); g.closePath(); };
    const fundo = g.createLinearGradient(0, 0, w * 0.5, h);
    fundo.addColorStop(0, '#fffef9'); fundo.addColorStop(0.55, '#f8f2e2'); fundo.addColorStop(1, '#efe5cc');
    caixa(0.5, 0.5, w - 1, h - 1, r);
    g.fillStyle = fundo; g.fill();
    g.lineWidth = 1; g.strokeStyle = 'rgba(60, 40, 10, 0.35)'; g.stroke();
    caixa(w * 0.045, w * 0.045, w - w * 0.09, h - w * 0.09, w * 0.065);
    g.strokeStyle = 'rgba(201, 150, 44, 0.55)'; g.stroke();
    const pinta = (x, y, s) => { g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 24, s / 24); g.fillStyle = cor; g.fill(new Path2D(Desenho.CAMINHOS_NAIPE[n])); g.restore(); };
    g.fillStyle = cor;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `800 ${w * 0.22}px 'Playfair Display', Georgia, serif`;
    g.fillText(VALORES[v - 1], w * 0.17, w * 0.27);
    pinta(w * 0.17, w * 0.39, w * 0.15);
    if (v > 10) {
      caixa(w * 0.26, h * 0.2, w * 0.48, h * 0.6, w * 0.05);
      g.fillStyle = '#f6e7c3'; g.fill();
      g.strokeStyle = 'rgba(214, 160, 40, 0.9)'; g.lineWidth = Math.max(1, w * 0.02); g.stroke();
      g.fillStyle = cor;
      g.font = `800 ${w * 0.34}px 'Playfair Display', Georgia, serif`;
      g.fillText(VALORES[v - 1], w * 0.5, h * 0.49);
      pinta(w * 0.5, h * 0.64, w * 0.2);
    } else pinta(w * 0.5, h * 0.55, w * (v === 1 ? 0.46 : 0.36));
    imagens.set(k, cv);
    return cv;
  }

  // cartas: [{ id, c, x, y }] na ordem em que pulam. w: largura da carta. Devolve uma promessa que
  // resolve quando a cascata acaba (ou quando a pessoa toca na mesa). ocultar(id) some com a carta de verdade.
  function cascata(mesa, cartas, w, ocultar) {
    const r = mesa.getBoundingClientRect(), W = r.width, H = r.height, dpr = Math.min(2, devicePixelRatio || 1);
    const cv = criarEl('canvas', 'cascata');
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    mesa.append(cv);
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const h = w * 1.4, gravidade = Math.max(0.35, w * 0.0075), quique = 0.72;
    const voando = [];
    let prox = 0, ultimo = 0, parar = false, quadro = 0;
    return new Promise(resolve => {
      const acabar = () => { if (parar) return; parar = true; cv.removeEventListener('pointerdown', acabar); resolve(cv); };
      cv.addEventListener('pointerdown', acabar);
      function passo(t) {
        if (parar) return;
        if (!ultimo) ultimo = t;
        const dt = Math.min(2.5, (t - ultimo) / 16.67);
        ultimo = t;
        quadro++;
        // uma carta nova a cada ~13 quadros, até três no ar
        if (prox < cartas.length && (voando.length === 0 || (quadro % 13 === 0 && voando.length < 3))) {
          const k = cartas[prox++];
          ocultar(k.id);
          const lado = Math.random() < 0.5 ? -1 : 1;
          voando.push({ img: imagemCarta(k.c, Math.round(w), dpr), x: k.x, y: k.y, vx: lado * w * (0.035 + Math.random() * 0.05), vy: -w * Math.random() * 0.09 });
        }
        for (let i = voando.length - 1; i >= 0; i--) {
          const p = voando[i];
          p.vy += gravidade * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y + h > H) { p.y = H - h; p.vy = -Math.abs(p.vy) * quique; if (Math.abs(p.vy) < gravidade * 2) p.vy = -gravidade * 14; }
          g.drawImage(p.img, p.x, p.y, w, h);
          if (p.x + w < 0 || p.x > W) voando.splice(i, 1);
        }
        if (prox >= cartas.length && !voando.length) { acabar(); return; }
        requestAnimationFrame(passo);
      }
      requestAnimationFrame(passo);
    });
  }

  return { $, criarEl, espera, plural, relogio, ler, gravar, VALORES, criarCartas, leque, arrastar, abrirJanela, fecharJanela, janelaAberta, avisar, cascata, imagemCarta };
})();
if (typeof module === 'object') module.exports = Mesa;
