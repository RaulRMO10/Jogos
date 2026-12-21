// Histórico: evolução, onde você mais erra, tabela, CSV e análise de partidas de fora (PGN).
const RES = { v: 'Vitória', d: 'Derrota', e: 'Empate' };
const LICAO_LINK = { 'peça pendurada': 'licoes/soltas', 'garfo sofrido': 'licoes/garfo', 'mate sofrido': 'licoes/corredor', 'mate perdido': 'licoes/sufocado', 'princípio de abertura': 'aberturas', 'afogamento': 'licoes/dama' };
const TEMA_NOME = { 'peça pendurada': 'Deixar peça sem defesa', 'ameaça ignorada': 'Não ver a ameaça dele', 'garfo sofrido': 'Cair em garfo', 'mate sofrido': 'Deixar o rei exposto a mate', 'mate perdido': 'Não ver o próprio mate', 'ganho perdido': 'Deixar de ganhar material', 'perda de material': 'Perder material em sequência', 'princípio de abertura': 'Princípios de abertura', 'posição': 'Piorar a posição sem perder peça', 'afogamento': 'Afogar o rei', 'empate': 'Deixar empatar' };
const Historico = {
  entrar() { this.todas = false; this.desenha(); },
  sair() { $('#dica-graf').hidden = true; if (this.lendo) { this.lendo = null; Motor.limpar(); } },
  desenha() {
    const js = Dados.d.jogos, el = $('#pag-hist'), v = js.filter(j => j.res === 'v').length, media = a => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null);
    const pre = js.map(j => j.precisao).filter(x => x != null), ult = media(pre.slice(-10)), antes = pre.length >= 20 ? media(pre.slice(-20, -10)) : null, graves = media(js.slice(-10).map(j => (j.cont.grave || 0) * 10));
    const cab = `<div class="hist-cab"><h1>Histórico</h1><div class="hist-bts"></div></div>`;
    if (!js.length) {
      el.innerHTML = `${cab}<div class="vazia">${caraDoProfessor('pensa')}<p>Nenhuma partida ainda. Jogue a primeira, ou cole aqui uma que você jogou no chess.com ou no lichess, e eu analiso.</p></div>`;
      return App.botoes($('.hist-bts', el), [{ t: 'Analisar partida de fora', id: 'importar', principal: true, f: () => this.importar() }]);
    }
    const cabem = innerWidth < 600 ? 20 : 40, temas = {}; js.slice(-20).forEach(j => Object.entries(j.temas || {}).forEach(([k, n]) => (temas[k] = (temas[k] || 0) + n)));
    const tops = Object.entries(temas).sort((a, b) => b[1] - a[1]).slice(0, 5), maior = tops[0]?.[1] || 1;
    const abs = {}; js.forEach(j => { if (j.abertura) { const k = (j.cor === 'w' ? 'Brancas' : 'Pretas') + '|' + j.abertura.split(':')[0]; (abs[k] ||= { n: 0, v: 0, p: [] }).n++; if (j.res === 'v') abs[k].v++; if (j.precisao != null) abs[k].p.push(j.precisao); } });
    const linhas = [...js].reverse().slice(0, this.todas ? undefined : 15);
    el.innerHTML = `${cab}
      <dl class="numeros grandes"><div><dt>Partidas</dt><dd>${js.length}</dd></div><div><dt>Vitórias</dt><dd>${v}<small> (${Math.round((v / js.length) * 100)}%)</small></dd></div>
        <div><dt>Precisão nas últimas 10</dt><dd>${ult ?? '–'}<small>%${antes != null ? ` (${ult >= antes ? '+' : ''}${ult - antes} em relação às 10 anteriores)` : ''}</small></dd></div>
        <div><dt>Erros graves por partida</dt><dd>${(graves / 10).toFixed(1).replace('.', ',')}</dd></div><div><dt>Tempo pensando</dt><dd>${tempoTxt(js.reduce((s, j) => s + (j.tempo || 0), 0))}</dd></div></dl>
      <section class="quadro"><h2>Sua evolução</h2><p class="sub">Últimas ${Math.min(cabem, js.length)} partidas. Passe o mouse ou toque para ver cada uma.</p><div id="evolucao"></div>
        <p class="legenda"><span><i class="lg-linha"></i>Precisão</span><span><i class="lg-v"></i>Vitória</span><span><i class="lg-n"></i>Derrota ou empate</span></p></section>
      <div class="duas"><section class="quadro"><h2>Onde você mais erra</h2>${tops.length ? `<ul class="barras">${tops.map(([k, n]) => `<li><span>${TEMA_NOME[k] || k}</span><b>${n}</b><i><u style="width:${(n / maior) * 100}%"></u></i>${LICAO_LINK[k] ? `<a href="#${LICAO_LINK[k]}">Treinar isso</a>` : ''}</li>`).join('')}</ul>` : '<p class="vazio">Sem erros nas últimas partidas.</p>'}</section>
      <section class="quadro"><h2>Suas aberturas</h2><div class="rola"><table><thead><tr><th>Abertura</th><th>Cor</th><th class="n">Vitórias</th><th class="n">Precisão</th></tr></thead><tbody>${Object.entries(abs).sort((a, b) => b[1].n - a[1].n).slice(0, 6).map(([k, a]) => { const [c, n] = k.split('|'); return `<tr><td>${esc(n)}</td><td>${c}</td><td class="n">${a.v} de ${a.n}</td><td class="n">${media(a.p) ?? '–'}%</td></tr>`; }).join('')}</tbody></table></div></section></div>
      <section class="quadro"><h2>Partidas</h2><div class="rola"><table class="tb-jogos"><thead><tr><th>Data</th><th>Adversário</th><th>Cor</th><th>Resultado</th><th class="n">Precisão</th><th class="n">Erros</th><th class="n">Tempo</th><th>Abertura</th><th><span class="so-leitor">Rever</span></th></tr></thead><tbody>
        ${linhas.map(j => `<tr><td>${new Date(j.data).toLocaleDateString('pt-BR')}</td><td>${j.nivel ? `${NIVEIS[j.nivel - 1].nome} (${j.nivel})` : esc(j.rival || 'Partida de fora')}</td><td>${j.cor === 'w' ? 'Brancas' : 'Pretas'}</td><td><b class="res ${j.res}">${RES[j.res]}</b></td><td class="n">${j.precisao ?? '–'}%</td><td class="n">${(j.cont.erro || 0) + (j.cont.grave || 0)}</td><td class="n">${j.tempo ? tempoTxt(j.tempo) : '–'}</td><td>${esc(j.abertura || '–')}</td><td>${j.det ? `<a href="#revisao/${j.id}">Rever</a>` : ''}</td></tr>`).join('')}</tbody></table></div>${js.length > linhas.length ? '<button type="button" class="bt" id="mais">Mostrar todas</button>' : ''}</section>`;
    App.botoes($('.hist-bts', el), [{ t: 'Analisar partida de fora', id: 'importar', principal: true, f: () => this.importar() }, { t: 'Baixar CSV', id: 'csv', f: () => this.baixar() }, { t: 'Apagar tudo', id: 'apagar', f: () => this.apagar() }]);
    el.insertAdjacentHTML('beforeend', '<p class="creditos">Os dados ficam só neste navegador. Análise: Stockfish 18 (GPL-3.0). Peças: Cburnett, Wikimedia Commons (CC BY-SA 3.0). Regras: chess.js (BSD-2).</p>');
    if ($('#mais')) $('#mais').onclick = () => { this.todas = true; this.desenha(); };
    this.grafico(js.slice(-cabem));
  },
  // Dois gráficos com o mesmo eixo de partidas: precisão em cima, nível do adversário embaixo.
  grafico(js) {
    const el = $('#evolucao'), W = Math.max(320, el.clientWidth), M = 40, H1 = 150, H2 = 74, n = js.length, passo = (W - M - 10) / Math.max(n, 8), x = i => M + passo * (i + 0.5), y = v => 10 + (1 - v / 100) * (H1 - 20), yb = v => H1 + 24 + (1 - v / 10) * H2;
    const pts = js.map((j, i) => ({ i, j })).filter(p => p.j.precisao != null), lb = Math.min(22, passo - 2);
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H1 + H2 + 34}" width="${W}" height="${H1 + H2 + 34}" role="img" aria-label="Precisão e nível do adversário nas últimas partidas. Os mesmos números estão na tabela abaixo.">
      ${[0, 50, 100].map(v => `<line class="grade" x1="${M}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}"/><text x="${M - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('')}
      <path class="linha" d="${pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i)} ${y(p.j.precisao)}`).join('')}"/>${pts.map(p => `<circle class="ponto" cx="${x(p.i)}" cy="${y(p.j.precisao)}" r="4"/>`).join('')}
      <text x="${M}" y="${H1 + 14}">Nível do adversário</text>${[0, 5, 10].map(v => `<line class="grade" x1="${M}" x2="${W - 6}" y1="${yb(v)}" y2="${yb(v)}"/><text x="${M - 6}" y="${yb(v) + 4}" text-anchor="end">${v}</text>`).join('')}
      ${js.map((j, i) => (j.nivel ? `<path class="${j.res === 'v' ? 'bv' : 'bn'}" d="M${x(i) - lb / 2} ${yb(0)}V${yb(j.nivel) + 3}q0-3 3-3H${x(i) + lb / 2 - 3}q3 0 3 3V${yb(0)}Z"/>` : '')).join('')}
      <line class="cursor" id="ev-cur" y1="6" y2="${yb(0)}" visibility="hidden"/><rect id="ev-pega" x="${M}" y="0" width="${W - M}" height="${H1 + H2 + 30}" fill="transparent"/></svg>`;
    const p = $('#ev-pega'), d = $('#dica-graf'), cur = $('#ev-cur');
    p.onpointermove = e => {
      const r = p.ownerSVGElement.getBoundingClientRect(), i = Math.max(0, Math.min(n - 1, Math.floor((((e.clientX - r.left) / r.width) * W - M) / passo))), j = js[i];
      cur.setAttribute('visibility', 'visible'); cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i));
      d.hidden = false; d.innerHTML = `<b>${j.precisao ?? '–'}% de precisão</b><br>${RES[j.res]} contra ${j.nivel ? `${NIVEIS[j.nivel - 1].nome}, nível ${j.nivel}` : esc(j.rival || 'adversário de fora')}<br>${new Date(j.data).toLocaleDateString('pt-BR')}`;
      d.style.left = Math.min(innerWidth - d.offsetWidth - 8, Math.max(8, e.clientX - d.offsetWidth / 2)) + 'px'; d.style.top = Math.max(8, e.clientY - d.offsetHeight - 14) + 'px';
    };
    p.onpointerleave = () => { d.hidden = true; cur.setAttribute('visibility', 'hidden'); };
  },
  csv() {
    const c = v => (/[;"\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : (v ?? ''));
    return '\ufeff' + [['Data', 'Hora', 'Adversário', 'Nível (1 a 10)', 'Cor', 'Resultado', 'Motivo', 'Precisão (%)', 'Precisão dele (%)', 'Imprecisões', 'Erros', 'Erros graves', 'Tempo pensando (s)', 'Lances', 'Dicas', 'Lances voltados', 'Abertura', 'Professor'],
      ...Dados.d.jogos.map(j => { const t = new Date(j.data); return [t.toLocaleDateString('pt-BR'), t.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), j.nivel ? NIVEIS[j.nivel - 1].nome : j.rival || 'Partida de fora', j.nivel, j.cor === 'w' ? 'Brancas' : 'Pretas', RES[j.res], j.motivo, j.precisao, j.precisaoDele, j.cont.imprecisao || 0, j.cont.erro || 0, j.cont.grave || 0, j.tempo ? Math.round(j.tempo / 1000) : '', j.lances, j.ajudas ?? '', j.voltas ?? '', j.abertura, MODOS[j.modo]?.nome || '']; })].map(l => l.map(c).join(';')).join('\r\n');
  },
  baixar() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([this.csv()], { type: 'text/csv' })); a.download = `xadrez-historico-${new Date().toLocaleDateString('sv')}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  async apagar() {
    if ((await App.perguntar('Apagar o histórico?', '<p>Somem as partidas e a fila de erros. O progresso das aberturas e das lições fica. Não dá para desfazer.</p>', [['', 'Cancelar'], ['sim', 'Apagar', 1]])) !== 'sim') return;
    Dados.d.jogos = []; Dados.d.erros = []; Dados.gravar(); App.contaErros(); this.desenha();
  },

  // ---------- partida de fora ----------
  async importar(texto = '', erro = '') {
    const r = await App.perguntar('Analisar partida de fora', `<p>No chess.com ou no lichess, abra a partida, copie o PGN e cole aqui.</p><textarea name="pgn" id="pgn" rows="7" aria-label="PGN da partida" placeholder="1. e4 e5 2. Nf3 Nc6 ...">${esc(texto)}</textarea>${erro ? `<p class="erro-form" role="alert">${erro}</p>` : ''}
      <fieldset class="segm"><legend>Você jogou de</legend><label><input type="radio" name="lado" value="w" checked><span>Brancas</span></label><label><input type="radio" name="lado" value="b"><span>Pretas</span></label></fieldset>`, [['', 'Cancelar'], ['ok', 'Analisar', 1]]);
    if (r !== 'ok') return;
    const pgn = $('#pgn').value.trim(), cor = $('#dlg [name=lado]:checked').value, c = new Chess();
    let ms, cab;
    try { c.loadPgn(pgn.replace(/\[%[^\]]*\]/g, '')); ms = c.history({ verbose: true }); cab = c.getHeaders(); } catch { ms = []; }
    if (ms.length < 4) return this.importar(pgn, 'Não consegui ler essa partida. Confira se o PGN está completo, com os lances.');
    return this.analisa(ms, cab, cor, c);
  },
  async analisa(ms, cab, cor, c) {
    const f = (this.lendo = {}), el = $('#pag-hist'), lances = ms.map(m => ({ uci: m.from + m.to + (m.promotion || ''), san: m.san, m: enxuto(m), antes: m.before, depois: m.after }));
    el.innerHTML = `<div class="vazia">${caraDoProfessor('pensa')}<p id="lendo-t">Lendo a partida…</p><div class="trilho"><i id="lendo-b"></i></div></div>`;
    for (let i = 0; i < lances.length; i++) {
      const v = await julgar(lances, i, 350);
      if (f !== this.lendo) return;
      if (v && lances[i].m.color === cor) Erros.guardar(lances[i], v, cor);
      $('#lendo-t').textContent = `Analisando lance ${i + 1} de ${lances.length}…`; $('#lendo-b').style.width = ((i + 1) / lances.length) * 100 + '%';
    }
    this.lendo = null;
    const rr = cab.Result, res = c.isCheckmate() ? (c.turn() === cor ? 'd' : 'v') : rr === '1-0' ? (cor === 'w' ? 'v' : 'd') : rr === '0-1' ? (cor === 'b' ? 'v' : 'd') : 'e', limpo = t => (t && !/^\?+$/.test(t) ? t : '');
    const reg = { id: Date.now(), data: new Date().toISOString(), cor, nivel: null, modo: 'fora', rival: limpo(cor === 'w' ? cab.Black : cab.White) || 'Partida de fora', res, motivo: c.isCheckmate() ? 'Xeque-mate' : 'Partida de fora', tempo: 0, lances: lances.filter(l => l.m.color === cor).length, abertura: Livro.nome(lances.map(l => l.depois)), fenIni: ms[0].before, ...resumir(lances, cor) };
    Dados.d.jogos.push(reg); Dados.gravar(); App.contaErros(); App.ir('revisao/' + reg.id);
  },
};
