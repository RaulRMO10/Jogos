// A cartela no celular: entra na sala do PC, mostra as bolas que saem, marca os números e grita.
// Quem confere o grito é a mesa, no PC; aqui só se guarda o que o jogador marcou.
{
  const $ = id => document.getElementById(id);
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const guarda = {
    ler(k, padrao) { try { return JSON.parse(localStorage.getItem('bingo.' + k)) ?? padrao; } catch { return padrao; } },
    gravar(k, v) { try { localStorage.setItem('bingo.' + k, JSON.stringify(v)); } catch { /* sem espaço */ } },
  };
  const vibrar = p => { try { navigator.vibrate?.(p); } catch { /* sem vibração */ } };
  const e = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const juntar = xs => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}`);

  // Quem sou eu: um id só deste celular, o nome e quantas cartelas quer.
  const novoId = () => Array.from({ length: 14 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Bingo.sorte(36)]).join('');
  let EU = guarda.ler('eu', null);
  if (!EU || !/^[a-z0-9]{6,32}$/.test(EU.id || '')) EU = { id: novoId(), nome: '', quer: 1 };
  // Marcar sozinho vem ligado (com várias cartelas ninguém perde número); a chave no rodapé desliga.
  let sozinho = guarda.ler('sozinho', true);
  // Pela internet ninguém escuta a voz da mesa: o próprio celular canta as bolas (dá para desligar).
  const emCasa = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
  let voz = guarda.ler('voz', !emCasa);
  let marcas = guarda.ler('marcas', { rodada: null, m: {} });
  const salvarEu = () => guarda.gravar('eu', EU);

  const pedido = (new URLSearchParams(location.search).get('s') || '').toUpperCase();
  let codigo = /^[A-Z]{4}$/.test(pedido) ? pedido : '';

  let S = null, jog = null, escuta = null, ligado = false, sumiu = 0, gritando = 0, cartelasDe = '', festaDe = -1, fechaFesta = 0;
  let visto = (() => { try { return JSON.parse(sessionStorage.getItem('bingo.visto')) || { rodada: null, k: [] }; } catch { return { rodada: null, k: [] }; } })();
  const jaVi = k => visto.k.includes(k);
  const vi = k => { visto.k.push(k); try { sessionStorage.setItem('bingo.visto', JSON.stringify(visto)); } catch { /* ok */ } };

  // ---------- som ----------
  let audio;
  let falou = false;
  const acordarSom = () => {
    try { audio ??= new AudioContext(); if (audio.state === 'suspended') audio.resume(); } catch { /* sem áudio */ }
    // O iPhone só deixa falar depois de um toque: uma fala vazia no primeiro toque libera as próximas.
    if (!falou && 'speechSynthesis' in window) { falou = true; try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); } catch { /* sem voz */ } }
  };
  let vozPt = null;
  const acharVoz = () => { const vs = speechSynthesis.getVoices(); vozPt = vs.find(v => /pt[-_]BR/i.test(v.lang)) || vs.find(v => /^pt/i.test(v.lang)) || null; };
  if ('speechSynthesis' in window) { acharVoz(); speechSynthesis.addEventListener?.('voiceschanged', acharVoz); }
  const LETRA_FALADA = { B: 'Bê', I: 'I', N: 'Ene', G: 'Gê', O: 'Ó' };
  function cantar(n) {
    if (!voz || !('speechSynthesis' in window) || document.hidden) return;
    const u = new SpeechSynthesisUtterance(S.modo === 75 ? `${LETRA_FALADA[Bingo.letra(n, 75)]}, ${n}` : n < 10 ? `${n}` : `${n}. ${[...String(n)].join(', ')}`);
    u.lang = 'pt-BR'; if (vozPt) u.voice = vozPt; u.rate = 0.95;
    try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { /* sem voz */ }
  }
  function som(tipo, valor = 0) {
    if (!audio || audio.state !== 'running') return;
    const a = audio, t = a.currentTime;
    const tom = (f, q, d, tp = 'triangle', v = 0.14) => { const o = a.createOscillator(), g = a.createGain(); o.type = tp; o.frequency.setValueAtTime(f, t + q); g.gain.setValueAtTime(v, t + q); g.gain.exponentialRampToValueAtTime(0.001, t + q + d); o.connect(g).connect(a.destination); o.start(t + q); o.stop(t + q + d + 0.02); };
    if (tipo === 'bola') { tom(784, 0, 0.12, 'sine', 0.06); }
    else if (tipo === 'ganhei') [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tom(f, i * 0.11, 0.36));
    else if (tipo === 'outro') { tom(660, 0, 0.16, 'sine', 0.08); tom(880, 0.12, 0.22, 'sine', 0.08); }
    else if (tipo === 'errou') { tom(233, 0, 0.22, 'sawtooth', 0.05); tom(185, 0.2, 0.3, 'sawtooth', 0.05); }
    else if (tipo === 'marca') { tom(1200 + Math.random() * 200, 0, 0.05, 'sine', 0.04); }
    else if (tipo === 'pronto') [784, 988, 1175].forEach((f, i) => tom(f, i * 0.09, 0.22, 'triangle', 0.1));
    else if (tipo === 'chocalho') {
      // As bolinhas batendo no globo: estalos de ruído, bem baixinho (o PC é que faz barulho).
      const dur = valor || 1, buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const fonte = a.createBufferSource(), f = a.createBiquadFilter(), vol = a.createGain();
      fonte.buffer = buf; f.type = 'bandpass'; f.frequency.value = 2800; f.Q.value = 1.4; vol.gain.value = 0.0001;
      for (let k = 0, fim = Math.round(dur / 0.045); k < fim; k++) { const q = t + k * 0.045 + Math.random() * 0.02; vol.gain.setValueAtTime(0.0001, q); vol.gain.linearRampToValueAtTime(0.03 + Math.random() * 0.06, q + 0.004); vol.gain.exponentialRampToValueAtTime(0.0001, q + 0.03); }
      fonte.connect(f).connect(vol).connect(a.destination); fonte.start(t); fonte.stop(t + dur);
    }
  }

  // ---------- telas ----------
  // Chega estado a cada bola: só mexe no que mudou de fato (mexer igual faz o navegador recalcular a página no meio da animação).
  const esconder = (el, sim) => { if (el.hidden !== sim) el.hidden = sim; };
  function tela(qual) {
    for (const t of ['entrar', 'mesa', 'recado']) esconder($('t-' + t), t !== qual);
    esconder($('rodape'), qual !== 'mesa' || S?.fase !== 'jogo');
    esconder($('b-eu'), qual !== 'mesa');
    esconder($('chip-sala'), !codigo || qual === 'entrar');
    esconder($('chip-gente'), qual !== 'mesa' || !S?.gente?.length);
    if ($('sala-cod').textContent !== codigo) $('sala-cod').textContent = codigo;
  }

  const QUANTAS = [1, 2, 3, 4, 5, 6];
  const montarQuantas = (onde, valor) => { $(onde).innerHTML = QUANTAS.map(q => `<label><input type="radio" name="${onde}" value="${q}" ${q === valor ? 'checked' : ''}><span>${q}</span></label>`).join(''); };
  const lerQuantas = onde => +($(onde).querySelector('input:checked')?.value || 1);

  function mostrarEntrar(erro = '') {
    escuta?.fechar(); escuta = null; ligado = false;
    $('campo-sala').hidden = !!codigo && !erro.includes('sala');
    $('i-sala').value = codigo;
    $('i-nome').value = EU.nome || '';
    montarQuantas('i-quer', EU.quer || 1);
    $('entrar-erro').textContent = erro;
    $('entrar-sub').textContent = codigo ? `Sala ${codigo}. O sorteio é no PC; aqui fica a sua cartela.` : 'Digite o código que aparece na tela do PC.';
    tela('entrar');
    if (!EU.nome) setTimeout(() => $('i-nome').focus(), 60);
  }
  $('i-sala').addEventListener('input', ev => { ev.target.value = ev.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });
  $('f-entrar').addEventListener('submit', ev => {
    ev.preventDefault();
    acordarSom(); pedirTela();
    const cod = $('i-sala').value.toUpperCase();
    if (!$('campo-sala').hidden || !codigo) {
      if (!/^[A-Z]{4}$/.test(cod)) { $('campo-sala').hidden = false; $('entrar-erro').textContent = 'O código da sala tem 4 letras. Ele aparece na tela do PC.'; $('i-sala').focus(); return; }
      codigo = cod;
    }
    const nome = $('i-nome').value.replace(/\s+/g, ' ').trim();
    if (!nome) { $('entrar-erro').textContent = 'Diga o seu nome para a mesa saber quem gritou.'; $('i-nome').focus(); return; }
    EU.nome = nome.slice(0, 18); EU.quer = lerQuantas('i-quer'); salvarEu();
    history.replaceState(null, '', `?s=${codigo}`);
    conectar();
  });

  function recado(titulo, texto, botao = 'Entrar de novo') {
    escuta?.fechar(); escuta = null; ligado = false;
    $('recado-titulo').textContent = titulo; $('recado-texto').textContent = texto; $('b-recado').textContent = botao;
    tela('recado');
  }
  $('b-recado').onclick = () => mostrarEntrar();

  // ---------- a ligação com a mesa ----------
  function conectar() {
    escuta?.fechar();
    ligado = false; sumiu = 0; S = null; cartelasDe = '';
    jog = Sala.jogador(codigo, EU.id);
    tela('mesa');
    mostrarEspera('Chamando a mesa...');
    escuta = jog.ouvir(chegou, estado => {
      $('ligacao').hidden = estado !== 'caiu';
      if (estado === 'caiu') { ligado = false; voltando = true; sondar(); }
    });
  }
  // A ligação caiu: a sala ainda existe? (O servidor diz 404 quando não existe e 409 quando existe mas ainda não estamos dentro.)
  async function sondar() {
    try {
      const r = await fetch(`/__sala/mandar?s=${codigo}&id=${EU.id}`, { method: 'POST', body: '{}', cache: 'no-store' });
      if (r.status === 404) { if (++sumiu >= 4) recado(`Não achei a sala ${codigo}`, 'Confira o código na tela do PC. Se o PC fechou o Bingo, peça para abrirem de novo.', 'Tentar outro código'); }
      else sumiu = 0;
    } catch { /* o PC está fora do ar: segue tentando */ }
  }
  const mandar = async msg => {
    for (let k = 0; k < 3; k++) {
      try { await jog.mandar(msg); return true; } catch { await new Promise(r => setTimeout(r, 700)); }
    }
    return false;
  };
  const dizerOi = () => mandar({ t: 'oi', nome: EU.nome, quer: EU.quer });

  function chegou(m) {
    if (m.tipo === 'ok') {
      ligado = true; sumiu = 0; $('ligacao').hidden = true;
      dizerOi();
      if (!m.mesa && !S) mostrarEspera('Esperando a mesa do PC abrir. A página do Bingo precisa estar aberta lá.');
    } else if (m.tipo === 'fechou') recado('A mesa fechou', 'O PC encerrou o Bingo. Quando abrirem de novo, é só entrar.');
    else if (m.t === 'cheia') recado('A mesa está cheia', `Esta mesa já tem ${m.max} celulares. Peça para alguém sair, ou abram outra mesa.`, 'Tentar de novo');
    else if (m.t === 'tirado') recado('Você saiu da mesa', 'O PC tirou você desta mesa. Se foi engano, entre de novo.');
    else if (m.t === 'girando') { if (S?.fase === 'jogo' && !calmo.matches && !document.hidden) girarGlobinho(4000, true); }
    else if (m.t === 'aviso') {
      // O aviso da mesa é a resposta ao grito: o botão volta.
      aviso(m.texto, m.tipo);
      gritando = 0;
      if (m.tipo === 'erro') { vibrar([90, 60, 90]); som('errou'); }
      pintarGrito();
    } else if (m.t === 'estado') receber(m);
  }

  // ---------- o que a mesa manda ----------
  // Chegando na mesa (entrou, recarregou a página ou a ligação caiu e voltou): o que saiu enquanto estava fora vem marcado.
  let voltando = true;
  function receber(novo) {
    const antes = S, viAte = mostradas;
    S = novo;
    if (antes && S.rodada !== antes.rodada) $('festa-cel').hidden = true;
    if (S.rodada !== visto.rodada) { visto = { rodada: S.rodada, k: [] }; try { sessionStorage.setItem('bingo.visto', JSON.stringify(visto)); } catch { /* ok */ } }
    if (marcas.rodada !== S.rodada) { marcas = { rodada: S.rodada, m: {} }; guarda.gravar('marcas', marcas); }
    // A cor do jogador vale para a página inteira: só troca se mudou (trocar à toa faz o navegador recalcular tudo).
    if (antes?.eu.cor !== S.eu.cor) { document.documentElement.style.setProperty('--cor-jogador', S.eu.cor); $('eu-cor').style.background = S.eu.cor; }
    trocar($('eu-nome'), esc(S.eu.nome));
    pintarGente();
    if (S.eu.nome !== EU.nome) { EU.nome = S.eu.nome; salvarEu(); }
    tela('mesa');

    const ids = S.eu.cartelas.map(c => c.id).join(',');
    if (ids !== cartelasDe) { cartelasDe = ids; montarCartelas(); }
    // Rodada nova (ou acabou de entrar): tudo o que já saiu aparece de uma vez, sem globinho.
    // Chegou mais de uma bola de uma vez: o celular ficou fora (tela apagada, por exemplo) sem a ligação avisar.
    if (antes?.rodada === S.rodada && S.fase === 'jogo' && S.bolas.length - mostradas > 1 && !giro) voltando = true;
    if (antes?.rodada !== S.rodada || S.fase === 'sala' || S.bolas.length < mostradas || voltando) { pararGiro(); mostradas = S.bolas.length; }
    if (voltando) chegando(antes?.rodada === S.rodada ? S.bolas.length - viAte : 0);

    if (S.fase === 'sala') {
      mostrarEspera('Esperando o PC começar a rodada');
      $('faixa').hidden = true;
    } else {
      esconder($('espera'), true); esconder($('placa'), false);
      const nova = S.bolas.length > mostradas;
      if (!nova) placa(false);
      else if (calmo.matches || document.hidden) soltar();
      else if (giro && giroMesa) soltar(); // o globo do PC já girou com o daqui: a bola cai agora
      else if (!giro) girarGlobinho(700, false); // chegou sem aviso: um giro curto e a bola sai
      // A festa sai da frente sozinha quando a rodada continua (depois da quina, ou de uma cartela cheia quando vale mais de uma).
      if (S.fase === 'jogo' && !$('festa-cel').hidden) {
        if (nova) $('festa-cel').hidden = true;
        else if (!S.conf && !fechaFesta) fechaFesta = setTimeout(() => { fechaFesta = 0; if (S?.fase === 'jogo') $('festa-cel').hidden = true; }, 2500);
      }
    }
    if (gritando && (S.conf?.minha || Date.now() - gritando > 4000)) gritando = 0;
    if (!pinta) pintar(); // com bola caindo agora, as cartelas pintam logo depois (ver soltar)
    faixa();
    festejar();
  }

  function mostrarEspera(texto) {
    $('placa').hidden = true; $('espera').hidden = false;
    $('espera-texto').textContent = texto;
    $('espera-regras').textContent = S?.regras ? Bingo.regrasTexto(S.regras) : '';
    $('na-mesa').innerHTML = (S?.gente || []).map(g => `<li class="${g.online ? '' : 'fora'}" style="--c:${g.cor}"><i></i>${esc(g.nome)} <small>${g.tipo === 'robo' ? 'computador · ' : g.tipo === 'pc' && g.nome !== 'PC da mesa' ? 'no PC · ' : ''}${e(g.n, 'cartela', 'cartelas')}</small></li>`).join('');
    $('resumo-mesa').textContent = S?.gente?.length ? resumoMesa(S.gente) : '';
    $('rodape').hidden = true;
  }

  const bolaHtml = n => `<div class="bola" style="--c:${Bingo.cor(n, S.modo)}"><span>${S.modo === 75 ? `<small>${Bingo.letra(n, 75)}</small>` : ''}${n}</span></div>`;

  // Voltou: as bolas que saíram enquanto estava fora entram nas marcas (no automático elas já entram sozinhas).
  // Depois disso vale conferir: se a cartela fechou, o celular chama e é só gritar.
  function chegando(perdidas) {
    voltando = false;
    if (S.fase !== 'jogo') return;
    const s = new Set(S.bolas);
    let novas = 0;
    if (!sozinho) {
      for (const c of S.eu.cartelas) {
        const ms = new Set(marcas.m[c.id] || []);
        for (const n of c.nums) if (n && s.has(n) && !ms.has(n)) { ms.add(n); novas++; }
        marcas.m[c.id] = [...ms];
      }
      guarda.gravar('marcas', marcas);
    }
    if (perdidas > 0) aviso(`Você voltou! Saíram ${e(perdidas, 'bola', 'bolas')} enquanto estava fora, e já estão marcadas.`);
    else if (novas) aviso('Os números que já saíram foram marcados nas suas cartelas.');
  }

  // Troca o conteúdo (e a classe) só quando mudou: refazer igual custa um recálculo da página à toa.
  function trocar(el, html, cls) {
    if (el.innerHTML !== html) el.innerHTML = html;
    if (cls !== undefined && el.className !== cls) el.className = cls;
  }

  // ---------- o globinho ----------
  // Gira junto com o globo do PC (a mesa avisa quando começa) e a bola nova sai dele. Até sair, ela não aparece nem marca.
  const BOLINHAS = [[38, 69, '#2d7be0'], [50, 71, '#e5484d'], [62, 68, '#8e4ec6'], [44, 61, '#1f9d5c'], [56, 61, '#ec7f00'], [33, 60, '#ffc21a'], [67, 59, '#0f9fb3'], [50, 53, '#d6409f']];
  // Em camadas, cada uma animada só com transformações (a placa de vídeo faz sozinha): o giro não engasga quando a página está ocupada.
  const GLOBINHO = `<div class="globinho" aria-hidden="true"><svg class="g-base" viewBox="0 0 100 100"><path class="pe" d="M36 68 26 92M64 68l10 24"/><rect class="base" x="16" y="89" width="68" height="8" rx="4"/><circle class="fundo" cx="50" cy="44" r="33"/></svg><div class="g-bolas">${BOLINHAS.map(([x, y, c], i) => `<i style="left:${x}%;top:${y}%;--c:${c};--x:${((i % 3) - 1) * 8}px;--y:${-13 - ((i * 7) % 18)}px;--d:${-i * 0.07}s"></i>`).join('')}</div><svg class="g-raios" viewBox="0 0 100 100"><path d="M50 11v66M17 44h66M26.7 20.7l46.6 46.6M73.3 20.7 26.7 67.3"/><circle cx="50" cy="44" r="20"/></svg><svg class="g-aro" viewBox="0 0 100 100"><circle class="aro" cx="50" cy="44" r="33"/><circle class="miolo" cx="50" cy="44" r="4.5"/></svg></div>`;
  // O globinho de verdade é o mesmo globo 3D da mesa, só o globo, com as bolas que ainda não saíram rolando dentro.
  // Carrega depois que a página abriu (o desenho é pesado para baixar junto); até lá, e sem WebGL, fica o desenhado.
  let g3 = null, tela3 = null;
  function carregar3D() {
    if (calmo.matches) return;
    const teste = document.createElement('canvas');
    if (!teste.getContext('webgl2') && !teste.getContext('webgl')) return;
    const script = (src, ok) => { const s = document.createElement('script'); s.src = src; s.onload = ok; document.head.append(s); };
    script('../xadrez/lib/three.min.js', () => script('globo3d.js', () => {
      const t = document.createElement('canvas');
      t.className = 'globo3d';
      t.setAttribute('aria-hidden', 'true');
      g3 = window.Globo3D?.criar(t, { compacto: true, cor: n => Bingo.cor(n, S?.modo || 75), letra: n => (S?.modo === 75 ? Bingo.letra(n, 75) : ''), todos: restantes, calmo: () => calmo.matches, visivel: () => t.isConnected });
      if (!g3) return;
      tela3 = t;
      encher3D();
      // Antes da primeira bola, o globinho parado já passa a ser o 3D.
      const v = $('bola-vez');
      if (v.querySelector('.globinho')) { v.replaceChildren(tela3); if (giro) g3.girar(1200); }
    }));
  }
  const restantes = () => (S && S.fase !== 'sala' ? Bingo.faixa(1, S.modo).filter(n => !S.bolas.slice(0, mostradas).includes(n)) : S ? Bingo.faixa(1, S.modo) : []);
  const encher3D = () => g3?.encher(restantes());
  addEventListener('load', () => setTimeout(carregar3D, 600), { once: true });

  let mostradas = 0, giro = 0, giroMesa = false;
  function girarGlobinho(ms, daMesa) {
    let dur = ms;
    clearTimeout(giro);
    giroMesa = daMesa;
    const v = $('bola-vez');
    if (tela3) {
      if (tela3.parentNode !== v) v.replaceChildren(tela3);
      v.dataset.n = 'g';
      dur = Math.min(ms, g3.girar() || ms);
    } else {
      if (!v.querySelector('.globinho')) { v.innerHTML = GLOBINHO; v.dataset.n = 'g'; }
      v.firstElementChild.classList.add('girando');
    }
    som('chocalho', Math.min(tela3 ? 2.6 : 1.4, dur / 1000));
    // Vindo da mesa, a bola chega quando cair lá; se não vier (alguém gritou), o globinho para sozinho.
    giro = setTimeout(soltar, ms);
  }
  let pinta = 0;
  function pararGiro() { clearTimeout(giro); giro = 0; giroMesa = false; g3?.parar(); }
  // A bola sai do globinho: aparece, toca, é cantada e marca nas cartelas.
  function soltar() {
    pararGiro();
    if (!S || S.fase === 'sala') return;
    const nova = S.bolas.length > mostradas;
    mostradas = S.bolas.length;
    placa(nova);
    // A bola aparece primeiro; os carimbos vêm um instante depois, para os dois não disputarem o mesmo quadro.
    if (nova && !calmo.matches) { som('bola'); cantar(S.bolas.at(-1)); clearTimeout(pinta); pinta = setTimeout(() => { pinta = 0; pintar(); }, 160); }
    else { if (nova) { som('bola'); cantar(S.bolas.at(-1)); } pintar(); }
  }

  function placa(nova) {
    const b = S.bolas.slice(0, mostradas), ult = b.at(-1);
    const v = $('bola-vez');
    encher3D();
    if (!giro && (nova || v.dataset.n !== String(ult ?? ''))) {
      if (ult || !tela3) v.innerHTML = ult ? bolaHtml(ult) : GLOBINHO;
      else v.replaceChildren(tela3);
      v.dataset.n = ult ?? '';
      if (nova && ult && !calmo.matches) $('bola-vez').firstElementChild.animate([{ translate: '0 20px', scale: 0.25, rotate: '-170deg', opacity: 0.3 }, { translate: '0 -8px', scale: 1.1, rotate: '8deg', opacity: 1, offset: 0.65 }, { translate: '0 0', scale: 1, rotate: '0deg' }], { duration: 560, easing: 'cubic-bezier(.3,.7,.3,1)' });
    }
    Bingo.ultimas($('ultimas'), b.slice(-6, -1).reverse(), bolaHtml);
    const p = Bingo.PREMIOS[S.etapa];
    const ordem = S.etapa && S.regras?.cheias !== 1 ? ` <small>${S.feitas + 1}º prêmio</small>` : '';
    trocar($('valendo'), S.fase === 'fim' ? 'Fim da rodada' : S.pausado ? 'Sorteio <b>pausado</b>' : `Valendo <b>${p.nome}</b>${ordem}`, 'valendo' + (S.etapa ? ' cheia' : '') + (S.pausado || S.fase === 'fim' ? ' parado' : ''));
    trocar($('conta'), b.length ? `${e(b.length, 'bola', 'bolas')} de ${S.modo}` : 'A primeira bola já vem');
  }

  // ---------- as cartelas ----------
  const saiu = () => new Set((S?.bolas || []).slice(0, mostradas));
  const marcadasDe = c => {
    if (S.fase === 'sala') return new Set();
    const s = saiu();
    return new Set(sozinho ? c.nums.filter(n => n && s.has(n)) : (marcas.m[c.id] || []).filter(n => s.has(n)));
  };
  const etapaDoGrito = () => (S.conf ? S.conf.etapa : S.etapa);
  // Quando vale mais de uma cartela cheia, a cartela que já ganhou fica de fora; as outras seguem valendo.
  const ganhas = () => new Set(S?.eu.ganhas || []);
  const valendo = () => { const g = etapaDoGrito() ? ganhas() : new Set(); return S.eu.cartelas.filter(c => !g.has(c.id)); };
  // As casas que acendem: a linha que eu fechei (na conferência ou já premiada).
  function acesasDe(c) {
    if (S.conf?.minha?.cartela === c.id) return S.conf.minha.linha;
    for (const p of [S.eu.premios[1], S.eu.premios[0]]) if (p?.cartela === c.id) return p.linha;
    return [];
  }
  function montarCartelas() {
    const v = $('cartelas');
    v.classList.toggle('muitas', S.eu.cartelas.length > 1);
    v.classList.toggle('tres', S.eu.cartelas.length > 2);
    v.dataset.modo = S.modo;
    v.innerHTML = S.eu.cartelas.map(c => `<div class="uma"><span class="falta" hidden></span>${Bingo.desenhar(c, { toca: true, dono: S.eu.nome })}</div>`).join('');
    // Antes da primeira bola, o navegador já deixa prontos a bola que pula, o globinho, os carimbos e os brilhos.
    const n = S.modo === 75 ? 7 : 12;
    Bingo.aquecer(S.modo, `<div class="bola-vez">${bolaHtml(n)}</div><div class="bola-vez">${GLOBINHO.replace('class="globinho"', 'class="globinho girando"')}</div><ol class="ultimas"><li class="nova">${bolaHtml(n + 20)}</li></ol><div class="faixa-aviso quente">Bingo!</div><button class="gritar pronto" tabindex="-1">Bingo!</button>`);
  }
  // Atualiza as marcas sem redesenhar a cartela: assim só o carimbo novo anima. Cada cartela mostra quanto falta.
  function pintar() {
    if (!S) return;
    const viva = S.fase === 'jogo', s = saiu(), ult = mostradas ? S.bolas[mostradas - 1] : 0, et = etapaDoGrito();
    $('cartelas').classList.toggle('previa', S.fase === 'sala');
    for (const c of S.eu.cartelas) {
      const el = $('cartelas').querySelector(`.cartela[data-id="${c.id}"]`);
      if (el) Bingo.pintar(el, c, marcadasDe(c), { saiu: s, ult, viva, et, acesas: acesasDe(c), ganhou: ganhas().has(c.id) });
    }
    pintarGrito();
  }
  function pintarGrito() {
    const b = $('b-gritar');
    const fora = !S || S.fase !== 'jogo';
    if ($('rodape').hidden !== fora) $('rodape').hidden = fora;
    if (fora) return;
    const et = etapaDoGrito(), pronto = valendo().some(c => Bingo.fechou(c, marcadasDe(c), et));
    b.classList.toggle('cheia', et === 1);
    b.classList.toggle('pronto', pronto && !S.conf?.minha);
    const [desliga, texto] = S.conf?.minha ? [true, 'Conferindo...'] : gritando ? [true, 'Gritando...'] : S.eu.espera > 0 ? [true, `Espere ${e(S.eu.espera, 'bola', 'bolas')}`] : [false, Bingo.PREMIOS[et].grito];
    if (b.disabled !== desliga) b.disabled = desliga;
    if (b.textContent !== texto) b.textContent = texto;
    $('i-sozinho').checked = sozinho;
    // Fechou uma cartela: o celular chama (uma vez por prêmio), para ninguém deixar passar.
    if (pronto && !S.conf?.minha && !gritando && !jaVi('pronto' + et)) { vi('pronto' + et); vibrar([90, 50, 90]); som('pronto'); aviso(`Fechou! Aperte “${Bingo.PREMIOS[et].grito}”`); }
  }

  let avisouToque = 0;
  $('cartelas').addEventListener('click', ev => {
    const b = ev.target.closest('button.n');
    if (!b || !S) return;
    acordarSom(); pedirTela();
    const n = +b.dataset.n, id = b.closest('.cartela').dataset.id;
    if (S.fase === 'sala') { aviso('A rodada ainda não começou. Quando o PC sortear, é só marcar.'); return; }
    if (S.fase === 'fim') return;
    if (sozinho) { if (Date.now() - avisouToque > 4000) { avisouToque = Date.now(); aviso('As marcas estão no automático. Desligue “Marcar sozinho” para marcar com o dedo.'); } return; }
    if (!saiu().has(n)) {
      vibrar(40);
      if (!calmo.matches) b.animate([{ translate: '0 0' }, { translate: '-5px 0' }, { translate: '5px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 280 });
      if (Date.now() - avisouToque > 2500) { avisouToque = Date.now(); aviso(`O ${n} ainda não saiu.`, 'erro'); }
      return;
    }
    const ms = (marcas.m[id] ??= []), k = ms.indexOf(n);
    if (k >= 0) ms.splice(k, 1); else { ms.push(n); vibrar(12); som('marca'); }
    guarda.gravar('marcas', marcas);
    pintar();
  });
  $('i-sozinho').addEventListener('change', ev => {
    sozinho = ev.target.checked; guarda.gravar('sozinho', sozinho);
    // Desligando, as marcas automáticas ficam como marcas do dedo: ninguém perde o que já tinha.
    if (!sozinho && S) { const s = saiu(); for (const c of S.eu.cartelas) marcas.m[c.id] = c.nums.filter(n => n && s.has(n)); guarda.gravar('marcas', marcas); }
    pintar();
  });

  $('b-gritar').addEventListener('click', async () => {
    if (!S || S.fase !== 'jogo') return;
    acordarSom();
    const et = etapaDoGrito(), s = saiu(), valem = valendo();
    if (!valem.length) { aviso('Todas as suas cartelas já ganharam nesta rodada!'); return; }
    // Ainda não fechou: o celular só diz quanto falta, sem castigo. Fechou mas faltou marcar algum número: marca e grita.
    if (!valem.some(c => Bingo.fechou(c, marcadasDe(c), et))) {
      const c = valem.find(x => Bingo.fechou(x, new Set(x.nums.filter(n => n && s.has(n))), et));
      if (!c) {
        vibrar(40);
        aviso(`Ainda não fechou: ${Bingo.faltaTexto(Math.min(...valem.map(x => Bingo.falta(x, s)[et ? 'cheia' : 'quina'])))} na sua melhor cartela.`);
        return;
      }
      marcas.m[c.id] = c.nums.filter(n => n && s.has(n)); guarda.gravar('marcas', marcas);
      if (!jaVi('pronto' + et)) vi('pronto' + et); // já está gritando: não precisa chamar
      pintar();
    }
    const m = {};
    for (const c of S.eu.cartelas) m[c.id] = [...marcadasDe(c)];
    gritando = Date.now(); pintarGrito();
    vibrar(30);
    const ok = await mandar({ t: 'grito', marcas: m, etapa: et });
    if (!ok) { gritando = 0; aviso('Não consegui falar com a mesa. Confira o Wi-Fi e grite de novo.', 'erro'); }
    setTimeout(() => { if (gritando && Date.now() - gritando >= 4000) { gritando = 0; pintarGrito(); } }, 4100);
    pintarGrito();
  });

  // ---------- faixa: quem gritou, quem ganhou ----------
  function faixa() {
    const f = $('faixa');
    let t = '', tipo = '';
    if (S.fase === 'jogo' && S.conf && !S.conf.minha) {
      t = `<b>${esc(juntar(S.conf.nomes))}</b> gritou ${Bingo.PREMIOS[S.conf.etapa].grito.replace('!', '')}! Conferindo... Fechou também? Grite agora!`;
      tipo = 'quente';
    } else if (S.fase === 'jogo' && S.etapa === 1 && S.feitas > 0 && !S.conf) {
      t = `Bingo de <b>${esc(juntar(S.ultimos || []))}</b>! Agora vale o ${S.feitas + 1}º prêmio de cartela cheia.`;
    } else if (S.fase === 'jogo' && S.etapa === 1 && S.ganhadores[0].length && !S.conf) {
      t = `Quina de <b>${esc(juntar(S.ganhadores[0]))}</b>. Agora vale a cartela cheia!`;
    } else if (S.fase === 'fim') {
      t = S.ganhadores[1].length ? `Bingo de <b>${esc(juntar([...new Set(S.ganhadores[1])]))}</b>! Esperando a próxima rodada.` : 'Fim da rodada. Esperando a próxima.';
    }
    if (f.hidden !== !t) f.hidden = !t;
    trocar(f, t, 'faixa-aviso ' + tipo);
  }

  // As comemorações, uma vez por prêmio: a minha (tela cheia, confete) e a dos outros (um aviso).
  function festejar() {
    const chave = (et, ordem) => 'conf' + et + '.' + (et ? ordem : 1);
    if (S.conf) {
      const ordem = S.conf.etapa ? (S.feitas || 0) + 1 : 1, k = chave(S.conf.etapa, ordem);
      if (S.conf.minha && !jaVi(k + 'eu')) { vi(k + 'eu'); vi(k); minhaFesta(S.conf.etapa, S.conf.minha, ordem); }
      else if (!S.conf.minha && !jaVi(k)) { vi(k); vibrar([60, 40, 60]); som('outro'); }
    }
    for (const et of [0, 1]) {
      const meu = S.eu.premios[et], ordem = meu?.ordem || 1;
      if (meu && !jaVi(chave(et, ordem) + 'eu')) { vi(chave(et, ordem) + 'eu'); minhaFesta(et, meu, ordem); }
    }
    if (S.fase === 'fim' && !jaVi('fim')) {
      vi('fim');
      if (!S.eu.premios[1]) {
        const q = [...new Set(S.ganhadores[1])];
        $('festa-titulo').innerHTML = titulo(q.length ? 'Bingo!' : 'Fim!');
        $('festa-quem').textContent = q.length ? `${juntar(q)} ${q.length > 1 ? 'fecharam' : 'fechou'} a cartela.` : 'As bolas acabaram.';
        $('festa-cartela').innerHTML = '';
        $('festa-nota').textContent = S.eu.premios[0] ? 'A quina foi sua! Na próxima, a cartela cheia vem.' : 'Não foi dessa vez. Na próxima rodada a sorte muda!';
        $('festa-cel').classList.remove('minha');
        $('festa-cel').hidden = false;
        festaDe = 1;
      }
    }
  }
  const CORES_TITULO = ['#ff6b6b', '#ffc21a', '#5fd0ff', '#7ee08a', '#ff7ab8', '#b98cff'];
  const titulo = texto => [...texto.toUpperCase()].map((l, i) => `<span style="color:${CORES_TITULO[i % CORES_TITULO.length]};animation-delay:${i * 70}ms">${l}</span>`).join('');
  function minhaFesta(etapa, q, ordem = 1) {
    const c = S.eu.cartelas.find(x => x.id === q.cartela);
    $('festa-titulo').innerHTML = titulo(Bingo.PREMIOS[etapa].grito);
    $('festa-quem').textContent = etapa ? 'Você fechou a cartela!' : 'Você fez a quina!';
    $('festa-cartela').innerHTML = c ? `<div style="--cor-jogador:${S.eu.cor}">${Bingo.desenhar(c, { marc: saiu(), acesas: q.linha, toca: false, dono: S.eu.nome })}</div>` : '';
    $('festa-nota').textContent = S.conf?.minha && S.conf.nomes.length > 1 ? `Mais gente fechou na mesma bola: ${juntar(S.conf.nomes)}. Dividem o prêmio!` : etapa ? (S.regras && (!S.regras.cheias || ordem < S.regras.cheias) ? 'Que sorte! E a rodada continua: as suas outras cartelas ainda valem.' : 'Que sorte! A rodada é sua.') : 'Agora vale a cartela cheia: continue marcando!';
    $('festa-cel').classList.add('minha');
    $('festa-cel').hidden = false;
    festaDe = etapa;
    vibrar([120, 60, 120, 60, 240]); som('ganhei'); confete(etapa ? 220 : 120);
  }
  $('b-festa').onclick = () => { $('festa-cel').hidden = true; };

  // ---------- avisos e confete ----------
  function aviso(texto, tipo = 'ok') {
    const d = document.createElement('div');
    d.className = tipo; d.textContent = texto;
    $('avisos').append(d);
    while ($('avisos').children.length > 2) $('avisos').firstElementChild.remove();
    setTimeout(() => { d.classList.add('sai'); setTimeout(() => d.remove(), 400); }, 3200);
  }
  function confete(qtd) {
    if (calmo.matches) return;
    const cv = $('confete'), g = cv.getContext('2d'), cores = ['#e5484d', '#ffc21a', '#2d7be0', '#1f9d5c', '#ec7f00', '#d6409f', '#ffffff'];
    const dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; g.scale(dpr, dpr);
    const ps = Array.from({ length: qtd }, (_, i) => ({ x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 12, vy: -6 - Math.random() * 10, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, c: cores[i % cores.length], w: 6 + Math.random() * 6 }));
    const inicio = performance.now();
    const quadro = t => {
      g.clearRect(0, 0, innerWidth, innerHeight);
      if (t - inicio > 3800) return;
      for (const p of ps) {
        p.vy += 0.28; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.w / 3, p.w, p.w * 0.66); g.restore();
      }
      requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
  }

  // ---------- a tela ligada ----------
  // Pelo Wi-Fi de casa a página não é "segura" (é http), e aí o celular não deixa pedir a tela ligada: fica só a dica.
  let trava = null;
  async function pedirTela() {
    if (!('wakeLock' in navigator) || trava) return;
    try { trava = await navigator.wakeLock.request('screen'); $('dica-tela').hidden = true; trava.addEventListener('release', () => { trava = null; }); } catch { /* fica a dica */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    pedirTela();
    // Voltando de outro app, a ligação pode ter caído sem aviso: a mesa manda o estado de novo quando dizemos oi.
    if (ligado) dizerOi();
  });

  // ---------- quem está na mesa ----------
  // Só nomes e quantas cartelas cada um tem: a cartela de cada um fica com ele.
  function resumoMesa(gente) {
    const pessoas = gente.filter(g => g.tipo !== 'robo').length, robos = gente.length - pessoas, cartelas = gente.reduce((s, g) => s + (g.n || 0), 0);
    return `${e(pessoas, 'pessoa', 'pessoas')}${robos ? ` e ${robos} do computador` : ''} · ${e(cartelas, 'cartela', 'cartelas')}`;
  }
  function pintarGente() {
    const gente = S?.gente || [];
    trocar($('chip-n'), String(gente.length));
    if (!$('d-gente').open) return;
    $('gente-resumo').textContent = gente.length ? resumoMesa(gente) : 'Ninguém na mesa ainda.';
    const onde = g => (g.tipo === 'robo' ? 'computador' : g.tipo === 'pc' ? 'joga na tela do globo' : g.online ? 'no celular' : 'saiu do ar');
    trocar($('gente-lista'), gente.map(g => `<li class="${g.eu ? 'sou-eu' : ''}${g.online ? '' : ' fora'}" style="--c:${g.cor}"><i></i><b>${esc(g.nome)}${g.eu ? ' <em>(você)</em>' : ''}</b><small>${onde(g)}</small><span class="qtd">${e(g.n, 'cartela', 'cartelas')}</span></li>`).join(''));
    $('gente-nota').textContent = `Quem comanda a mesa é a tela do globo, que abriu a sala ${codigo}: ela sorteia, canta e confere.`;
  }
  $('chip-sala').onclick = () => { if (!S?.gente) return; $('d-gente').showModal(); pintarGente(); };
  $('d-gente').addEventListener('click', ev => { if (ev.target === $('d-gente')) $('d-gente').close(); });

  // ---------- eu na mesa ----------
  $('b-eu').onclick = () => {
    $('e-nome').value = EU.nome;
    $('e-voz').checked = voz;
    montarQuantas('e-quer', EU.quer || 1);
    $('e-quer-campo').querySelector('legend').textContent = S?.fase === 'jogo' ? 'Cartelas na próxima rodada' : 'Quantas cartelas?';
    $('d-eu').showModal();
  };
  $('d-eu').addEventListener('close', () => {
    const v = $('d-eu').returnValue;
    if (v === 'sair') {
      mandar({ t: 'sair' });
      EU.nome = ''; salvarEu();
      marcas = { rodada: null, m: {} }; guarda.gravar('marcas', marcas);
      mostrarEntrar();
      return;
    }
    if (v !== 'salvar') return;
    const nome = $('e-nome').value.replace(/\s+/g, ' ').trim().slice(0, 18), quer = lerQuantas('e-quer');
    if (nome && (nome !== EU.nome || quer !== EU.quer)) {
      EU.nome = nome; EU.quer = quer; salvarEu(); dizerOi();
      if (S?.fase === 'jogo' && quer !== S.eu.cartelas.length) aviso(`Na próxima rodada você joga com ${e(quer, 'cartela', 'cartelas')}.`);
    }
  });
  $('e-voz').addEventListener('change', ev => { voz = ev.target.checked; guarda.gravar('voz', voz); acordarSom(); if (!voz) speechSynthesis?.cancel(); });
  $('d-eu').addEventListener('click', ev => { if (ev.target === $('d-eu')) $('d-eu').close(); });

  // ---------- começo ----------
  if (codigo && EU.nome) conectar();
  else mostrarEntrar();
  document.addEventListener('pointerdown', () => { acordarSom(); pedirTela(); }, { once: true });
}
