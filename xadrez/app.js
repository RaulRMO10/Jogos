// O que é comum a todas as telas: dados salvos, professor, sons, barra de avaliação e navegação.
const $ = (s, r = document) => r.querySelector(s);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const outraCor = c => (c === 'w' ? 'b' : 'w');
const tempoTxt = ms => { const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
const MARCA = { melhor: '#17804d', jogado: '#b84e00', dica: '#1d4f9c', dele: '#8a94a8' };

// ---------- dados no navegador ----------
const Dados = {
  CHAVE: 'professor-cavalo.v1',
  d: { nivel: 2, modo: 'ensinar', cor: 'w', som: true, tabuleiro: 'azulejo', jogos: [], erros: [], linhas: {}, licoes: {}, emCurso: null },
  ler() { try { Object.assign(this.d, JSON.parse(localStorage.getItem(this.CHAVE)) || {}); } catch { /* começa do zero */ } },
  gravar() {
    // Guarda todas as partidas, mas o lance a lance só das 60 mais recentes, para não encher o navegador.
    this.d.jogos.slice(0, -60).forEach(j => delete j.det);
    try { localStorage.setItem(this.CHAVE, JSON.stringify(this.d)); return true; } catch {
      this.d.jogos.slice(0, -15).forEach(j => delete j.det);
      try { localStorage.setItem(this.CHAVE, JSON.stringify(this.d)); return true; } catch { App.aviso('O navegador não deixou salvar. Baixe o CSV do histórico para não perder os números.'); return false; }
    }
  },
};

// ---------- teoria: posições e comentários das aberturas ----------
const Livro = {
  chave: fen => fen.split(' ').slice(0, 3).join(' '),
  montar() {
    this.nomes = new Map(); this.segue = new Map();
    const põe = (fen, uci, texto) => { const k = this.chave(fen), m = this.segue.get(k) || this.segue.set(k, new Map()).get(k), a = m.get(uci) || { n: 0, texto: '' }; a.n++; a.texto ||= texto; m.set(uci, a); };
    for (const ab of ABERTURAS) {
      const textos = new Map();
      ab.linhas.forEach((l, i) => {
        const c = new Chess();
        l.id = ab.id + '/' + i;
        l.passos = l.lances.trim().split('\n').map(t => {
          const [san, txt = ''] = t.split('|').map(x => x.trim()), antes = c.fen(), m = c.move(san), uci = m.from + m.to + (m.promotion || ''), k = this.chave(antes) + uci;
          if (txt) textos.set(k, textos.get(k) || txt);
          const texto = txt || textos.get(k) || '';
          põe(antes, uci, texto);
          return { san: m.san, uci, cor: m.color, antes, depois: c.fen(), texto };
        });
      });
    }
    for (const [lances, nome] of NOMES) { const c = new Chess(); for (const s of lances.split(' ')) { const antes = c.fen(), m = c.move(s); põe(antes, m.from + m.to, ''); } this.nomes.set(this.chave(c.fen()), nome); }
  },
  acha(fen, uci) { return this.segue.get(this.chave(fen))?.get(uci); },
  nome(fens) { for (let i = fens.length - 1; i >= 0; i--) { const n = this.nomes.get(this.chave(fens[i])); if (n) return n; } return ''; },
  sorteia(fen) { const m = this.segue.get(this.chave(fen)); if (!m) return null; const v = [...m]; let x = Math.random() * v.reduce((s, [, a]) => s + Math.sqrt(a.n), 0); for (const [u, a] of v) if ((x -= Math.sqrt(a.n)) <= 0) return u; return v[0][0]; },
};

// ---------- sons curtos feitos na hora ----------
const Som = {
  toca(notas, atraso = 0) {
    if (!Dados.d.som) return;
    try {
      this.c ||= new AudioContext();
      if (this.c.state === 'suspended') this.c.resume();
      let t = this.c.currentTime + atraso;
      for (const [f, dur, tipo = 'sine', vol = 0.12] of notas) {
        const o = this.c.createOscillator(), g = this.c.createGain();
        o.type = tipo; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g).connect(this.c.destination); o.start(t); o.stop(t + dur); t += dur * 0.7;
      }
    } catch { /* sem áudio */ }
  },
  // Madeira na mesa: um estalo de ruído filtrado com um baque grave por baixo.
  toc(quando, forca = 1, grave = 170) {
    const c = this.c, n = Math.round(c.sampleRate * 0.05);
    if (!this.ruido) { this.ruido = c.createBuffer(1, n, c.sampleRate); const d = this.ruido.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.16)); }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), h = c.createGain();
    s.buffer = this.ruido; f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 300; f.Q.value = 1.1; g.gain.value = 0.42 * forca;
    s.connect(f).connect(g).connect(c.destination); s.start(quando);
    o.frequency.setValueAtTime(grave * 1.5, quando); o.frequency.exponentialRampToValueAtTime(grave, quando + 0.03); h.gain.setValueAtTime(0.26 * forca, quando); h.gain.exponentialRampToValueAtTime(0.001, quando + 0.09);
    o.connect(h).connect(c.destination); o.start(quando); o.stop(quando + 0.1);
  },
  // O som sai quando a peça encosta na casa, e não quando ela parte.
  lance(m) {
    if (!Dados.d.som) return;
    try {
      this.c ||= new AudioContext();
      if (this.c.state === 'suspended') this.c.resume();
      const t = this.c.currentTime + App.tab.chegada(m.from, m.to);
      this.toc(t, m.captured ? 1.15 : 0.9, m.captured ? 130 : 175);
      if (m.captured) this.toc(t + 0.055, 0.55, 210);
      if (/^O-O/.test(m.san)) this.toc(t + 0.13, 0.8, 165);
      if (/[+#]/.test(m.san)) this.toca(m.san.includes('#') ? [[523, 0.14], [659, 0.14], [784, 0.34]] : [[700, 0.09, 'triangle', 0.09], [930, 0.13, 'triangle', 0.09]], t - this.c.currentTime + 0.06);
    } catch { /* sem áudio */ }
  },
  certo() { this.toca([[587, 0.1], [880, 0.18]]); },
  errado() { this.toca([[220, 0.14, 'triangle'], [175, 0.2, 'triangle']]); },
};

// ---------- professor ----------
function caraDoProfessor(humor) {
  const olho = { normal: 'M41 55v5M71 55v5', feliz: 'M37 59q4-6 8 0M67 59q4-6 8 0', pensa: 'M43 54v5M73 54v5', alerta: 'M41 55v5M71 55v5' }[humor];
  const boca = { normal: 'M47 88q9 6 18 0', feliz: 'M45 86q11 12 22 0', pensa: 'M50 90h12', alerta: 'M48 91q8-6 16 0' }[humor];
  const sobr = { normal: 'M34 45q6-4 12-1M66 44q6-3 12 1', feliz: 'M34 43q6-5 12-2M66 41q6-3 12 2', pensa: 'M34 42q6-5 12-2M66 46q6-2 12-1', alerta: 'M34 46l12-5M66 41l12 5' }[humor];
  return `<svg viewBox="0 0 112 120" aria-hidden="true" class="cavalo ${humor}">
    <path d="M22 120c0-16 14-22 34-22s34 6 34 22z" fill="#1d4f9c"/><path d="M44 101l12 7 12-7v14l-12-5-12 5z" fill="#ffc93c"/>
    <path d="M30 34C24 20 24 10 29 5c8 3 14 10 16 20zM82 34c6-14 6-24 1-29-8 3-14 10-16 20z" fill="#fff" stroke="#1d4f9c" stroke-width="3" stroke-linejoin="round"/>
    <path d="M56 18c22 0 31 16 30 34-1 12-6 18-7 28-1 14-10 23-23 23s-22-9-23-23c-1-10-6-16-7-28-1-18 8-34 30-34z" fill="#fff" stroke="#1d4f9c" stroke-width="3"/>
    <path d="M35 76c5-6 13-8 21-8s16 2 21 8c1 16-8 26-21 26S34 92 35 76z" fill="#dbe8f8"/>
    <path d="M56 6c-9 0-15 7-16 16 1 9 5 14 9 19 1-5 3-8 6-10 1 6 3 10 7 13 1-6 4-11 8-14-1-13-4-24-14-24z" fill="#2f6bc4"/>
    <circle cx="48" cy="79" r="2.600" fill="#1d4f9c"/><circle cx="64" cy="79" r="2.600" fill="#1d4f9c"/>
    <g fill="none" stroke="#14284b" stroke-width="3.500" stroke-linecap="round"><path d="${boca}" stroke-width="3"/><path d="${olho}" stroke-width="5"/><path d="${sobr}" stroke-width="2.500"/></g>
    <g fill="none" stroke="#e0a400" stroke-width="3"><circle cx="41" cy="57" r="11"/><circle cx="71" cy="57" r="11"/><path d="M52 56q4-3 8 0"/></g></svg>`;
}
const TOQUES = [
  'Antes de cada lance, faça três perguntas: tem xeque? tem captura? o que ele está ameaçando?',
  'Na abertura, cada peça se mexe uma vez só. Quem mexe a mesma duas vezes fica um lance atrás.',
  'Roque cedo. Um rei no centro é o motivo mais comum de derrota rápida.',
  'Achou um lance bom? Procure um melhor antes de soltar a peça.',
  'Troque peças quando estiver na frente. Quando estiver atrás, evite as trocas.',
  'Torre gosta de coluna aberta. Se uma coluna abriu, ponha uma torre nela.',
  'Peão não anda para trás. Pense duas vezes antes de avançar os que protegem o seu rei.',
  'Cavalo no centro alcança oito casas. No canto, só duas.',
  'No final, o rei vira peça de ataque. Leve-o para o meio.',
  'Se não sabe o que fazer, melhore a sua pior peça.',
  'Dama cedo no jogo vira alvo. Desenvolva cavalos e bispos primeiro.',
  'Peão passado tem que correr. E o seu rei ou torre vai atrás empurrando.',
];

// ---------- estrutura da tela ----------
const App = {
  telas: {}, atual: null,
  iniciar() {
    Dados.ler(); Livro.montar();
    this.telas = { jogar: Jogar, aberturas: Aberturas, licoes: Licoes, erros: Erros, historico: Historico, revisao: Revisao };
    this.tab = new Tabuleiro($('#tab'), uci => this.atual?.aoJogar?.(uci));
    this.tab.mostrar(new Chess().fen(), { quem: null });
    Motor.aoFalhar = () => this.falar('O motor de análise não abriu neste navegador. Tente no Chrome ou no Edge.', { humor: 'alerta' });
    this.som(); this.contaErros(); this.tabuleiro();
    $('#troca-tab').onclick = () => { this.tabuleiro(Dados.d.tabuleiro === 'madeira' ? 'azulejo' : 'madeira'); const o = $(`[name=tabuleiro][value=${Dados.d.tabuleiro}]`); if (o) o.checked = true; };
    $('#som').onclick = () => { Dados.d.som = !Dados.d.som; Dados.gravar(); this.som(); Som.certo(); };
    addEventListener('hashchange', () => this.ir());
    addEventListener('keydown', e => { if (!e.target.closest('input,textarea,select,dialog,.tb-casas') && !e.ctrlKey && !e.altKey && !e.metaKey) this.atual?.tecla?.(e); });
    addEventListener('pagehide', () => Jogar.guardar());
    this.ir();
    setTimeout(() => Motor.ligar(), 300);
  },
  tabuleiro(qual) {
    if (qual) { Dados.d.tabuleiro = qual; Dados.gravar(); }
    const m = Dados.d.tabuleiro === 'madeira';
    document.body.dataset.tabuleiro = m ? 'madeira' : 'azulejo';
    $('#troca-tab').setAttribute('aria-label', `Tabuleiro: ${m ? 'madeira. Trocar para azulejo' : 'azulejo. Trocar para madeira'}`); $('#troca-tab').title = m ? 'Trocar para azulejo' : 'Trocar para madeira';
  },
  som() { $('#som').setAttribute('aria-pressed', Dados.d.som); },
  ir(hash) {
    if (hash && '#' + hash !== location.hash) { location.hash = hash; return; }
    const [t, ...resto] = location.hash.slice(1).split('/'), nome = this.telas[t] ? t : 'jogar';
    this.atual?.sair?.();
    this.atual = this.telas[nome];
    document.body.dataset.tela = nome;
    document.querySelectorAll('#nav a').forEach(a => { const on = a.hash === '#' + (nome === 'revisao' ? 'historico' : nome); a.toggleAttribute('aria-current', on); if (on) { a.setAttribute('aria-current', 'page'); a.scrollIntoView({ block: 'nearest', inline: 'center' }); } });
    const hist = nome === 'historico';
    $('#mesa').hidden = hist; $('#pag-hist').hidden = !hist;
    this.fase('tab'); this.barra(null); this.jogadores(); this.corpo(''); this.acoes([]);
    this.atual.entrar(resto.map(decodeURIComponent).join('/'));
  },
  // No celular, telas de lista escondem o tabuleiro.
  fase(f) { document.body.dataset.fase = f; },
  corpo(html) { const c = $('#corpo'); c.onclick = c.onchange = c.onmouseover = null; c.innerHTML = html; c.scrollTop = 0; return c; },
  // Fala do professor. blocos: texto ou lista de { selo, texto }.
  falar(blocos, { humor = 'normal', botoes = [] } = {}) {
    const v = (Array.isArray(blocos) ? blocos : [blocos]).filter(Boolean).map(b => (typeof b === 'string' ? { texto: b } : b));
    $('#prof-cara').innerHTML = caraDoProfessor(humor);
    $('#balao').innerHTML = v.map(b => `<p class="${b.fraco ? 'fraco' : ''}">${b.selo ? this.selo(b.selo) : ''}${esc(b.texto)}</p>`).join('') + (botoes.length ? '<div class="balao-bts"></div>' : '');
    this.botoes($('.balao-bts'), botoes);
  },
  selo: c => { const k = Analise.CLASSES[c]; return `<b class="selo" style="--c:${k.cor}"><i>${k.sinal}</i>${k.nome}</b> `; },
  botoes(el, v) { if (el) el.replaceChildren(...v.filter(Boolean).map(b => { const x = document.createElement('button'); x.type = 'button'; x.className = 'bt' + (b.principal ? ' forte' : ''); x.textContent = b.t; if (b.rotulo) x.setAttribute('aria-label', b.rotulo); x.disabled = !!b.off; x.onclick = b.f; if (b.id) x.id = b.id; return x; })); },
  acoes(v) { this.botoes($('#acoes'), v); },
  // Barra lateral: chance de vitória das brancas. O número é sempre do ponto de vista de quem usa ("eu").
  barra(aval, vez, eu = this.tab.cor) {
    const b = $('#barra');
    b.classList.toggle('apagada', !aval);
    if (!aval) return;
    const a = vez === 'w' ? aval : Analise.vira(aval), c = Analise.chance(a);
    b.classList.toggle('virada', this.tab.cor === 'b');
    b.firstElementChild.style.height = c + '%';
    const m = eu === 'w' ? a : Analise.vira(a), t = m.mate != null ? (m.mate < 0 ? '−' : '') + 'M' + Math.abs(m.mate) : Analise.aval(m);
    b.lastElementChild.textContent = t; b.classList.toggle('pretas', c < 50);
    b.setAttribute('aria-label', `Avaliação para você: ${t}. Chance das brancas: ${Math.round(c)}%`);
  },
  // Faixas com nome e peças capturadas, em cima e embaixo do tabuleiro.
  jogadores(nomes, fen) {
    const cont = {}; let dif = 0;
    if (nomes && fen) { const ini = { p: 8, n: 2, b: 2, r: 2, q: 1 }; for (const c of 'wb') for (const t in ini) { const n = fen.split(' ')[0].split(c === 'w' ? t.toUpperCase() : t).length - 1; cont[c + t] = Math.max(0, ini[t] - n); dif += (c === 'w' ? 1 : -1) * n * Analise.VALOR[t]; } }
    for (const [id, cor] of [['#jog-cima', outraCor(this.tab?.cor || 'w')], ['#jog-baixo', this.tab?.cor || 'w']]) {
      const vant = cor === 'w' ? dif : -dif;
      $(id).innerHTML = nomes ? `<span class="bolinha ${cor}"></span><b>${esc(nomes[cor])}</b><span class="capt">${'qrbnp'.split('').map(t => { const n = cont[outraCor(cor) + t]; return n ? `<span>${peca(outraCor(cor) + t).repeat(n)}</span>` : ''; }).join('')}${vant > 0 ? `<em>+${vant}</em>` : ''}</span>` : '';
    }
  },
  // Lista de lances em duas colunas. itens: [{ san, classe }]
  lista(itens, atual, primeiraCor = 'w', num = 1) {
    if (!itens.length) return '';
    const cel = (l, i) => `<button type="button" data-i="${i}" ${i === atual ? 'aria-current="true"' : ''} ${l.classe ? `style="--c:${Analise.CLASSES[l.classe].cor}" title="${Analise.CLASSES[l.classe].nome}"` : ''}>${Analise.pt(l.san)}${l.classe && ['imprecisao', 'erro', 'grave'].includes(l.classe) ? `<i>${Analise.CLASSES[l.classe].sinal}</i>` : ''}</button>`;
    let h = '', i = 0;
    if (primeiraCor === 'b') { h += `<li><span>${num++}</span><u>…</u>${cel(itens[0], 0)}</li>`; i = 1; }
    for (; i < itens.length; i += 2) h += `<li><span>${num++}</span>${cel(itens[i], i)}${itens[i + 1] ? cel(itens[i + 1], i + 1) : ''}</li>`;
    return `<ol class="lances">${h}</ol>`;
  },
  aoFim(sel) { const l = $(sel); if (!l) return; const a = $('[aria-current]', l); if (a) { const r = a.getBoundingClientRect(), q = l.getBoundingClientRect(); if (r.bottom > q.bottom || r.top < q.top) l.scrollTop += r.top - q.top - q.height / 2; } },
  contaErros() { if (Jogar.p && !Jogar.p.fim && Jogar.p.modo === 'silencioso') return; const n = Dados.d.erros.filter(e => e.acertos < 2).length, b = $('#nav-erros'); b.hidden = !n; b.textContent = n; },
  aviso(t) { const d = document.createElement('div'); d.className = 'aviso'; d.setAttribute('role', 'status'); d.textContent = t; document.body.append(d); setTimeout(() => d.remove(), 4500); },
  // Pergunta em janela. Devolve o valor do botão ou null.
  perguntar(titulo, html, botoes) {
    const d = $('#dlg');
    d.innerHTML = `<form method="dialog"><h2>${titulo}</h2>${html}<div class="dlg-bts">${botoes.map(([v, t, f]) => `<button class="bt${f ? ' forte' : ''}" value="${v}">${t}</button>`).join('')}</div></form>`;
    d.returnValue = ''; d.showModal();
    return new Promise(ok => (d.onclose = () => ok(d.returnValue || null)));
  },
  festa() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cores = ['#1d4f9c', '#ffc93c', '#7fb2ee', '#17804d', '#fff'];
    for (let i = 0; i < 46; i++) {
      const p = document.createElement('i'); p.className = 'azulejinho'; p.style.background = cores[i % 5]; p.style.left = 50 + (Math.random() - 0.5) * 30 + '%'; document.body.append(p);
      p.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: `translate(${(Math.random() - 0.5) * 700}px, ${-120 - Math.random() * 260}px) rotate(${Math.random() * 400}deg)`, offset: 0.35, easing: 'ease-in' }, { transform: `translate(${(Math.random() - 0.5) * 900}px, 620px) rotate(${Math.random() * 900}deg)`, opacity: 0 }], { duration: 1700 + Math.random() * 900, easing: 'ease-out' }).onfinish = () => p.remove();
    }
  },
};
