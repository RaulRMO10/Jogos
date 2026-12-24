// A mesa do Bingo, no PC: abre a sala, sorteia as bolas, confere quem gritou e avisa os celulares.
// Quem decide tudo é esta página; os celulares só mostram a cartela e mandam o grito.
{
  const $ = id => document.getElementById(id);
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const guarda = {
    ler(k, padrao) { try { return JSON.parse(localStorage.getItem('bingo.' + k)) ?? padrao; } catch { return padrao; } },
    gravar(k, v) { try { localStorage.setItem('bingo.' + k, JSON.stringify(v)); } catch { /* sem espaço: segue sem guardar */ } },
  };

  const CORES = ['#e5484d', '#2d7be0', '#1f9d5c', '#ec7f00', '#8e4ec6', '#d6409f', '#0f9fb3', '#c2410c', '#7a8a12', '#5b5bd6', '#b3261e', '#0e7a5f', '#a16207', '#be185d'];
  // Os jogadores do computador: nome e o tempo que levam para perceber que fecharam (em segundos).
  const ROBOS = [['Vó Cida', 2.6], ['Seu Juca', 1.5], ['Tia Lena', 2.1], ['Dudu', 1.0], ['Dona Marlene', 3.1], ['Zeca', 1.8], ['Rosinha', 2.3], ['Professor Vavá', 1.2]];
  const RITMOS = [[0, 'Eu sorteio'], [5, 'A cada 5 s'], [8, 'A cada 8 s'], [12, 'A cada 12 s']];
  const MAX_CARTELAS = 6; // por pessoa, no celular e neste PC
  const MAX_CEL = 60; // celulares por mesa (o mesmo teto do servidor): o Bingo aguenta muita gente, o teto só protege o servidor
  const JANELA = 6000; // depois do primeiro grito, quanto tempo os outros ainda podem gritar a mesma bola
  const ICONE_ROBO = '<svg viewBox="0 0 24 24"><path d="M11 2h2v3h4a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h4zM8.5 10a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm7 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM9 15.5h6v1.5H9zM1 10h2v5H1zm20 0h2v5h-2z"/></svg>';
  const ICONE_PC = '<svg viewBox="0 0 24 24"><path d="M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v9h16V6z"/></svg>';

  const PADRAO = { v: 1, codigo: '', chave: '', modo: 75, ritmo: 8, bots: 2, noPC: 0, voz: true, som: true, pcAuto: true, quina: true, cheias: 1, fase: 'sala', jogadores: {}, rodada: null, placar: {} };
  let M = { ...PADRAO, ...guarda.ler('mesa', {}) };
  if (M.v !== 1) M = { ...PADRAO };
  const salvar = () => guarda.gravar('mesa', M);

  let conexao = null, escuta = null, enderecos = [], nuvem = false, timer = 0, animando = false, pausado = false, reabrindo = 0;
  const nestePC = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  // ---------- jogadores ----------
  const lista = () => Object.values(M.jogadores).sort((a, b) => ({ pc: 0, cel: 1, robo: 2 }[a.tipo] - { pc: 0, cel: 1, robo: 2 }[b.tipo]) || (a.entrou || 0) - (b.entrou || 0));
  const celulares = () => lista().filter(j => j.tipo === 'cel');
  const humanos = () => lista().filter(j => j.tipo !== 'robo');
  const nomeDe = id => M.jogadores[id]?.nome || 'Alguém';
  const corLivre = () => { const usadas = new Set(Object.values(M.jogadores).map(j => j.cor)); return CORES.find(c => !usadas.has(c)) || CORES[Bingo.sorte(CORES.length)]; };
  const dar = j => { j.cartelas = Array.from({ length: j.quer }, () => Bingo.cartela(M.modo)); j.marcas = {}; };
  const e = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
  const juntar = xs => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} e ${xs.at(-1)}`);

  // Os do computador e as cartelas deste PC seguem os ajustes da mesa.
  function sincronizar() {
    ROBOS.forEach(([nome, reacao], k) => {
      const id = 'robo' + k;
      if (k < M.bots) { if (!M.jogadores[id]) { M.jogadores[id] = { id, nome, tipo: 'robo', cor: corLivre(), quer: 1 + (k % 2), reacao, online: true }; dar(M.jogadores[id]); } }
      else delete M.jogadores[id];
    });
    if (M.noPC > 0) {
      const j = (M.jogadores.pc ??= { id: 'pc', nome: 'Você', tipo: 'pc', cor: corLivre(), quer: M.noPC, online: true });
      if (j.quer !== M.noPC || !j.cartelas) { j.quer = M.noPC; dar(j); }
    } else delete M.jogadores.pc;
  }

  // As regras da rodada (ou as escolhidas para a próxima) e as cartelas de alguém que já levaram uma cartela cheia.
  const regrasDa = r => r?.regras || { quina: M.quina, cheias: M.cheias };
  const ganhas = (r, id) => new Set((r?.ganhadores[1] || []).filter(q => q.id === id).map(q => q.cartela));

  // Quantos números faltam para o prêmio que está valendo (a melhor cartela do jogador).
  function falta(j) {
    const r = M.rodada;
    if (!r) return 99;
    const saiu = new Set(r.bolas), k = r.etapa ? 'cheia' : 'quina', g = r.etapa ? ganhas(r, j.id) : new Set();
    return Math.min(...j.cartelas.filter(c => !g.has(c.id)).map(c => Bingo.falta(c, saiu)[k]));
  }

  // ---------- a sala na rede ----------
  // Na internet o convite é o próprio endereço do site; no PC de casa, o endereço do PC na rede.
  const urlEntrada = (x = enderecos[0]) => (nuvem ? `${location.origin}/e/${M.codigo}` : x ? `http://${x.ip}:${x.porta}/e/${M.codigo}` : '');
  const enderecosVisiveis = () => (nuvem ? [urlEntrada()] : enderecos.slice(0, 2).map(x => urlEntrada(x)));
  async function abrirSala() {
    try {
      const r = await Sala.abrir({ ...(M.codigo ? { codigo: M.codigo, chave: M.chave } : {}), entrada: '/bingo/cartela.html' });
      M.codigo = r.codigo; M.chave = r.chave; enderecos = r.enderecos; nuvem = !!r.nuvem; salvar();
      conexao = Sala.mesa(M.codigo, M.chave);
      escuta?.fechar();
      escuta = conexao.ouvir(recado, estado => {
        // A conexão caiu: se o servidor reiniciou, a sala sumiu com ele. Abre de novo com o mesmo código e os celulares voltam sozinhos.
        if (estado !== 'caiu' || reabrindo) return;
        reabrindo = setTimeout(async () => {
          try { await Sala.abrir({ codigo: M.codigo, chave: M.chave, entrada: '/bingo/cartela.html' }); } catch { /* o servidor ainda não voltou */ }
          reabrindo = 0;
        }, 2000);
      });
      mostrarConvite();
    } catch (motivo) {
      semRede(motivo === 'cheio' ? 'O servidor está com muitas mesas abertas agora. Tente de novo daqui a pouco; enquanto isso, dá para jogar só neste aparelho.'
        : !nestePC ? 'Neste endereço não dá para abrir uma mesa com celulares. Daqui dá para jogar só neste aparelho, com os jogadores do computador.'
        : motivo === 'servidor-antigo' ? 'Os jogos estão abertos por uma versão antiga do servidor. Feche todas as janelas dos jogos e abra de novo pelo ícone Meus Jogos.'
        : 'Para os celulares entrarem, abra os jogos pelo ícone Meus Jogos neste PC. Daqui dá para jogar só neste computador, com os jogadores do computador.');
    }
  }
  function semRede(texto) {
    $('convite').classList.add('sem-rede');
    $('convite').querySelector('h2').textContent = 'Só neste PC';
    $('convite').querySelector('.sub').textContent = texto;
    $('endereco').textContent = ''; $('socorro').hidden = true; $('convite-botoes').hidden = true;
    if (!M.noPC) { M.noPC = 1; sincronizar(); salvar(); montarAjustes(); renderSala(); }
  }
  function mostrarConvite() {
    $('sala-info').hidden = false;
    $('codigo').textContent = M.codigo;
    if (!nuvem && !enderecos.length) { semRede('Este PC não está ligado a uma rede. Conecte o Wi-Fi (o mesmo dos celulares) e abra o Bingo de novo.'); return; }
    $('qr').innerHTML = QR.svg(urlEntrada(), { cor: '#2b1752' });
    $('endereco').innerHTML = enderecosVisiveis().map(esc).join('<br>');
    if (nuvem) {
      // Pela internet: dá para mandar o link no grupo da família, e cada um entra de onde estiver.
      $('convite').querySelector('h2').textContent = 'Chame a turma';
      $('convite').querySelector('.sub').innerHTML = `Mande o link ou o código <b>${M.codigo}</b>. Dá para entrar de qualquer lugar, no Wi-Fi ou nos dados móveis. Quem está aqui do lado aponta a câmera para o código.`;
      $('socorro').hidden = true;
      $('convite-botoes').hidden = false;
      $('b-compartilhar').hidden = !navigator.share;
    }
  }

  function recado(m) {
    if (m.tipo === 'presentes') {
      for (const j of celulares()) j.online = m.ids.includes(j.id);
      m.ids.forEach(enviarPara);
      render();
    } else if (m.tipo === 'entrou') {
      const j = M.jogadores[m.id];
      if (j) {
        j.online = true; enviarPara(m.id); render(); espalharLogo();
        clearTimeout(quedas[m.id]); delete quedas[m.id];
        if (avisouQueda.delete(m.id) && M.fase === 'jogo') aviso(`${j.nome} voltou para a mesa`);
      }
    } else if (m.tipo === 'saiu') {
      const j = M.jogadores[m.id];
      if (j) {
        j.online = false; render(); espalharLogo();
        // Offline no meio da rodada, ela não ganha (o grito não chega); quando voltar, as cartelas voltam marcadas.
        // Uma piscada na conexão não vira aviso: só depois de uns segundos fora.
        clearTimeout(quedas[m.id]);
        quedas[m.id] = setTimeout(() => {
          delete quedas[m.id];
          if (M.jogadores[m.id] && !M.jogadores[m.id].online && M.fase === 'jogo') { avisouQueda.add(m.id); aviso(`${j.nome} ficou offline: não ganha até voltar`); }
        }, 4000);
      }
    } else if (m.tipo === 'msg') tratar(m.de, m.msg || {});
  }
  const quedas = {}, avisouQueda = new Set();

  function tratar(id, msg) {
    if (msg.t === 'oi') {
      const nome = String(msg.nome || '').replace(/\s+/g, ' ').trim().slice(0, 18) || 'Jogador', quer = Math.max(1, Math.min(MAX_CARTELAS, msg.quer | 0 || 1));
      let j = M.jogadores[id];
      if (!j && celulares().length >= MAX_CEL) { conexao?.mandar(id, { t: 'cheia', max: MAX_CEL }); return; }
      if (!j) {
        j = M.jogadores[id] = { id, nome, tipo: 'cel', cor: corLivre(), quer, online: true, entrou: Date.now() };
        dar(j); som('entrou'); aviso(`${nome} entrou na mesa`);
      } else {
        j.nome = nome; j.online = true;
        // Mudou o número de cartelas: vale já, se a rodada ainda não começou; senão, na próxima.
        if (quer !== j.quer) { j.quer = quer; if (M.fase === 'sala') dar(j); }
      }
      salvar(); render(); enviarPara(id); espalharLogo(); // os outros celulares veem quem chegou e com quantas cartelas
    } else if (msg.t === 'grito') gritou(id, msg.marcas || {}, Number.isInteger(msg.etapa) ? msg.etapa : null);
    else if (msg.t === 'sair' && M.jogadores[id]?.tipo === 'cel') { delete M.jogadores[id]; salvar(); render(); espalhar(); }
  }

  // O que cada celular vê: a própria cartela, as bolas e quem está na mesa.
  // No celular, o "Você" do PC vira "PC da mesa": para quem está no celular, "você" é ele mesmo.
  const nomeCel = id => (M.jogadores[id]?.tipo === 'pc' && M.jogadores[id].nome === 'Você' ? 'PC da mesa' : nomeDe(id));
  function visao(id) {
    const j = M.jogadores[id], r = M.rodada;
    return {
      t: 'estado', sala: M.codigo, modo: M.modo, fase: M.fase, rodada: r?.id || null, bolas: r?.bolas || [], etapa: r ? r.etapa : 0, pausado,
      regras: regrasDa(r), feitas: r?.feitas || 0, ultimos: r ? r.ganhadores[1].filter(q => q.ordem === r.feitas).map(q => nomeCel(q.id)) : [],
      conf: r?.conf ? { etapa: r.conf.etapa, nomes: r.conf.quem.map(q => nomeCel(q.id)), minha: r.conf.quem.find(q => q.id === id) || null } : null,
      ganhadores: r ? r.ganhadores.map(l => l.map(q => nomeCel(q.id))) : [[], []],
      eu: {
        nome: j.nome, cor: j.cor, cartelas: j.cartelas, espera: r ? Math.max(0, (j.espera || 0) - r.bolas.length) : 0,
        // Os prêmios que ele levou nesta rodada, com a cartela e a linha que fechou (para acender no celular).
        premios: r ? r.ganhadores.map(l => l.findLast(q => q.id === id) || null) : [null, null],
        // As cartelas que já levaram uma cartela cheia (quando vale mais de uma): não valem de novo.
        ganhas: r ? [...ganhas(r, id)] : [],
      },
      gente: lista().map(x => ({ nome: nomeCel(x.id), cor: x.cor, tipo: x.tipo, online: x.online, n: x.cartelas.length, eu: x.id === id || undefined })),
    };
  }
  const espalhar = () => conexao?.lote(celulares().filter(j => j.online).map(j => ({ para: j.id, msg: visao(j.id) })));
  // Quem entra, sai ou cai: avisa a mesa toda, juntando o que acontecer no mesmo quarto de segundo.
  let tEspalhar = 0;
  const espalharLogo = () => { clearTimeout(tEspalhar); tEspalhar = setTimeout(espalhar, 250); };
  function enviarPara(id) { if (conexao && M.jogadores[id]?.tipo === 'cel') conexao.mandar(id, visao(id)); }
  function avisar(id, texto, tipo = 'ok') {
    const j = M.jogadores[id];
    if (j?.tipo === 'cel') conexao?.mandar(id, { t: 'aviso', texto, tipo });
    else if (j?.tipo === 'pc') aviso(texto, tipo);
  }

  // ---------- som e voz ----------
  let audio;
  function som(tipo, valor = 0) {
    if (!M.som) return;
    try {
      audio ??= new AudioContext();
      const a = audio, t = a.currentTime;
      const tom = (f, q, d, tp = 'sine', v = 0.12) => { const o = a.createOscillator(), g = a.createGain(); o.type = tp; o.frequency.setValueAtTime(f, t + q); g.gain.setValueAtTime(v, t + q); g.gain.exponentialRampToValueAtTime(0.001, t + q + d); o.connect(g).connect(a.destination); o.start(t + q); o.stop(t + q + d + 0.02); };
      if (tipo === 'chocalho') {
        // As bolas batendo no globo: estalos de ruído, cada um com um volume.
        const dur = valor || 1.15, buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
        s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 2800; f.Q.value = 1.4; g.gain.value = 0.0001;
        // O chocalho começa forte e vai sumindo enquanto o globo freia.
        for (let k = 0, fim = Math.round(dur / 0.041); k < fim; k++) { const q = t + k * 0.039 + Math.random() * 0.018, env = Math.min(1, (fim - k) / (fim * 0.35)); g.gain.setValueAtTime(0.0001, q); g.gain.linearRampToValueAtTime((0.06 + Math.random() * 0.12) * env + 0.0002, q + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, q + 0.032); }
        s.connect(f).connect(g).connect(a.destination); s.start(t); s.stop(t + dur);
      } else if (tipo === 'quique') { const v = 0.05 + 0.13 * valor; tom(165, 0, 0.1, 'triangle', v); tom(540, 0, 0.03, 'square', v * 0.2); }
      else if (tipo === 'bola') { tom(392, 0, 0.1, 'triangle', 0.12); tom(784, 0.06, 0.22, 'sine', 0.09); }
      else if (tipo === 'entrou') { tom(660, 0, 0.1); tom(990, 0.08, 0.18); }
      else if (tipo === 'quina') [523, 659, 784, 1047].forEach((f, i) => tom(f, i * 0.1, 0.32, 'triangle', 0.12));
      else if (tipo === 'bingo') [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tom(f, i * 0.11, 0.38, 'triangle', 0.12));
      else if (tipo === 'errou') { tom(233, 0, 0.22, 'sawtooth', 0.05); tom(185, 0.2, 0.32, 'sawtooth', 0.05); }
      else if (tipo === 'viva') { tom(880, 0, 0.18); tom(1175, 0.1, 0.25); }
    } catch { /* sem áudio, o jogo segue */ }
  }
  let vozPt = null;
  const acharVoz = () => { const vs = speechSynthesis.getVoices(); vozPt = vs.find(v => /pt[-_]BR/i.test(v.lang) && /Francisca|Thalita|Antonio|Maria|Daniel|Google/i.test(v.name)) || vs.find(v => /pt[-_]BR/i.test(v.lang)) || vs.find(v => /^pt/i.test(v.lang)) || null; };
  if ('speechSynthesis' in window) { acharVoz(); speechSynthesis.addEventListener('voiceschanged', acharVoz); }
  function cantar(texto) {
    if (!M.voz || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = 'pt-BR'; if (vozPt) u.voice = vozPt; u.rate = 0.95; u.pitch = 1.05;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  const LETRA_FALADA = { B: 'Bê', I: 'I', N: 'Ene', G: 'Gê', O: 'Ó' };
  // Na de 75 a letra vem antes ("Gê, 52"); na de 90 o número vem repetido algarismo por algarismo ("52, cinco, dois").
  const falaDa = n => (M.modo === 75 ? `${LETRA_FALADA[Bingo.letra(n, 75)]}, ${n}` : n < 10 ? `${n}` : `${n}. ${[...String(n)].join(', ')}`);

  // ---------- o globo ----------
  // O globo de verdade é o 3D (globo3d.js): acrílico, latão e as bolas com física. Sem WebGL, fica o desenho 2D abaixo:
  // um tambor de arame que gira com as bolas dentro. As bolas caem, batem e são levadas pela parede.
  // Quando ele para, uma bola desce pela bica, cai na bandeja, quica e mostra o número.
  const globo = window.Globo3D?.criar($('globo'), {
    cor: n => Bingo.cor(n, M.modo),
    letra: n => (M.modo === 75 ? Bingo.letra(n, 75) : ''),
    todos: () => Bingo.faixa(1, M.modo),
    calmo: () => calmo.matches,
    visivel: () => !$('jogo').hidden,
  }) || globo2D();
  function globo2D() {
    const cv = $('globo'), g = cv.getContext('2d'), ctx = g, W = cv.width, H = cv.height, cx = W / 2, cy = H * 0.375, R = W * 0.325, rb = W * 0.036;
    const baseY = H * 0.905, aroY = H * 0.872, aroX = rb * 3.1, rf = rb * 1.75, pouso = baseY - 7 - rf, bica = cy + R - rb;
    // Parado entre um sorteio e outro: só gira quando alguém clica (ou quando chega a hora, no sorteio automático).
    let ang = 0, vel = 0, alvo = 0, bolas = [], antes = performance.now(), saindo = null, tremor = 0;
    function encher(qtd) {
      if (Array.isArray(qtd)) qtd = qtd.length;
      acordar();
      bolas = Array.from({ length: Math.min(qtd, 30) }, () => {
        const n = 1 + Bingo.sorte(M.modo), a = Math.random() * Math.PI * 2, d = Math.random() * R * 0.55;
        return { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: 0, vy: 0, c: Bingo.cor(n, M.modo) };
      });
    }
    function passo(dt) {
      ang += vel * dt; vel += (alvo - vel) * Math.min(1, dt * 2.2); tremor *= 0.9;
      const lim = R - rb - 8;
      for (const b of bolas) {
        b.vy += 2000 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy) || 1;
        if (d > lim) {
          const nx = dx / d, ny = dy / d;
          b.x = cx + nx * lim; b.y = cy + ny * lim;
          const vn = b.vx * nx + b.vy * ny;
          if (vn > 0) { b.vx -= 1.55 * vn * nx; b.vy -= 1.55 * vn * ny; }
          const tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty, dv = (vel * lim - vt) * Math.min(1, dt * 7);
          b.vx += dv * tx; b.vy += dv * ty;
        }
      }
      for (let i = 0; i < bolas.length; i++) for (let j = i + 1; j < bolas.length; j++) {
        const a = bolas[i], b = bolas[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = rb * 2;
        if (d > 0 && d < m) {
          const nx = dx / d, ny = dy / d, s = (m - d) / 2;
          a.x -= nx * s; a.y -= ny * s; b.x += nx * s; b.y += ny * s;
          const vr = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (vr < 0) { const k = vr * 0.92; a.vx += k * nx; a.vy += k * ny; b.vx -= k * nx; b.vy -= k * ny; }
        }
      }
      if (saindo) cair(saindo, dt);
    }
    // A bola sorteada: vai até a bica (brilhando), cai pela bica crescendo (vem para a frente), quica na bandeja e para.
    function cair(s, dt) {
      s.t += dt;
      if (s.fase === 'vai') {
        const k = Math.min(1, s.t / 0.18), e = k * k * (3 - 2 * k);
        s.x = s.x0 + (cx - s.x0) * e; s.y = s.y0 + (bica - s.y0) * e;
        if (k === 1) { s.fase = 'cai'; s.t = 0; s.vy = 160; }
      } else if (s.fase === 'cai') {
        s.vy += 2600 * dt; s.y += s.vy * dt;
        if (!s.quiques) s.r = rb + (rf - rb) * Math.max(0, Math.min(1, (s.y - bica) / (pouso - bica)));
        if (s.y >= pouso) {
          s.y = pouso; s.r = rf;
          if (s.vy > 150 && s.quiques < 3) { s.aoBater?.(Math.min(1, s.vy / 800)); s.vy *= -0.36; s.quiques++; tremor = Math.max(tremor, 2.5); }
          else { s.fase = 'pousou'; s.t = 0; }
        }
      } else if (s.t > 0.22) s.fim?.();
    }
    const pintaBola = (x, y, c, r = rb, n = 0, g = ctx) => {
      const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, c); gr.addColorStop(1, '#00000099');
      g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = gr; g.fill();
      g.fillStyle = 'rgba(255,255,255,.94)'; g.beginPath(); g.arc(x + r * 0.05, y + r * 0.05, r * (n ? 0.6 : 0.42), 0, Math.PI * 2); g.fill();
      if (n) {
        g.fillStyle = '#241a2e'; g.font = `700 ${Math.round(r * 0.66)}px Fredoka, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(n, x + r * 0.05, y + r * 0.09);
      }
    };
    function brilho(x, y, r, c) {
      const gl = g.createRadialGradient(x, y, r * 0.7, x, y, r + 24);
      gl.addColorStop(0, c); gl.addColorStop(1, /^#[0-9a-f]{6}$/i.test(c) ? c + '00' : 'rgba(0,0,0,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(x, y, r + 24, 0, Math.PI * 2); g.fill();
    }
    // As bolas do tambor têm sempre o mesmo tamanho: cada cor é pintada uma vez numa folha e depois só copiada (bem mais leve a cada quadro).
    const folhas = new Map(), lado = Math.ceil(rb * 2 + 4);
    function folha(c) {
      let f = folhas.get(c);
      if (!f) { f = document.createElement('canvas'); f.width = f.height = lado; pintaBola(lado / 2, lado / 2, c, rb, 0, f.getContext('2d')); folhas.set(c, f); }
      return f;
    }
    // A bandeja de madeira onde a bola cai: o fundo antes da bola, a frente depois (a bola fica dentro).
    function bandeja(frente) {
      if (!frente) {
        g.fillStyle = '#4a220c'; g.beginPath(); g.ellipse(cx, aroY, aroX, 13, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#e8b54f'; g.lineWidth = 4; g.beginPath(); g.ellipse(cx, aroY, aroX, 13, 0, Math.PI, Math.PI * 2); g.stroke();
        return;
      }
      const madeira = g.createLinearGradient(0, aroY, 0, aroY + 34);
      madeira.addColorStop(0, '#d9a640'); madeira.addColorStop(1, '#8a5a12');
      g.fillStyle = madeira; g.beginPath(); g.ellipse(cx, aroY, aroX, 34, 0, 0, Math.PI); g.closePath(); g.fill();
      g.strokeStyle = '#ffe28a'; g.lineWidth = 4; g.beginPath(); g.ellipse(cx, aroY, aroX, 13, 0, 0, Math.PI); g.stroke();
    }
    function desenhar() {
      g.clearRect(0, 0, W, H);
      const tx = (Math.random() - 0.5) * tremor, ty = (Math.random() - 0.5) * tremor;
      g.save(); g.translate(tx, ty);
      // O pé e a base de madeira.
      g.lineCap = 'round';
      g.strokeStyle = '#c99a3b'; g.lineWidth = W * 0.022;
      g.beginPath(); g.moveTo(cx - R * 0.5, cy + R * 0.8); g.lineTo(cx - R * 0.78, H * 0.93); g.moveTo(cx + R * 0.5, cy + R * 0.8); g.lineTo(cx + R * 0.78, H * 0.93); g.stroke();
      const base = g.createLinearGradient(0, baseY, 0, H);
      base.addColorStop(0, '#9a4a1f'); base.addColorStop(1, '#5c2a10');
      g.fillStyle = base; g.beginPath(); g.roundRect(cx - R * 1.05, baseY, R * 2.1, H * 0.07, 14); g.fill();
      // A bica por onde a bola sai.
      g.fillStyle = '#d9a640'; g.beginPath(); g.roundRect(cx - rb * 1.6, cy + R - 8, rb * 3.2, R * 0.2, 10); g.fill();
      g.fillStyle = '#5c3510'; g.beginPath(); g.roundRect(cx - rb * 1.15, cy + R - 4, rb * 2.3, R * 0.16, 8); g.fill();
      // O fundo do tambor (vidro escuro).
      const fundo = g.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
      fundo.addColorStop(0, 'rgba(120,90,200,.35)'); fundo.addColorStop(1, 'rgba(20,10,50,.55)');
      g.fillStyle = fundo; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
      for (const b of bolas) g.drawImage(folha(b.c), b.x - lado / 2, b.y - lado / 2);
      // Os arames girando.
      g.strokeStyle = 'rgba(255, 214, 120, .55)'; g.lineWidth = 3;
      for (let k = 0; k < 12; k++) { const a = ang + (k * Math.PI) / 6; g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.14, cy + Math.sin(a) * R * 0.14); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); }
      g.strokeStyle = 'rgba(255, 214, 120, .35)'; g.lineWidth = 2;
      for (const f of [0.45, 0.75]) { g.beginPath(); g.arc(cx, cy, R * f, 0, Math.PI * 2); g.stroke(); }
      // O aro dourado e o miolo.
      const aro = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      aro.addColorStop(0, '#ffe28a'); aro.addColorStop(0.5, '#d89a2b'); aro.addColorStop(1, '#8a5a12');
      g.strokeStyle = aro; g.lineWidth = W * 0.028; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R - W * 0.01, Math.PI * 1.05, Math.PI * 1.55); g.stroke();
      g.fillStyle = aro; g.beginPath(); g.arc(cx, cy, R * 0.12, 0, Math.PI * 2); g.fill();
      // A manivela, que gira junto.
      const ma = ang * 1, hx = cx + R + W * 0.05, hy = cy;
      g.strokeStyle = '#b8862e'; g.lineWidth = W * 0.016; g.beginPath(); g.moveTo(cx + R, cy); g.lineTo(hx, hy); g.stroke();
      const px = hx + Math.cos(ma) * W * 0.06, py = hy + Math.sin(ma) * W * 0.06;
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(px, py); g.stroke();
      g.fillStyle = '#e5484d'; g.beginPath(); g.arc(px, py, W * 0.02, 0, Math.PI * 2); g.fill();
      // A bandeja, e a bola sorteada por cima de tudo (ela vem para a frente).
      bandeja(false);
      if (saindo) {
        // O brilho em volta da bola que desce é um degradê (sombra borrada no canvas custa caro a cada quadro e engasgava a primeira bola).
        if (saindo.fase === 'vai') brilho(saindo.x, saindo.y, saindo.r, saindo.c);
        pintaBola(saindo.x, saindo.y, saindo.c, saindo.r, saindo.fase === 'vai' ? 0 : saindo.n);
      }
      bandeja(true);
      g.restore();
    }
    // Parado (as bolas já assentaram), o globo não é redesenhado: o quadro fica livre para o resto da tela.
    let ativoAte = 0, visivel = false, aquecido = false;
    const acordar = (ms = 3200) => { ativoAte = Math.max(ativoAte, performance.now() + ms); };
    const quadro = agora => {
      const dt = Math.min(0.033, (agora - antes) / 1000);
      antes = agora;
      const ve = !$('jogo').hidden;
      if (ve && (agora < ativoAte || saindo || !visivel)) {
        passo(dt); desenhar();
        // Na primeira vez, uma bola com número (quase invisível): o navegador já prepara o desenho do número, que antes engasgava a primeira queda.
        if (!aquecido) { aquecido = true; g.save(); g.globalAlpha = 0.01; brilho(cx, pouso, rf, '#2d7be0'); pintaBola(cx, pouso, '#2d7be0', rf, 75); g.restore(); }
      }
      visivel = ve;
      requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
    return {
      encher,
      // A manivela dá o tranco, o tambor dispara e vai freando sozinho.
      girar(ms) { acordar(ms + 4000); alvo = 14; tremor = 7; setTimeout(() => { alvo = 0; }, Math.max(200, ms - 320)); },
      // A bola mais perto da bica desce, cai na bandeja e quica. Resolve com onde ela parou (na página) e o tamanho dela.
      soltar(n, aoBater) {
        acordar();
        let k = -1, perto = Infinity;
        bolas.forEach((b, i) => { const d = Math.hypot(b.x - cx, b.y - (cy + R)); if (d < perto) { perto = d; k = i; } });
        const b = k >= 0 ? bolas.splice(k, 1)[0] : { x: cx, y: cy + R * 0.4, c: Bingo.cor(n, M.modo) };
        // Ficam no tambor até 30 bolas desenhadas; quando sobram menos que isso, ele vai esvaziando de verdade.
        const resta = Bingo.MODOS[M.modo].bolas - (M.rodada?.bolas.length || 0) - 1;
        if (bolas.length < Math.min(30, resta)) bolas.push({ ...b, x: cx, y: cy - R * 0.5, vx: 0, vy: 0 });
        return new Promise(pronto => {
          const s = saindo = { n, c: Bingo.cor(n, M.modo), fase: 'vai', x: b.x, y: b.y, x0: b.x, y0: b.y, t: 0, vy: 0, r: rb, quiques: 0, aoBater };
          const fim = () => {
            if (s.feito) return;
            s.feito = true; s.fase = 'pousou'; s.x = cx; s.y = pouso; s.r = rf;
            const r = cv.getBoundingClientRect(), z = r.width / W;
            pronto({ x: r.left + cx * z, y: r.top + pouso * z, d: rf * 2 * z });
          };
          s.fim = fim;
          // Sem animação (ou com a aba escondida, quando o navegador para de desenhar), a bola já está na bandeja.
          if (calmo.matches || document.hidden) fim();
          else setTimeout(fim, 2200);
        });
      },
      // A bola sai da bandeja (vai para o placar).
      levar() { saindo = null; acordar(1500); },
    };
  }

  // ---------- desenhar a rodada ----------
  const bolaHtml = (n, t) => `<div class="bola" style="--c:${Bingo.cor(n, M.modo)}${t ? `;--t:${t}px` : ''}"><span>${M.modo === 75 ? `<small>${Bingo.letra(n, 75)}</small>` : ''}${n}</span></div>`;
  function montarPainel() {
    const p = $('painel');
    p.className = 'painel p' + M.modo;
    if (M.modo === 75) p.innerHTML = [0, 1, 2, 3, 4].map(c => `<div class="fila"><span class="letra" style="--c:${Bingo.cor(c * 15 + 1, 75)}">${'BINGO'[c]}</span>${Bingo.faixa(c * 15 + 1, c * 15 + 15).map(n => `<span class="bn" data-n="${n}" style="--c:${Bingo.cor(n, 75)}">${n}</span>`).join('')}</div>`).join('');
    else p.innerHTML = Bingo.faixa(0, 8).map(f => `<div class="fila">${Bingo.faixa(f * 10 + 1, f * 10 + 10).map(n => `<span class="bn" data-n="${n}" style="--c:${Bingo.cor(n, 90)}">${n}</span>`).join('')}</div>`).join('');
    for (const n of M.rodada?.bolas || []) p.querySelector(`[data-n="${n}"]`)?.classList.add('saiu');
    const ult = M.rodada?.bolas.at(-1);
    if (ult) p.querySelector(`[data-n="${ult}"]`)?.classList.add('agora');
  }
  // Antes da primeira bola: o navegador já deixa prontos o voo da bola, o painel aceso, a fileira e os carimbos.
  function aquecer() {
    const n = M.modo === 75 ? 7 : 12;
    Bingo.aquecer(M.modo, `<div class="bola-vez" style="rotate:-30deg">${bolaHtml(n)}</div><ol class="ultimas"><li class="nova">${bolaHtml(n + 20)}</li></ol><div class="painel p${M.modo}" style="width:120px"><div class="fila"><span class="bn saiu agora" style="--c:${Bingo.cor(n, M.modo)}">${n}</span><span class="bn saiu" style="--c:${Bingo.cor(n + 20, M.modo)}">${n + 20}</span></div></div><ul class="gente" style="width:300px"><li class="novo"><span class="por">por uma!</span><span class="por duas">por duas</span></li></ul><button class="gritar pronto" tabindex="-1">Bingo!</button>`);
  }
  function marcarPainel(n) {
    const p = $('painel');
    p.querySelector('.agora')?.classList.remove('agora');
    const el = p.querySelector(`[data-n="${n}"]`);
    el?.classList.add('saiu', 'agora');
  }
  function renderUltimas() {
    const b = M.rodada?.bolas || [];
    Bingo.ultimas($('ultimas'), b.slice(-6, -1).reverse(), n => bolaHtml(n));
    $('contagem').textContent = `${b.length} de ${M.modo} bolas`;
  }
  function renderPremio() {
    const r = M.rodada, et = r ? r.etapa : 0, p = Bingo.PREMIOS[et], { cheias } = regrasDa(r);
    $('premio').className = 'premio' + (et ? ' cheia' : '');
    const qual = et && cheias !== 1 ? `${(r?.feitas || 0) + 1}º prêmio${cheias ? ` de ${cheias}` : ''}` : p.explica;
    $('premio').innerHTML = `Valendo <b>${p.nome}</b> <span>(${qual})</span>`;
    $('pc-gritar').textContent = p.grito;
  }

  async function mostrarBola(n, de) {
    const caixa = $('bola-vez');
    caixa.innerHTML = bolaHtml(n);
    if (!de || calmo.matches) return;
    const el = caixa.firstElementChild, r = caixa.getBoundingClientRect(), dx = de.x - (r.left + r.width / 2), dy = de.y - (r.top + r.height / 2);
    // Sai da bandeja do mesmo tamanho que estava lá, dá um pulo e cresce até o placar.
    const s0 = de.d ? de.d / (el.offsetWidth || 142) : 0.22;
    el.animate([
      { translate: `${dx}px ${dy}px`, scale: s0, rotate: '0deg' },
      { translate: `${dx * 0.5}px ${dy * 0.5 - 70}px`, scale: (s0 + 1) / 2, rotate: '-190deg', offset: 0.5 },
      { translate: '0 0', scale: 1.08, rotate: '-354deg', offset: 0.85 },
      { translate: '0 0', scale: 1, rotate: '-360deg' },
    ], { duration: 760, easing: 'cubic-bezier(.3,.7,.3,1)' });
  }

  function linhaGente(j, naSala) {
    const avatar = j.tipo === 'robo' ? ICONE_ROBO : j.tipo === 'pc' ? ICONE_PC : esc(j.nome[0].toUpperCase());
    const onde = j.tipo === 'robo' ? 'computador' : j.tipo === 'pc' ? 'neste PC' : j.online ? 'no celular' : 'offline';
    let selos = '';
    if (!naSala && M.fase === 'jogo') { const f = falta(j); if (f === 1) selos += '<span class="por">por uma!</span>'; else if (f === 2) selos += '<span class="por duas">por duas</span>'; }
    const p = M.placar[j.nome];
    if (p && (p.quinas || p.bingos)) selos += `<span class="pontos">${[p.quinas && e(p.quinas, 'quina', 'quinas'), p.bingos && e(p.bingos, 'bingo', 'bingos')].filter(Boolean).join(' · ')}</span>`;
    if (naSala && j.tipo === 'cel') selos += `<button class="tirar" data-tirar="${esc(j.id)}" title="Tirar da mesa" aria-label="Tirar ${esc(j.nome)} da mesa">×</button>`;
    const ganhou = M.rodada?.ganhadores.some(l => l.some(q => q.id === j.id));
    return `<li data-id="${esc(j.id)}" class="${j.tipo}${j.tipo === 'cel' && !j.online ? ' fora' : ''}${ganhou ? ' ganhou' : ''}" style="--c:${j.cor}"><span class="avatar">${avatar}</span><b>${esc(j.nome)}</b><small>${onde} · ${e(j.cartelas.length, 'cartela', 'cartelas')}</small><span class="selos">${selos}</span></li>`;
  }
  // "4 pessoas e 2 do computador · 11 cartelas"
  function resumoMesa(gente) {
    const pessoas = gente.filter(j => j.tipo !== 'robo').length, robos = gente.length - pessoas, cartelas = gente.reduce((s, j) => s + j.cartelas.length, 0);
    return `${e(pessoas, 'pessoa', 'pessoas')}${robos ? ` e ${robos} do computador` : ''} · ${e(cartelas, 'cartela', 'cartelas')}`;
  }
  function renderGente() {
    const gente = lista();
    if ($('conta-jogo').textContent !== resumoMesa(gente)) $('conta-jogo').textContent = resumoMesa(gente);
    pintarLista($('gente'), gente.map(j => linhaGente(j, false)));
  }
  // Atualiza uma lista sem refazê-la: cada linha só muda se mudou, e só a linha nova entra animada.
  function pintarLista(ul, htmls) {
    const t = document.createElement('template');
    t.innerHTML = htmls.join('');
    for (const li of [...ul.children]) if (!li.dataset.id) li.remove(); // linhas sem dono (o "ninguém ainda") são refeitas
    const velhas = new Map([...ul.children].map(li => [li.dataset.id, li]));
    [...t.content.children].forEach((li, i) => {
      const v = li.dataset.id && velhas.get(li.dataset.id);
      let el = li;
      if (v) {
        velhas.delete(li.dataset.id); el = v;
        const cls = li.className + (v.classList.contains('novo') ? ' novo' : '');
        if (v.className !== cls) v.className = cls;
        if (v.getAttribute('style') !== li.getAttribute('style')) v.setAttribute('style', li.getAttribute('style') || '');
        if (v.innerHTML !== li.innerHTML) v.innerHTML = li.innerHTML;
      } else if (li.dataset.id) li.classList.add('novo');
      if (ul.children[i] !== el) ul.insertBefore(el, ul.children[i] || null);
    });
    for (const v of velhas.values()) v.remove();
  }

  // As cartelas de quem joga neste PC: desenhadas uma vez por rodada; depois só as marcas mudam (assim só o carimbo novo anima).
  let minhasDe = '';
  const marcasPC = (j, c, saiu) => new Set(M.pcAuto ? c.nums.filter(n => n && saiu.has(n)) : (j.marcas[c.id] || []).filter(n => saiu.has(n)));
  function renderMinhas() {
    const j = M.jogadores.pc, caixa = $('minhas');
    caixa.hidden = !j || M.fase === 'sala';
    if (caixa.hidden) return;
    const r = M.rodada, saiu = new Set(r?.bolas || []), et = r ? (r.conf ? r.conf.etapa : r.etapa) : 0, ult = r?.bolas.at(-1), viva = M.fase === 'jogo';
    $('pc-sozinho').checked = M.pcAuto;
    const chave = j.cor + ':' + j.cartelas.map(c => c.id).join(',');
    if (chave !== minhasDe) {
      minhasDe = chave;
      $('minhas-cartelas').innerHTML = j.cartelas.map(c => `<div class="uma" style="--cor-jogador:${j.cor}"><span class="falta" hidden></span>${Bingo.desenhar(c, { toca: true })}</div>`).join('');
    }
    let pronto = false;
    const g = et ? ganhas(r, 'pc') : new Set();
    for (const c of j.cartelas) {
      const el = $('minhas-cartelas').querySelector(`.cartela[data-id="${c.id}"]`);
      if (!el) continue;
      const marc = marcasPC(j, c, saiu);
      if (!g.has(c.id) && Bingo.fechou(c, marc, et)) pronto = true;
      Bingo.pintar(el, c, marc, { saiu, ult, viva, et, ganhou: g.has(c.id) });
    }
    const aguarda = Math.max(0, (j.espera || 0) - (M.rodada?.bolas.length || 0));
    $('pc-gritar').disabled = M.fase !== 'jogo' || aguarda > 0;
    $('pc-gritar').title = aguarda ? `Espere mais ${e(aguarda, 'bola', 'bolas')}` : 'Enter';
    $('pc-gritar').classList.toggle('pronto', pronto && M.fase === 'jogo' && !M.rodada?.conf);
  }
  $('minhas-cartelas').addEventListener('click', ev => {
    const b = ev.target.closest('button.n'), j = M.jogadores.pc;
    if (!b || !j || M.fase !== 'jogo') return;
    if (M.pcAuto) { aviso('As marcas estão no automático. Desligue “Marcar sozinho” para marcar com o mouse.'); return; }
    const n = +b.dataset.n, id = b.closest('.cartela').dataset.id, ms = (j.marcas[id] ??= []);
    if (!M.rodada.bolas.includes(n)) { b.animate([{ translate: '0 0' }, { translate: '-5px 0' }, { translate: '5px 0' }, { translate: '0 0' }], { duration: 260 }); aviso(`O ${n} ainda não saiu.`, 'erro'); return; }
    const k = ms.indexOf(n);
    if (k >= 0) ms.splice(k, 1); else ms.push(n);
    salvar(); renderMinhas();
  });
  $('pc-sozinho').addEventListener('change', ev => {
    M.pcAuto = ev.target.checked;
    // Desligando, as marcas automáticas ficam como marcas do mouse: ninguém perde o que já tinha.
    const j = M.jogadores.pc, saiu = new Set(M.rodada?.bolas || []);
    if (!M.pcAuto && j) for (const c of j.cartelas) j.marcas[c.id] = c.nums.filter(n => n && saiu.has(n));
    salvar(); renderMinhas();
  });
  // Gritar deste PC: se ainda não fechou, só avisa quanto falta (sem castigo); se fechou mas faltou marcar, marca e grita.
  function gritarPC() {
    const j = M.jogadores.pc, r = M.rodada;
    if (!j || M.fase !== 'jogo' || !r) return;
    const et = r.conf ? r.conf.etapa : r.etapa, saiu = new Set(r.bolas), g = et ? ganhas(r, 'pc') : new Set(), valem = j.cartelas.filter(c => !g.has(c.id));
    if (!valem.length) { aviso('Todas as suas cartelas já ganharam nesta rodada.'); return; }
    if ((j.espera || 0) <= r.bolas.length && !valem.some(c => Bingo.fechou(c, marcasPC(j, c, saiu), et))) {
      const c = valem.find(x => Bingo.fechou(x, new Set(x.nums.filter(n => n && saiu.has(n))), et));
      if (!c) { aviso(`Ainda não fechou: ${Bingo.faltaTexto(Math.min(...valem.map(x => Bingo.falta(x, saiu)[et ? 'cheia' : 'quina'])))} na melhor cartela.`); return; }
      j.marcas[c.id] = c.nums.filter(n => n && saiu.has(n));
    }
    gritou('pc', null);
  }
  $('pc-gritar').addEventListener('click', gritarPC);

  // ---------- antes da rodada ----------
  function montarAjustes() {
    $('o-modo').innerHTML = [75, 90].map(m => `<label title="Cartela ${Bingo.MODOS[m].cartela}"><input type="radio" name="modo" value="${m}" ${M.modo === m ? 'checked' : ''}><span>${Bingo.MODOS[m].nome}</span></label>`).join('');
    $('o-quina').innerHTML = [[1, 'Vale'], [0, 'Não vale']].map(([v, t]) => `<label><input type="radio" name="quina" value="${v}" ${+M.quina === v ? 'checked' : ''}><span>${t}</span></label>`).join('');
    $('o-cheias').innerHTML = [[1, '1 prêmio'], [2, '2 prêmios'], [3, '3 prêmios'], [0, 'Até acabar']].map(([v, t]) => `<label title="${v ? `Os ${v === 1 ? 'primeiros' : v} a fechar a cartela ganham` : 'Cada cartela cheia é um prêmio, até acabarem as bolas'}"><input type="radio" name="cheias" value="${v}" ${M.cheias === v ? 'checked' : ''}><span>${t}</span></label>`).join('');
    $('o-ritmo').innerHTML = RITMOS.map(([v, t]) => `<label><input type="radio" name="ritmo" value="${v}" ${M.ritmo === v ? 'checked' : ''}><span>${t}</span></label>`).join('');
    const passo = (id, valor, max) => { $(id).innerHTML = `<button data-d="-1" aria-label="Menos" ${valor <= 0 ? 'disabled' : ''}>−</button><output>${valor}</output><button data-d="1" aria-label="Mais" ${valor >= max ? 'disabled' : ''}>+</button>`; };
    passo('o-bots', M.bots, ROBOS.length); passo('o-pc', M.noPC, MAX_CARTELAS);
  }
  $('o-modo').addEventListener('change', ev => { M.modo = +ev.target.value; Object.values(M.jogadores).forEach(dar); salvar(); renderSala(); espalhar(); globo.preparar?.(); });
  $('o-ritmo').addEventListener('change', ev => { M.ritmo = +ev.target.value; salvar(); });
  $('o-quina').addEventListener('change', ev => { M.quina = ev.target.value === '1'; salvar(); espalhar(); });
  $('o-cheias').addEventListener('change', ev => { M.cheias = +ev.target.value; salvar(); espalhar(); });
  for (const [id, chave, max] of [['o-bots', 'bots', ROBOS.length], ['o-pc', 'noPC', MAX_CARTELAS]]) {
    $(id).addEventListener('click', ev => {
      const b = ev.target.closest('button');
      if (!b) return;
      M[chave] = Math.max(0, Math.min(max, M[chave] + +b.dataset.d));
      sincronizar(); salvar(); montarAjustes(); renderSala(); espalhar();
    });
  }
  $('gente-sala').addEventListener('click', ev => {
    const id = ev.target.closest('[data-tirar]')?.dataset.tirar;
    if (!id) return;
    conexao?.mandar(id, { t: 'tirado' });
    delete M.jogadores[id]; salvar(); renderSala(); espalhar();
  });

  function renderSala() {
    const gente = lista();
    $('conta-gente').textContent = gente.length ? resumoMesa(gente) : '';
    pintarLista($('gente-sala'), gente.length ? gente.map(j => linhaGente(j, true)) : ['<li class="vazia" style="display:block;background:none">Ninguém ainda. Aponte a câmera do celular para o código ao lado, ou ponha cartelas neste PC.</li>']);
    const ok = humanos().length > 0;
    $('b-comecar').disabled = !ok;
    $('aviso-sala').textContent = ok ? '' : 'Para começar, alguém precisa entrar pelo celular ou jogar deste PC.';
  }

  function render() {
    if (M.fase === 'sala') renderSala();
    else { renderGente(); renderMinhas(); }
  }

  // ---------- a rodada ----------
  function mostrarFase() {
    const naSala = M.fase === 'sala';
    $('entrada').hidden = !naSala;
    $('jogo').hidden = naSala;
    if (naSala) { renderSala(); return; }
    montarPainel(); renderUltimas(); renderPremio(); renderGente(); renderMinhas();
    const ult = M.rodada?.bolas.at(-1);
    $('bola-vez').innerHTML = ult ? bolaHtml(ult) : '';
    globo.encher(Bingo.faixa(1, M.modo).filter(n => !(M.rodada?.bolas || []).includes(n)));
    $('b-pausa').hidden = !M.ritmo;
    $('b-pausa').textContent = pausado ? 'Continuar' : 'Pausar';
    $('b-sortear').disabled = M.fase !== 'jogo';
  }

  function comecar() {
    if (!humanos().length) return;
    M.fase = 'jogo';
    // As regras valem para a rodada inteira: mudar os ajustes depois só vale na próxima.
    M.rodada = { id: Bingo.novoId(), bolas: [], etapa: M.quina ? 0 : 1, ganhadores: [[], []], feitas: 0, conf: null, regras: { quina: M.quina, cheias: M.cheias } };
    for (const j of Object.values(M.jogadores)) { j.espera = 0; j.marcas = {}; j.agendado = ''; }
    pausado = false;
    salvar(); mostrarFase(); espalhar();
    som('viva');
    cantar(M.ritmo ? 'Vai começar o bingo! Boa sorte a todos!' : 'Vai começar o bingo! Aperte sortear.');
    agendar(2600);
  }

  function agendar(ms) {
    clearTimeout(timer);
    const b = $('b-sortear');
    b.classList.remove('contando');
    if (M.fase !== 'jogo' || !M.ritmo || pausado || M.rodada?.conf) return;
    // O ritmo conta de bola a bola: tira o tempo que o globo leva girando e soltando a bola.
    const t = ms ?? Math.max(1200, M.ritmo * 1000 - 800 - Math.max(0, (globo.duracaoGiro || 1050) - 1050));
    b.style.setProperty('--ritmo', t + 'ms');
    void b.offsetWidth;
    b.classList.add('contando');
    timer = setTimeout(sortear, t);
  }

  async function sortear() {
    const r = M.rodada;
    if (M.fase !== 'jogo' || !r || r.conf || animando) return;
    clearTimeout(timer); $('b-sortear').classList.remove('contando');
    const resta = Bingo.faixa(1, M.modo).filter(n => !r.bolas.includes(n));
    if (!resta.length) { acabar(); return; }
    let n = resta[Bingo.sorte(resta.length)];
    animando = true; $('b-sortear').disabled = true; $('globo').parentElement.classList.add('girando');
    const parar = () => { animando = false; $('b-sortear').disabled = M.fase !== 'jogo'; $('globo').parentElement.classList.remove('girando'); };
    // Os celulares giram o globinho deles junto; a bola chega quando cair aqui.
    conexao?.lote(celulares().filter(j => j.online).map(j => ({ para: j.id, msg: { t: 'girando' } })));
    // O globo 3D dá duas voltas e diz quanto demora; o 2D gira o tempo pedido.
    const giro = (calmo.matches ? 150 : globo.girar(1050)) || 1050;
    som('chocalho', giro / 1000 + 0.25);
    await espera(giro);
    // Alguém gritou enquanto o globo girava: a bola não sai, a conferência vem primeiro.
    const segue = () => M.rodada === r && M.fase === 'jogo' && !r.conf;
    if (!segue()) { parar(); return; }
    const de = await globo.soltar(n, forca => som('quique', forca));
    // No globo 3D vale a bola que caiu de verdade pela portinha.
    if (de?.n && resta.includes(de.n)) n = de.n;
    globo.levar();
    if (!segue()) { parar(); return; }
    r.bolas.push(n);
    som('bola');
    mostrarBola(n, de); renderUltimas();
    cantar(falaDa(n));
    salvar(); espalhar();
    parar();
    // O painel, as cartelas deste PC e a lista mudam quando a bola chega ao placar: nada disputa o quadro com o voo dela.
    setTimeout(() => { if (M.rodada !== r) return; marcarPainel(n); renderMinhas(); requestAnimationFrame(() => renderGente()); }, calmo.matches ? 0 : 720);
    robos();
    agendar();
  }

  // ---------- os gritos ----------
  function gritou(id, marcas, quis = null) {
    const j = M.jogadores[id], r = M.rodada;
    if (!j || M.fase !== 'jogo' || !r) return;
    const etapa = r.conf ? r.conf.etapa : r.etapa;
    if (r.conf?.quem.some(q => q.id === id)) return;
    // Gritou a quina quando ela já tinha fechado: o celular estava um passo atrás. Não é grito falso.
    if (quis !== null && quis < etapa) { avisar(id, 'A quina já foi! Agora vale a cartela cheia.'); enviarPara(id); return; }
    if ((j.espera || 0) > r.bolas.length) { avisar(id, `Espere mais ${e(j.espera - r.bolas.length, 'bola', 'bolas')} para gritar de novo.`, 'erro'); return; }
    const saiu = new Set(r.bolas), jaGanhas = etapa ? ganhas(r, id) : new Set();
    for (const c of j.cartelas) {
      if (jaGanhas.has(c.id)) continue;
      const marcadas = j.tipo === 'cel' ? marcas?.[c.id] || [] : j.tipo === 'pc' && !M.pcAuto ? j.marcas[c.id] || [] : c.nums;
      const L = Bingo.fechou(c, new Set(marcadas.filter(n => saiu.has(n))), etapa);
      if (L) { ganhou(j, c, L, etapa); return; }
    }
    // Gritou antes da hora: todo mundo fica sabendo, e ele espera duas bolas para gritar de novo.
    j.espera = r.bolas.length + 2;
    som('errou');
    aviso(`${j.nome} gritou ${Bingo.PREMIOS[etapa].grito.replace('!', '').toLowerCase()} antes da hora!`, 'erro');
    avisar(id, 'Ainda não fechou! Confira a cartela. Você pode gritar de novo daqui a 2 bolas.', 'erro');
    salvar(); enviarPara(id); renderMinhas();
  }

  function ganhou(j, c, L, etapa) {
    const r = M.rodada;
    if (r.conf) {
      if (r.conf.etapa !== etapa) return;
      r.conf.quem.push({ id: j.id, cartela: c.id, linha: L });
      som('viva'); salvar(); mostrarAnuncio(); espalhar(); renderGente();
      return;
    }
    if (etapa !== r.etapa) return;
    clearTimeout(timer); $('b-sortear').classList.remove('contando');
    r.conf = { etapa, quem: [{ id: j.id, cartela: c.id, linha: L }], ate: Date.now() + JANELA };
    salvar(); mostrarAnuncio(); espalhar(); renderGente(); renderMinhas();
    som(etapa ? 'bingo' : 'quina'); festa(etapa ? 260 : 130);
    cantar(`${Bingo.PREMIOS[etapa].grito.replace('!', '')}! ${j.nome}!`);
    setTimeout(fecharConferencia, JANELA);
  }

  function fecharConferencia() {
    const r = M.rodada;
    if (!r?.conf || Date.now() < r.conf.ate - 50) return;
    const { etapa, quem } = r.conf;
    if (etapa === 0) r.ganhadores[0] = quem;
    else { r.feitas = (r.feitas || 0) + 1; r.ganhadores[1].push(...quem.map(q => ({ ...q, ordem: r.feitas }))); }
    for (const q of quem) { const p = (M.placar[nomeDe(q.id)] ??= { quinas: 0, bingos: 0 }); if (etapa) p.bingos++; else p.quinas++; }
    r.conf = null;
    const { cheias } = regrasDa(r);
    if (etapa === 0) {
      r.etapa = 1;
      $('anuncio').hidden = true;
      const t = cheias === 1 ? 'Agora vale a cartela cheia!' : 'Agora vale o primeiro prêmio de cartela cheia!';
      aviso(t); cantar(t);
      renderPremio(); robos(); agendar(2600);
    } else if ((!cheias || r.feitas < cheias) && r.bolas.length < M.modo) {
      // Vale mais de uma cartela cheia: a rodada segue, e quem ganhou continua com as outras cartelas.
      $('anuncio').hidden = true;
      const t = `Agora vale o ${r.feitas + 1}º prêmio de cartela cheia!`;
      aviso(t); cantar(t);
      renderPremio(); robos(); agendar(2600);
    } else { M.fase = 'fim'; contar(); mostrarFinal(); }
    salvar(); espalhar(); renderGente(); renderMinhas();
  }

  // Os do computador marcam tudo sozinhos e gritam depois de um tempinho (uns são mais distraídos que outros).
  function robos() {
    const r = M.rodada, saiu = new Set(r.bolas), etapa = r.etapa;
    for (const j of Object.values(M.jogadores)) {
      const vez = r.bolas.length + '-' + etapa + '-' + (r.feitas || 0), jaGanhas = etapa ? ganhas(r, j.id) : new Set();
      if (j.tipo !== 'robo' || j.agendado === vez || !j.cartelas.some(c => !jaGanhas.has(c.id) && Bingo.fechou(c, saiu, etapa))) continue;
      j.agendado = vez;
      setTimeout(() => {
        const rr = M.rodada;
        if (rr !== r || M.fase !== 'jogo' || (rr.conf ? rr.conf.etapa : rr.etapa) !== etapa) return;
        gritou(j.id, null);
      }, j.reacao * (0.6 + Math.random() * 0.9) * 1000);
    }
  }

  function acabar() {
    M.fase = 'fim'; contar(); salvar(); mostrarFinal(M.rodada.ganhadores[1].length ? `As bolas acabaram: foram ${M.rodada.bolas.length}.` : 'As bolas acabaram e ninguém gritou a cartela cheia.'); espalhar();
  }

  function contar() {
    const n = guarda.ler('numeros.v1', { rodadas: 0, bolas: 0, quinas: 0, bingos: 0 });
    n.rodadas++; n.bolas += M.rodada?.bolas.length || 0;
    if (M.rodada?.ganhadores[0].some(q => q.id === 'pc')) n.quinas++;
    if (M.rodada?.ganhadores[1].some(q => q.id === 'pc')) n.bingos++;
    guarda.gravar('numeros.v1', n);
  }

  // ---------- o anúncio ----------
  const CORES_TITULO = ['#ff6b6b', '#ffc21a', '#5fd0ff', '#7ee08a', '#ff7ab8', '#b98cff'];
  const titulo = texto => [...texto.toUpperCase()].map((l, i) => `<span style="color:${CORES_TITULO[i % CORES_TITULO.length]};animation-delay:${i * 70}ms">${l}</span>`).join('');
  function cartelasDe(quem) {
    const saiu = new Set(M.rodada.bolas);
    return quem.map(q => {
      const j = M.jogadores[q.id], c = j?.cartelas.find(x => x.id === q.cartela);
      return c ? `<figure style="margin:0;--cor-jogador:${j.cor}">${Bingo.desenhar(c, { marc: saiu, acesas: q.linha, toca: false, dono: j.nome })}<figcaption>${esc(j.nome)}</figcaption></figure>` : '';
    }).join('');
  }
  function mostrarAnuncio() {
    const conf = M.rodada.conf, a = $('anuncio');
    a.hidden = false; a.classList.remove('final');
    $('anuncio-titulo').innerHTML = titulo(Bingo.PREMIOS[conf.etapa].grito);
    $('anuncio-quem').textContent = juntar(conf.quem.map(q => nomeDe(q.id)));
    $('anuncio-cartelas').innerHTML = cartelasDe(conf.quem);
    $('anuncio-nota').textContent = conf.quem.length > 1 ? 'Mais de um fechou na mesma bola: dividem o prêmio!' : 'Conferindo a cartela... Mais alguém fechou?';
    $('anuncio-botoes').hidden = true;
    const barra = $('anuncio-barra').parentElement;
    barra.classList.remove('correndo'); void barra.offsetWidth;
    barra.style.setProperty('--tempo', Math.max(300, conf.ate - Date.now()) + 'ms');
    barra.classList.add('correndo');
  }
  function mostrarFinal(nota) {
    const r = M.rodada, a = $('anuncio'), quem = r.ganhadores[1];
    a.hidden = false; a.classList.add('final');
    $('anuncio-titulo').innerHTML = titulo(quem.length ? 'Bingo!' : 'Fim!');
    const quinas = r.ganhadores[0].map(q => nomeDe(q.id));
    const ordens = [...new Set(quem.map(q => q.ordem || 1))];
    $('anuncio-quem').textContent = !quem.length ? '' : ordens.length > 1
      ? ordens.map(o => `${o}º ${juntar(quem.filter(q => (q.ordem || 1) === o).map(q => nomeDe(q.id)))}`).join(' · ')
      : `${juntar(quem.map(q => nomeDe(q.id)))} ${quem.length > 1 ? 'fecharam' : 'fechou'} a cartela!`;
    // Muitos prêmios (até acabar as bolas): mostra as últimas cartelas premiadas.
    $('anuncio-cartelas').innerHTML = quem.length ? cartelasDe(quem.slice(-4)) : '';
    $('anuncio-nota').textContent = nota || `Rodada de ${r.bolas.length} bolas.${quinas.length ? ` A quina foi de ${juntar(quinas)}.` : ''}`;
    $('anuncio-botoes').hidden = false;
    $('b-sortear').disabled = true;
    setTimeout(() => $('b-nova').focus(), 300);
  }

  function novaRodada() {
    clearTimeout(timer);
    M.fase = 'sala'; M.rodada = null;
    Object.values(M.jogadores).forEach(dar);
    $('anuncio').hidden = true;
    salvar(); mostrarFase(); espalhar();
  }

  // ---------- avisos e festa ----------
  function aviso(texto, tipo = 'ok') {
    const d = document.createElement('div');
    d.className = tipo; d.textContent = texto;
    $('avisos').append(d);
    while ($('avisos').children.length > 3) $('avisos').firstElementChild.remove();
    setTimeout(() => { d.classList.add('sai'); setTimeout(() => d.remove(), 400); }, 3600);
  }
  function festa(qtd) {
    if (calmo.matches) return;
    const cv = $('festa'), g = cv.getContext('2d'), cores = ['#e5484d', '#ffc21a', '#2d7be0', '#1f9d5c', '#ec7f00', '#d6409f', '#ffffff'];
    cv.width = innerWidth; cv.height = innerHeight;
    const ps = Array.from({ length: qtd }, (_, i) => ({ x: cv.width / 2 + (Math.random() - 0.5) * 200, y: cv.height * 0.45, vx: (Math.random() - 0.5) * 18, vy: -8 - Math.random() * 14, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, c: cores[i % cores.length], w: 8 + Math.random() * 8 }));
    const inicio = performance.now();
    const quadro = t => {
      g.clearRect(0, 0, cv.width, cv.height);
      if (t - inicio > 4200) return;
      for (const p of ps) {
        p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c;
        g.beginPath(); g.moveTo(-p.w / 2, -p.w / 2); g.lineTo(p.w / 2, -p.w / 2); g.lineTo(p.w / 2, p.w / 2); g.lineTo(0, p.w * 0.2); g.lineTo(-p.w / 2, p.w / 2); g.fill(); g.restore();
      }
      requestAnimationFrame(quadro);
    };
    requestAnimationFrame(quadro);
  }

  // ---------- botões e teclado ----------
  $('b-comecar').onclick = comecar;
  $('b-sortear').onclick = sortear;
  $('globo').addEventListener('click', () => sortear());
  $('b-nova').onclick = novaRodada;
  $('b-pausa').onclick = () => { pausado = !pausado; $('b-pausa').textContent = pausado ? 'Continuar' : 'Pausar'; if (pausado) { clearTimeout(timer); $('b-sortear').classList.remove('contando'); } else agendar(1500); espalhar(); };
  let armado = 0;
  $('b-encerrar').onclick = () => {
    if (!armado) { $('b-encerrar').textContent = 'Encerrar mesmo?'; armado = setTimeout(() => { armado = 0; $('b-encerrar').textContent = 'Encerrar a rodada'; }, 3000); return; }
    clearTimeout(armado); armado = 0; $('b-encerrar').textContent = 'Encerrar a rodada';
    novaRodada();
  };
  $('b-zerar').onclick = () => { M.placar = {}; salvar(); renderGente(); aviso('Placar zerado.'); };
  const alternar = (id, chave) => { $(id).onclick = () => { M[chave] = !M[chave]; $(id).setAttribute('aria-pressed', M[chave]); salvar(); if (chave === 'voz' && !M.voz) speechSynthesis?.cancel(); }; $(id).setAttribute('aria-pressed', M[chave]); };
  alternar('b-voz', 'voz'); alternar('b-som', 'som');
  if (!document.fullscreenEnabled) $('b-tela').hidden = true;
  $('b-tela').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));
  $('sala-info').onclick = () => {
    $('d-codigo').textContent = M.codigo;
    $('d-qrcode').innerHTML = urlEntrada() ? QR.svg(urlEntrada(), { cor: '#2b1752' }) : '';
    $('d-endereco').innerHTML = enderecosVisiveis().map(esc).join('<br>');
    $('d-qr').showModal();
  };
  const convite = () => `Bora jogar Bingo! Entre em ${urlEntrada()} (mesa ${M.codigo}).`;
  $('b-copiar').onclick = async () => {
    try { await navigator.clipboard.writeText(convite()); aviso('Convite copiado. É só colar no grupo!'); }
    catch { aviso(`Copie este link: ${urlEntrada()}`); }
  };
  $('b-compartilhar').onclick = () => navigator.share?.({ title: 'Bingo', text: convite(), url: urlEntrada() }).catch(() => {});
  $('d-qr').addEventListener('click', ev => { if (ev.target === $('d-qr')) $('d-qr').close(); });
  document.addEventListener('keydown', ev => {
    if (ev.target.closest('input, textarea') || document.querySelector('dialog[open]') || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.key === ' ' && M.fase === 'jogo' && !ev.target.closest('button')) { ev.preventDefault(); sortear(); }
    else if (ev.key === 'Enter' && !ev.target.closest('button')) {
      if (M.fase === 'fim' && !$('anuncio').hidden) { ev.preventDefault(); novaRodada(); }
      else if (M.fase === 'jogo' && M.jogadores.pc && !$('pc-gritar').disabled) { ev.preventDefault(); gritarPC(); }
    }
  });

  // ---------- começo ----------
  sincronizar(); montarAjustes(); mostrarFase();
  setTimeout(aquecer, 500);
  // Voltando no meio de uma conferência, ela termina no tempo certo.
  if (M.rodada?.conf) { mostrarAnuncio(); setTimeout(fecharConferencia, Math.max(0, M.rodada.conf.ate - Date.now())); }
  else if (M.fase === 'fim') mostrarFinal();
  else if (M.fase === 'jogo') { pausado = !!M.ritmo; $('b-pausa').textContent = pausado ? 'Continuar' : 'Pausar'; }
  abrirSala();
}
