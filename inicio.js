// Tela inicial: o progresso de cada jogo, o painel de boas-vindas, os filtros e os cartões que inclinam com o mouse.
{
  const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const n = (q, um, varios) => `${q.toLocaleString('pt-BR')} ${q === 1 ? um : varios}`, $ = id => document.getElementById(id);
  const raiz = document.documentElement, calmo = matchMedia('(prefers-reduced-motion: reduce)'), fino = matchMedia('(hover: hover) and (pointer: fine)');
  const cartoes = [...document.querySelectorAll('.jogo')];
  const cartao = id => cartoes.find(c => c.dataset.jogo === id);

  // A grade de números do Cruzanúmeros.
  $('waffle').innerHTML = ['47205', '9.8.1', '36174', '2.5.8', '60913'].map((l, y) => [...l].map((d, x) => {
    const X = 80 + x * 44, Y = 62 + y * 44, vazio = d === '.';
    return `<rect x="${X}" y="${Y}" width="40" height="40" rx="9" fill="${vazio ? '#c27e30' : (x + y) % 3 ? '#fffdf8' : '#ffd3de'}"/>` + (vazio ? '' : `<text x="${X + 20}" y="${Y + 30}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="600" font-size="28" fill="#4d0f24">${d}</text>`);
  }).join('')).join('');

  // A grade do Sudoku, no azulejo: números dados, os que você pôs, um revelado em ouro e anotações a lápis.
  const SOL = ['534678912', '672195348', '198342567', '859761423', '426853791', '713924856', '961537284', '287419635', '345286179'];
  let sd = '';
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    const X = 66 + Math.floor(c / 3) * 82 + (c % 3) * 26, Y = 48 + Math.floor(r / 3) * 82 + (r % 3) * 26, k = (r * 5 + c * 7) % 11;
    const ouro = r === 4 && c === 6, sel = r === 2 && c === 4, notas = r === 6 && c === 1, minha = !ouro && k === 3;
    const mostra = ouro || minha || k < 4 || k === 9;
    sd += `<rect x="${X}" y="${Y}" width="24" height="24" rx="5" fill="${sel ? '#d6e2fb' : ouro ? '#fff1cf' : '#fbf8f0'}"${sel ? ' stroke="#e0a63a" stroke-width="2.4"' : ''}/>`;
    if (notas) sd += `<g font-family="Fredoka, sans-serif" font-size="7.5" fill="#5b6f9e"><text x="${X + 3}" y="${Y + 9}">2</text><text x="${X + 15}" y="${Y + 9}">4</text><text x="${X + 9}" y="${Y + 21}">8</text></g>`;
    else if (mostra && !sel) sd += `<text x="${X + 12}" y="${Y + 18.5}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="${minha ? 500 : 600}" font-size="16" fill="${minha ? '#2f6be0' : ouro ? '#b07a12' : '#0f2a5e'}">${SOL[r][c]}</text>`;
    if (ouro) sd += `<circle cx="${X + 19}" cy="${Y + 5}" r="2.4" fill="#e0a63a"/>`;
  }
  $('sudoku-grade').innerHTML = sd;

  // O Bingo: bandeirinhas, as bolas dentro do globo e a cartela no celular.
  const COR75 = ['#2d7be0', '#e5484d', '#8e4ec6', '#1f9d5c', '#ec7f00'];
  $('bandeirinhas-bg').innerHTML = '<path d="M-10 10Q260 62 530 10" fill="none" stroke="#e9dcb8" stroke-width="1.6" opacity=".8"/>' + Array.from({ length: 13 }, (_, i) => {
    const x = 20 + i * 40, t = x / 520, y = 10 + 4 * 26 * t * (1 - t);
    return `<path d="M${x - 12} ${y.toFixed(1)}h24l-12 22z" fill="${['#e5484d', '#ffc21a', '#2d7be0', '#1f9d5c', '#ec7f00', '#d6409f', '#0f9fb3', '#8e4ec6'][i % 8]}" stroke="rgba(0,0,0,.2)" stroke-width=".8"/>`;
  }).join('');
  $('globo-bg').innerHTML = [[-50, 52], [-22, 66], [8, 70], [38, 62], [62, 44], [-70, 26], [-36, 34], [-6, 42], [24, 36], [50, 14], [-58, -4], [-18, 8], [70, 6], [12, 8]].map(([dx, dy], i) =>
    `<circle cx="${170 + dx}" cy="${160 + dy}" r="12" fill="${COR75[i % 5]}"/><circle cx="${170 + dx}" cy="${160 + dy}" r="5.5" fill="#fff" opacity=".92"/><circle cx="${166 + dx}" cy="${155 + dy}" r="2.6" fill="#fff" opacity=".7"/>`).join('');
  $('raios-bg').innerHTML = Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6 + .2; return `<path d="M${(170 + Math.cos(a) * 14).toFixed(1)} ${(160 + Math.sin(a) * 14).toFixed(1)}L${(170 + Math.cos(a) * 94).toFixed(1)} ${(160 + Math.sin(a) * 94).toFixed(1)}"/>`; }).join('');
  const CEL = [[3, 18, 33, 52, 63], [9, 25, 41, 47, 70], [12, 21, 0, 58, 66], [1, 29, 38, 49, 74], [14, 16, 44, 60, 61]], CARIMBO = new Set([12, 21, 0, 58, 66, 9, 41, 70, 29]);
  $('cel-grade').innerHTML = COR75.map((c, k) => `<rect x="${12 + k * 21}" y="28" width="18" height="16" rx="4" fill="${c}"/><text x="${21 + k * 21}" y="40" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="700" font-size="11" fill="#fff">${'BINGO'[k]}</text>`).join('') +
    CEL.flatMap((linha, r) => linha.map((n, c) => {
      const X = 12 + c * 21, Y = 50 + r * 21;
      return `<rect x="${X}" y="${Y}" width="18" height="18" rx="4" fill="${n ? '#fff' : '#ffd76a'}" stroke="${n ? '#e6d6b4' : '#f2c04c'}"/>` +
        (n ? `<text x="${X + 9}" y="${Y + 12.5}" text-anchor="middle" font-family="Fredoka, sans-serif" font-weight="600" font-size="9" fill="#2b2233">${n}</text>` : `<path d="M${X + 9} ${Y + 3.5}l1.7 3.6 3.9.5-2.9 2.7.7 3.9-3.4-1.9-3.4 1.9.7-3.9-2.9-2.7 3.9-.5z" fill="#e08e00"/>`) +
        (n && CARIMBO.has(n) ? `<circle cx="${X + 9}" cy="${Y + 9}" r="7.2" fill="#e5484d" opacity=".72"/>` : '');
    })).join('');

  // ---------- até onde você chegou em cada jogo ----------
  const totais = { vitorias: 0, partidas: 0 }, pelaMetade = [];
  function marcar(id, texto, vitorias, partidas, metade) {
    $('p-' + id).textContent = texto;
    totais.vitorias += vitorias || 0; totais.partidas += partidas || 0;
    if (!metade) return;
    const c = cartao(id);
    c.dataset.metade = '1';
    c.querySelector('.jogar span').textContent = 'Continuar';
    const selo = document.createElement('span');
    selo.className = 'selo'; selo.textContent = 'Pela metade';
    c.querySelector('.arte').append(selo);
    pelaMetade.push(c);
  }

  const cz = ler('cruzanumeros.progresso'), czVenceu = ler('cruzanumeros.historico')?.length || 0, czAtual = ler('cruzanumeros.atual');
  marcar('cruzanumeros', cz && (czVenceu || cz.liberado > 1) ? `Você está na fase ${cz.liberado}, com ${n(czVenceu, 'jogo vencido', 'jogos vencidos')}.` : 'Fases sem fim e um desafio novo por dia.',
    czVenceu, czVenceu, czAtual && !czAtual.fim && (czAtual.dicas || czAtual.pistas || Object.keys(czAtual.dig || {}).length));

  const sdP = ler('sudoku.progresso'), sdVenceu = ler('sudoku.historico')?.length || 0, sdAtual = ler('sudoku.atual');
  marcar('sudoku', sdP && (sdVenceu || sdP.liberado > 1) ? `Você está na fase ${sdP.liberado}, com ${n(sdVenceu, 'grade resolvida', 'grades resolvidas')}.` : 'Do fácil ao lendário, com desafio do dia.',
    sdVenceu, sdVenceu, sdAtual && !sdAtual.fim && (sdAtual.dicas || sdAtual.dig?.some(Boolean)));

  const x = ler('professor-cavalo.v1'), xPartidas = (x?.jogos || []).filter(j => j.nivel), xV = xPartidas.filter(j => j.res === 'v').length;
  marcar('xadrez', xPartidas.length ? `Você está no nível ${x.nivel}, com ${n(xV, 'vitória', 'vitórias')} em ${n(xPartidas.length, 'partida', 'partidas')}.` : '10 adversários, do distraído ao imbatível.',
    xV, xPartidas.length, !!x?.emCurso);

  const k = ler('caxeta.numeros.v1'), kMesa = ler('caxeta.partida.v1');
  marcar('caxeta', k?.partidas ? `${n(k.vitorias, 'vitória', 'vitórias')} em ${n(k.partidas, 'partida', 'partidas')} de caxeta.` : 'De 2 a 5 na mesa: você e até 4 bots.',
    k?.vitorias, k?.partidas, kMesa && kMesa.campeao === null && kMesa.jogadores?.[0]?.vivo && kMesa.rodada);

  const t = ler('truco.numeros.v1'), tMesa = ler('truco.partida.v1');
  marcar('truco', t?.partidas ? `${n(t.vitorias, 'vitória', 'vitórias')} em ${n(t.partidas, 'partida', 'partidas')} de truco.` : 'Contra bots que pedem truco e blefam.',
    t?.vitorias, t?.partidas, tMesa && tMesa.campeao === null && tMesa.mao);

  const pk = ler('poquer.numeros.v1'), pkMesa = ler('poquer.partida.v1');
  marcar('poquer', pk?.torneios ? `${n(pk.vitorias, 'torneio ganho', 'torneios ganhos')} de ${n(pk.torneios, 'jogado', 'jogados')}.`
    : pk?.maos ? `${n(pk.maos, 'mão jogada', 'mãos jogadas')} de pôquer.` : 'Nunca jogou? O jogo ensina enquanto você joga.',
  pk?.vitorias, pk?.torneios, pkMesa && pkMesa.campeao === null && pkMesa.mao);

  const bg = ler('bingo.numeros.v1');
  marcar('bingo', bg?.rodadas ? `${n(bg.rodadas, 'rodada', 'rodadas')} na mesa${bg.bingos ? `, ${n(bg.bingos, 'bingo seu', 'bingos seus')}` : ''}.` : 'Cada um entra pelo celular, com o QR code.', 0, 0, false);

  const pc = ler('paciencia.numeros.v2') || {}, pcJogo = ler('paciencia.jogo.v2');
  const pcJogos = [1, 3].reduce((s, q) => s + (pc[q]?.jogos || 0), 0), pcV = [1, 3].reduce((s, q) => s + (pc[q]?.vitorias || 0), 0);
  marcar('paciencia', pcJogos ? `${n(pcV, 'vitória', 'vitórias')} em ${n(pcJogos, 'jogo', 'jogos')} de paciência.` : 'Arraste, clique, desfaça e peça dica.',
    pcV, pcJogos, pcJogo && pcJogo.comecou && !pcJogo.fim);

  const fc = ler('freecell.numeros.v1'), fcJogo = ler('freecell.jogo.v1');
  marcar('freecell', fc?.jogos ? `${n(fc.vitorias, 'vitória', 'vitórias')} em ${n(fc.jogos, 'jogo', 'jogos')} de FreeCell.` : 'Quase todos os jogos têm solução.',
    fc?.vitorias, fc?.jogos, fcJogo && fcJogo.comecou && !fcJogo.fim);

  // Aberto pela internet, cada pessoa tem o próprio progresso, guardado no aparelho dela.
  if (location.protocol !== 'file:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) $('rodape').textContent = 'Sem conta e sem senha: o progresso de cada jogo fica salvo neste aparelho, só para você.';

  // ---------- painel de boas-vindas ----------
  const agora = new Date(), hora = agora.getHours();
  $('ola').textContent = hora >= 5 && hora < 12 ? 'Bom dia!' : hora >= 12 && hora < 18 ? 'Boa tarde!' : 'Boa noite!';
  const data = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(agora);
  $('data').textContent = data.charAt(0).toUpperCase() + data.slice(1);

  const aproveitamento = totais.partidas ? Math.round(100 * totais.vitorias / totais.partidas) + '%' : '–';
  $('placar').innerHTML = [['Vitórias', totais.vitorias.toLocaleString('pt-BR')], ['Partidas', totais.partidas.toLocaleString('pt-BR')], ['Aproveit.', aproveitamento]]
    .map(([nome, valor]) => `<div><dt>${nome}</dt><dd>${valor}</dd></div>`).join('');

  const nomes = { cruzanumeros: 'Cruzanúmeros', sudoku: 'Sudoku', bingo: 'Bingo', xadrez: 'Xadrez', caxeta: 'Caxeta', truco: 'Truco', poquer: 'Pôquer', paciencia: 'Paciência', freecell: 'FreeCell' };
  $('metade').innerHTML = '<h3>Pela metade</h3>' + (pelaMetade.length
    ? `<div class="chips">${pelaMetade.map(c => `<a class="chip" href="${c.getAttribute('href')}" style="--c:${getComputedStyle(c).getPropertyValue('--cor')}"><i></i>${nomes[c.dataset.jogo]}</a>`).join('')}</div>`
    : '<p>Nenhuma partida esperando por você.</p>');

  // O desafio do dia do Cruzanúmeros e os dias seguidos (contando de hoje, ou de ontem se hoje ainda falta).
  const dia = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const feitos = cz?.diario || {}, feitoHoje = !!feitos[dia(agora)];
  const volta = new Date(agora);
  if (!feitoHoje) volta.setDate(volta.getDate() - 1);
  let seguidos = 0;
  while (feitos[dia(volta)]) { seguidos++; volta.setDate(volta.getDate() - 1); }
  $('desafio').classList.toggle('feito', feitoHoje);
  $('desafio-estado').textContent = feitoHoje ? (seguidos > 1 ? `Feito hoje. São ${seguidos} dias seguidos!` : 'Feito hoje. Amanhã tem outro.')
    : seguidos ? `Faça o de hoje e chegue a ${seguidos + 1} dias seguidos.` : 'Um Cruzanúmeros novo todo dia.';

  // ---------- filtros ----------
  const filtros = [...document.querySelectorAll('.filtros button')], pilula = document.querySelector('.pilula'), painel = document.querySelector('.painel');
  if (pelaMetade.length) { filtros.find(b => b.dataset.filtro === 'metade').hidden = false; $('conta-metade').textContent = pelaMetade.length; }
  const posicionaPilula = () => {
    const b = filtros.find(b => b.getAttribute('aria-pressed') === 'true');
    pilula.style.width = b.offsetWidth + 'px';
    pilula.style.transform = `translateX(${b.offsetLeft - 4}px)`;
  };
  // um jogo pode estar em mais de um filtro (contra o computador e com amigos): data-tipo="bots amigos"
  const passa = (c, f) => f === 'todos' || (f === 'metade' ? !!c.dataset.metade : c.dataset.tipo.split(' ').includes(f));
  const visiveis = () => [painel, ...cartoes.filter(c => !c.classList.contains('fora'))];
  let rodada = 0;
  async function filtrar(f) {
    const vez = ++rodada;
    filtros.forEach(b => b.setAttribute('aria-pressed', b.dataset.filtro === f));
    posicionaPilula();
    try { sessionStorage.setItem('inicio.filtro', f); } catch { /* sem armazenamento */ }
    if (calmo.matches) { cartoes.forEach(c => c.classList.toggle('fora', !passa(c, f))); return; }
    // Os que saem somem primeiro; depois os que ficam deslizam para o lugar novo e os que chegam aparecem.
    const saindo = cartoes.filter(c => !c.classList.contains('fora') && !passa(c, f))
      .map(c => c.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: .92 }], { duration: 170, easing: 'ease-in', fill: 'forwards' }));
    await Promise.all(saindo.map(a => a.finished.catch(() => {})));
    if (vez !== rodada) return;
    const antes = new Map(visiveis().map(c => [c, c.getBoundingClientRect()]));
    cartoes.forEach(c => c.classList.toggle('fora', !passa(c, f)));
    saindo.forEach(a => a.cancel());
    visiveis().forEach((c, i) => {
      const a = antes.get(c), d = c.getBoundingClientRect();
      if (!a) return c.animate([{ opacity: 0, scale: .9, translate: '0 18px' }, { opacity: 1, scale: 1, translate: '0 0' }], { duration: 520, delay: i * 35, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
      const dx = a.left - d.left, dy = a.top - d.top;
      if (dx || dy) c.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }
  filtros.forEach(b => b.addEventListener('click', () => b.getAttribute('aria-pressed') !== 'true' && filtrar(b.dataset.filtro)));
  // Voltando de um jogo, o filtro escolhido continua.
  let guardado = null;
  try { guardado = sessionStorage.getItem('inicio.filtro'); } catch { /* sem armazenamento */ }
  if (guardado && guardado !== 'todos' && filtros.some(b => b.dataset.filtro === guardado && !b.hidden)) {
    filtros.forEach(b => b.setAttribute('aria-pressed', b.dataset.filtro === guardado));
    cartoes.forEach(c => c.classList.toggle('fora', !passa(c, guardado)));
  }
  pilula.style.transition = 'none';
  posicionaPilula();
  requestAnimationFrame(() => requestAnimationFrame(() => { pilula.style.transition = ''; }));
  document.fonts.ready.then(posicionaPilula);
  addEventListener('resize', posicionaPilula);

  // ---------- cartões que inclinam e a luz do fundo ----------
  const acende = c => c ? raiz.style.setProperty('--amb', getComputedStyle(c).getPropertyValue('--cor')) : raiz.style.removeProperty('--amb');
  let caixa = null;
  const segue = () => fino.matches && !calmo.matches;
  for (const c of cartoes) {
    c.addEventListener('pointerenter', () => {
      acende(c);
      if (!segue()) return;
      c.classList.add('mexendo');
      caixa = c.getBoundingClientRect();
    });
    c.addEventListener('pointermove', e => {
      if (!segue()) return;
      caixa ||= c.getBoundingClientRect();
      const px = Math.min(1, Math.max(0, (e.clientX - caixa.left) / caixa.width)), py = Math.min(1, Math.max(0, (e.clientY - caixa.top) / caixa.height));
      const s = c.style;
      s.setProperty('--mx', `${(px * 100).toFixed(1)}%`); s.setProperty('--my', `${(py * 100).toFixed(1)}%`);
      s.setProperty('--rx', `${((px - .5) * 9).toFixed(2)}deg`); s.setProperty('--ry', `${((.5 - py) * 7).toFixed(2)}deg`);
      s.setProperty('--px', (px - .5).toFixed(3)); s.setProperty('--py', (py - .5).toFixed(3));
    });
    c.addEventListener('pointerleave', () => {
      caixa = null;
      c.classList.remove('mexendo');
      for (const p of ['--mx', '--my', '--rx', '--ry', '--px', '--py']) c.style.removeProperty(p);
    });
    c.addEventListener('focus', () => acende(c));
  }
  addEventListener('scroll', () => { caixa = null; }, { passive: true });
  $('vitrine').addEventListener('pointerleave', () => acende(null));
  $('vitrine').addEventListener('focusout', e => { if (!$('vitrine').contains(e.relatedTarget)) acende(null); });

  // As setas do teclado andam entre os cartões, como numa grade.
  $('vitrine').addEventListener('keydown', e => {
    const lista = cartoes.filter(c => !c.classList.contains('fora')), i = lista.indexOf(document.activeElement);
    if (i < 0 || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    let alvo;
    if (e.key === 'ArrowLeft') alvo = lista[i - 1];
    else if (e.key === 'ArrowRight') alvo = lista[i + 1];
    else {
      const caixaDe = c => c.getBoundingClientRect(), a = caixaDe(lista[i]), meio = a.left + a.width / 2, desce = e.key === 'ArrowDown';
      const outros = lista.filter(c => desce ? caixaDe(c).top > a.top + 10 : caixaDe(c).top < a.top - 10);
      if (outros.length) {
        const linha = (desce ? Math.min : Math.max)(...outros.map(c => caixaDe(c).top));
        alvo = outros.filter(c => Math.abs(caixaDe(c).top - linha) < 10)
          .sort((p, q) => Math.abs(caixaDe(p).left + caixaDe(p).width / 2 - meio) - Math.abs(caixaDe(q).left + caixaDe(q).width / 2 - meio))[0];
      }
    }
    if (alvo) { e.preventDefault(); alvo.focus(); alvo.scrollIntoView({ block: 'nearest', behavior: calmo.matches ? 'auto' : 'smooth' }); }
  });

  // Tela cheia (na janela do aplicativo, o F11 faz o mesmo).
  if (!document.fullscreenEnabled) $('tela-cheia').hidden = true;
  $('tela-cheia').addEventListener('click', () => document.fullscreenElement ? document.exitFullscreen() : raiz.requestFullscreen().catch(() => {}));

  // Ao entrar num jogo, o cartão escolhido mergulha na tela (transição entre páginas, onde o navegador tem).
  addEventListener('pageswap', e => {
    if (!e.viewTransition) return;
    const url = e.activation?.entry?.url, pasta = url && new URL(url).pathname.split('/').filter(Boolean)[0];
    const c = pasta && cartao(pasta);
    if (c && !c.classList.contains('fora')) c.style.viewTransitionName = 'palco';
  });
}
