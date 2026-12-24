// O que é comum a todas as telas: dados salvos, professor, sons, barra de avaliação e navegação.
const $ = (s, r = document) => r.querySelector(s);
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const outraCor = c => (c === 'w' ? 'b' : 'w');
const tempoTxt = ms => { const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
const MARCA = { melhor: '#17804d', jogado: '#b84e00', dica: '#1d4f9c', dele: '#8a94a8' };

// ---------- dados no navegador ----------
const Dados = {
  CHAVE: 'professor-cavalo.v1',
  d: { nivel: 2, modo: 'ensinar', cor: 'w', som: true, volume: 0.8, aparencia: 'nogueira', vista: 'inclinada', dicas: true, jogos: [], erros: [], linhas: {}, licoes: {}, emCurso: null },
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

// ---------- sons feitos na hora ----------
// Nada de arquivo de áudio: cada toque de madeira é sintetizado, com pequenas variações para não soar repetido.
const Som = {
  liga() {
    if (!Dados.d.som) return null;
    try {
      if (!this.c) {
        const c = (this.c = new AudioContext()), comp = c.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.002; comp.release.value = 0.12;
        this.bus = c.createGain(); this.bus.connect(comp).connect(c.destination);
        // Uma sala pequena: o som da peça tem para onde ir.
        const n = Math.round(c.sampleRate * 0.5), ir = c.createBuffer(2, n, c.sampleRate);
        for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3.4 * 0.6; }
        const sala = c.createConvolver(), envio = c.createGain(), filtro = c.createBiquadFilter();
        sala.buffer = ir; envio.gain.value = 0.13; filtro.type = 'lowpass'; filtro.frequency.value = 3800;
        this.bus.connect(envio).connect(filtro).connect(sala).connect(comp);
      }
      if (this.c.state === 'suspended') this.c.resume();
      this.bus.gain.value = 0.9 * (Dados.d.volume ?? 0.8);
      return this.c;
    } catch { return null; }
  },
  // Nota com ataque macio e cauda que some: o timbre de marimba usado nos avisos.
  nota(t, f, dur, vol = 0.1, tipo = 'sine') {
    const c = this.c, o = c.createOscillator(), g = c.createGain(), o2 = c.createOscillator(), g2 = c.createGain();
    o.type = tipo; o.frequency.value = f; o2.frequency.value = f * 4.01;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    g2.gain.setValueAtTime(vol * 0.18, t); g2.gain.exponentialRampToValueAtTime(0.0005, t + dur * 0.25);
    o.connect(g).connect(this.bus); o2.connect(g2).connect(this.bus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  },
  toca(notas, atraso = 0) {
    if (!this.liga()) return;
    let t = this.c.currentTime + atraso;
    for (const [f, dur, tipo = 'sine', vol = 0.12] of notas) { this.nota(t, f, dur * 1.8, vol * 0.85, tipo === 'triangle' ? 'triangle' : 'sine'); t += dur * 0.7; }
  },
  // Peça de madeira batendo no tabuleiro: um estalo curto e os modos de vibração da madeira, cada um sumindo no seu tempo.
  toc(t, forca = 1, tom = 1) {
    const c = this.c, v = tom * (1 + (Math.random() - 0.5) * 0.07);
    if (!this.estalo) { const n = Math.round(c.sampleRate * 0.02), b = (this.estalo = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * 0.1)); }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.estalo; f.type = 'bandpass'; f.frequency.value = 3200 * v; f.Q.value = 0.9; g.gain.value = 0.55 * forca;
    s.connect(f).connect(g).connect(this.bus); s.start(t);
    for (const [hz, dec, vol] of [[245, 0.07, 0.34], [930, 0.034, 0.3], [1580, 0.024, 0.2], [2470, 0.016, 0.13], [3720, 0.01, 0.07]]) {
      const o = c.createOscillator(), a = c.createGain(), fq = hz * (hz < 400 ? tom : v);
      o.frequency.setValueAtTime(fq * 1.04, t); o.frequency.exponentialRampToValueAtTime(fq, t + 0.012);
      a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(vol * forca, t + 0.0015); a.gain.exponentialRampToValueAtTime(0.0004, t + dec * 4.5);
      o.connect(a).connect(this.bus); o.start(t); o.stop(t + dec * 4.5 + 0.01);
    }
  },
  // O som sai quando a peça encosta na casa, e não quando ela parte.
  lance(m) {
    if (!this.liga()) return;
    try {
      const t = this.c.currentTime + App.tab.chegada(m.from, m.to);
      if (m.captured) { this.toc(t, 1.2, 0.9); this.toc(t + 0.05, 0.45, 1.18); } else this.toc(t, 0.95, 1);
      if (/^O-O/.test(m.san)) this.toc(t + 0.15, 0.8, 1.06);
      if (m.san.includes('#')) [[523.3, 0], [659.3, 0.09], [784, 0.18], [1046.5, 0.3]].forEach(([f, d]) => this.nota(t + 0.08 + d, f, 1.1, 0.07));
      else if (m.san.includes('+')) { this.nota(t + 0.05, 880, 0.55, 0.055); this.nota(t + 0.05, 1318.5, 0.4, 0.025); }
    } catch { /* sem áudio */ }
  },
  // O rei tombando no mate: uma batida mais grave e um quique.
  tombo() { if (this.liga()) { const t = this.c.currentTime; this.toc(t, 1.3, 0.82); this.toc(t + 0.11, 0.38, 0.9); } },
  certo() { if (this.liga()) { const t = this.c.currentTime; this.nota(t, 659.3, 0.5, 0.09); this.nota(t + 0.09, 987.8, 0.7, 0.08); } },
  errado() { if (this.liga()) { const t = this.c.currentTime; this.toc(t, 0.7, 0.7); this.nota(t + 0.02, 196, 0.4, 0.08, 'triangle'); this.nota(t + 0.14, 164.8, 0.5, 0.07, 'triangle'); } },
  vitoria() { if (this.liga()) { const t = this.c.currentTime; [[523.3, 0], [659.3, 0.11], [784, 0.22], [1046.5, 0.34], [1318.5, 0.46]].forEach(([f, d]) => this.nota(t + d, f, 1.4, 0.075)); } },
  amostra() { if (this.liga()) this.toc(this.c.currentTime + 0.01, 0.95, 1); },
};

// ---------- aparência ----------
const APARENCIAS = {
  ...Object.fromEntries(Object.entries(TEMAS_3D).map(([k, t]) => [k, { nome: t.nome, texto: t.texto, tres: true, cores: [t.casaC[0], t.casaE[0], t.moldura[0]] }])),
  madeira: { nome: 'Madeira plana', texto: 'Tabuleiro plano, com peças desenhadas.', tres: false, cores: ['#e9c792', '#9b6538', '#5b3a22'] },
  azulejo: { nome: 'Azulejo', texto: 'Plano, azul e branco, como o professor gosta.', tres: false, cores: ['#ffffff', '#2f6bc4', '#1d4f9c'] },
};
// As cores dos selos (melhor lance, erro...) mudam no fundo escuro para continuar fáceis de ler.
const CORES_SELO = { claro: {}, escuro: { teoria: '#c2a6ec', melhor: '#52d394', otimo: '#9fd877', bom: '#aebbd0', unico: '#aebbd0', imprecisao: '#f2c450', erro: '#ff9d52', grave: '#ff7186' } };

// ---------- professor ----------
function caraDoProfessor(humor) {
  const olho = { normal: 'M41 55v5M71 55v5', feliz: 'M37 59q4-6 8 0M67 59q4-6 8 0', pensa: 'M43 54v5M73 54v5', alerta: 'M41 55v5M71 55v5' }[humor];
  const boca = { normal: 'M47 88q9 6 18 0', feliz: 'M45 86q11 12 22 0', pensa: 'M50 90h12', alerta: 'M48 91q8-6 16 0' }[humor];
  const sobr = { normal: 'M34 45q6-4 12-1M66 44q6-3 12 1', feliz: 'M34 43q6-5 12-2M66 41q6-3 12 2', pensa: 'M34 42q6-5 12-2M66 46q6-2 12-1', alerta: 'M34 46l12-5M66 41l12 5' }[humor];
  // As cores vêm do tema (variáveis --pf-*), com as do azulejo como reserva.
  return `<svg viewBox="0 0 112 120" aria-hidden="true" class="cavalo ${humor}">
    <path d="M22 120c0-16 14-22 34-22s34 6 34 22z" style="fill:var(--pf-terno,#1d4f9c)"/><path d="M44 101l12 7 12-7v14l-12-5-12 5z" style="fill:var(--pf-gravata,#ffc93c)"/>
    <path d="M30 34C24 20 24 10 29 5c8 3 14 10 16 20zM82 34c6-14 6-24 1-29-8 3-14 10-16 20z" style="fill:var(--pf-cara,#fff);stroke:var(--pf-traco,#1d4f9c)" stroke-width="3" stroke-linejoin="round"/>
    <path d="M56 18c22 0 31 16 30 34-1 12-6 18-7 28-1 14-10 23-23 23s-22-9-23-23c-1-10-6-16-7-28-1-18 8-34 30-34z" style="fill:var(--pf-cara,#fff);stroke:var(--pf-traco,#1d4f9c)" stroke-width="3"/>
    <path d="M35 76c5-6 13-8 21-8s16 2 21 8c1 16-8 26-21 26S34 92 35 76z" style="fill:var(--pf-focinho,#dbe8f8)"/>
    <path d="M56 6c-9 0-15 7-16 16 1 9 5 14 9 19 1-5 3-8 6-10 1 6 3 10 7 13 1-6 4-11 8-14-1-13-4-24-14-24z" style="fill:var(--pf-crina,#2f6bc4)"/>
    <circle cx="48" cy="79" r="2.600" style="fill:var(--pf-traco,#1d4f9c)"/><circle cx="64" cy="79" r="2.600" style="fill:var(--pf-traco,#1d4f9c)"/>
    <g fill="none" style="stroke:var(--pf-olho,#14284b)" stroke-width="3.500" stroke-linecap="round"><path d="${boca}" stroke-width="3"/><path d="${olho}" stroke-width="5"/><path d="${sobr}" stroke-width="2.500"/></g>
    <g fill="none" style="stroke:var(--pf-oculos,#e0a400)" stroke-width="3"><circle cx="41" cy="57" r="11"/><circle cx="71" cy="57" r="11"/><path d="M52 56q4-3 8 0"/></g></svg>`;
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
    this.telas = { jogar: Jogar, amigo: Amigo, aberturas: Aberturas, licoes: Licoes, erros: Erros, historico: Historico, revisao: Revisao };
    Object.entries(Analise.CLASSES).forEach(([k, c]) => (CORES_SELO.claro[k] = c.cor));
    this.aparencia();
    Motor.aoFalhar = () => this.falar('O motor de análise não abriu neste navegador. Tente no Chrome ou no Edge.', { humor: 'alerta' });
    this.som(); this.contaErros();
    $('#troca-tab').onclick = () => this.janelaAparencia();
    $('#som').onclick = () => { Dados.d.som = !Dados.d.som; Dados.gravar(); this.som(); Som.certo(); };
    addEventListener('hashchange', () => this.ir());
    addEventListener('keydown', e => { if (!e.target.closest('input,textarea,select,dialog,.tb-casas') && !e.ctrlKey && !e.altKey && !e.metaKey) this.atual?.tecla?.(e); });
    addEventListener('pagehide', () => Jogar.guardar());
    // Quem chega por um convite (/e/CODIGO) vai direto para a sala.
    if (/[?&]s=[A-Za-z]{4}\b/.test(location.search)) history.replaceState(null, '', location.pathname + location.search + '#amigo');
    this.ir();
    setTimeout(() => Motor.ligar(), 300);
  },
  // Tabuleiro, peças e cores da tela. Trocar entre 3D e plano refaz o tabuleiro sem perder a posição.
  aparencia(nome) {
    const d = Dados.d, b = document.body;
    if (nome) { d.aparencia = nome; Dados.gravar(); }
    if (!APARENCIAS[d.aparencia]) d.aparencia = d.tabuleiro === 'azulejo' ? 'azulejo' : 'nogueira';
    let a = d.aparencia;
    const tres = APARENCIAS[a].tres && Tabuleiro3D.suportado();
    if (APARENCIAS[a].tres && !tres) a = 'madeira';
    const fundo = TEMAS_3D[a]?.fundo || ['#3b2b1f', '#120c08'];
    // No <html> também: o <head> já pôs lá o tema salvo, para a página nascer com a cor certa.
    for (const el of [b, document.documentElement]) {
      el.dataset.tabuleiro = a === 'azulejo' ? 'azulejo' : 'madeira';
      el.dataset.visual = a === 'azulejo' ? 'azulejo' : 'clube';
      el.style.setProperty('--fundo3d-a', fundo[0]); el.style.setProperty('--fundo3d-b', fundo[1]);
    }
    b.dataset.tema = a;
    document.documentElement.toggleAttribute('data-tres', tres);
    const selos = CORES_SELO[b.dataset.visual === 'clube' ? 'escuro' : 'claro'];
    Object.entries(Analise.CLASSES).forEach(([k, c]) => (c.cor = selos[k] || c.cor));
    if (!this.tab || !!this.tab.tres !== tres) this.criaTab(tres);
    else if (tres) this.tab.tema(a);
    $('#troca-tab').title = `Aparência: ${APARENCIAS[a].nome}`;
  },
  criaTab(tres) {
    const raiz = $('#tab'), velho = this.tab, s = this.guardado || velho?.estado(), aoJogar = uci => this.atual?.aoJogar?.(uci), d = Dados.d;
    velho?.destruir(); this.tab = this.guardado = null;
    try { this.tab = tres ? new Tabuleiro3D(raiz, aoJogar, { tema: d.aparencia, vista: d.vista, dicas: d.dicas }) : new Tabuleiro(raiz, aoJogar); }
    catch (e) {
      if (!tres) throw e;
      // A placa recusou o WebGL 2: fica o tabuleiro plano de madeira, na mesma posição.
      Tabuleiro3D.falhou = true; raiz.className = ''; ['role', 'tabindex', 'aria-label'].forEach(x => raiz.removeAttribute(x)); raiz.replaceChildren();
      this.guardado = s; return this.aparencia();
    }
    this.tab.mostraDicas = d.dicas;
    this.tab.aoTombar = () => Som.tombo();
    if (s?.fen) this.tab.restaura(s); else this.tab.mostrar(new Chess().fen(), { quem: null });
  },
  janelaAparencia() {
    const d = Dados.d, dlg = $('#dlg'), n = Motor.nucleos;
    const motor = self.crossOriginIsolated ? `O Stockfish 18 está usando ${n || 'vários'} núcleos do processador.` : 'O Stockfish 18 está rodando num núcleo só. Abra pelo Jogar.cmd para usar todos.';
    dlg.innerHTML = `<form method="dialog" class="dlg-ap"><h2>Aparência</h2>
      <fieldset><legend>Tabuleiro e peças</legend><div class="temas">${Object.entries(APARENCIAS).map(([k, a]) => `<label class="tema-op"><input type="radio" name="aparencia" value="${k}" ${k === d.aparencia ? 'checked' : ''}><span class="amostra" style="--a:${a.cores[0]};--b:${a.cores[1]};--m:${a.cores[2]}"></span><b>${a.nome}</b><small>${a.tres ? '3D' : 'Plano'}</small></label>`).join('')}</div><p class="sobre" id="ap-texto"></p></fieldset>
      <fieldset class="segm linha-f" id="ap-vista"><legend>Câmera</legend><div>${[['inclinada', 'Clássica'], ['cima', 'De cima'], ['baixa', 'Rasante']].map(([v, t]) => `<label><input type="radio" name="vista" value="${v}" ${v === d.vista ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
      <p class="sobre" id="ap-cam">Arraste fora das peças para girar a mesa e use a rodinha do mouse para aproximar. Dois cliques num canto vazio voltam à câmera escolhida.</p>
      <div class="chaves"><label class="chave"><input type="checkbox" name="dicas" ${d.dicas ? 'checked' : ''}><span>Mostrar aonde a peça escolhida pode ir</span></label>
      <label class="chave"><input type="checkbox" name="som" ${d.som ? 'checked' : ''}><span>Som das peças</span></label>
      <label class="volume"><span>Volume</span><input type="range" name="volume" min="0" max="1" step="0.05" value="${d.volume ?? 0.8}"></label></div>
      <p class="motor-info">${motor}</p>
      <div class="dlg-bts"><button class="bt forte" value="ok">Pronto</button></div></form>`;
    const atualiza = () => { const a = APARENCIAS[d.aparencia]; $('#ap-texto').textContent = a.texto; $('#ap-vista').hidden = $('#ap-cam').hidden = !(a.tres && this.tab.tres); dlg.querySelector('.volume').classList.toggle('apagado', !d.som); };
    const f = dlg.firstElementChild;
    f.onchange = e => {
      const t = e.target;
      if (t.name === 'aparencia') this.aparencia(t.value);
      if (t.name === 'vista') { d.vista = t.value; this.tab.vista?.(t.value); }
      if (t.name === 'dicas') { d.dicas = t.checked; this.tab.mostraDicas = t.checked; this.tab.pinta(); }
      if (t.name === 'som') { d.som = t.checked; this.som(); if (d.som) Som.amostra(); }
      if (t.name === 'volume') Som.amostra();
      Dados.gravar(); atualiza();
    };
    f.oninput = e => { if (e.target.name === 'volume') { d.volume = +e.target.value; if (Som.bus) Som.bus.gain.value = 0.9 * d.volume; } };
    atualiza(); dlg.showModal();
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
  // A rolagem volta ao topo no próximo quadro: mexer nela agora obrigaria o navegador a montar a página inteira no meio do lance.
  corpo(html) { const c = $('#corpo'); c.onclick = c.onchange = c.onmouseover = null; c.innerHTML = html; requestAnimationFrame(() => { if (c.scrollTop) c.scrollTop = 0; }); return c; },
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
  // Rola até o lance atual. Também no próximo quadro, junto com o desenho da tela (medir agora travaria a peça que está pousando).
  aoFim(sel) { requestAnimationFrame(() => { const l = $(sel); if (!l) return; const a = $('[aria-current]', l); if (a) { const r = a.getBoundingClientRect(), q = l.getBoundingClientRect(); if (r.bottom > q.bottom || r.top < q.top) l.scrollTop += r.top - q.top - q.height / 2; } }); },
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
    const cores = document.body.dataset.visual === 'clube' ? ['#e0b55c', '#f6e7c8', '#a8693a', '#52d394', '#fff'] : ['#1d4f9c', '#ffc93c', '#7fb2ee', '#17804d', '#fff'];
    for (let i = 0; i < 46; i++) {
      const p = document.createElement('i'); p.className = 'azulejinho'; p.style.background = cores[i % 5]; p.style.left = 50 + (Math.random() - 0.5) * 30 + '%'; document.body.append(p);
      p.animate([{ transform: 'translate(0,0) rotate(0)' }, { transform: `translate(${(Math.random() - 0.5) * 700}px, ${-120 - Math.random() * 260}px) rotate(${Math.random() * 400}deg)`, offset: 0.35, easing: 'ease-in' }, { transform: `translate(${(Math.random() - 0.5) * 900}px, 620px) rotate(${Math.random() * 900}deg)`, opacity: 0 }], { duration: 1700 + Math.random() * 900, easing: 'ease-out' }).onfinish = () => p.remove();
    }
  },
};
