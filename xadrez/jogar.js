// Partida contra o computador com o professor do lado, e a revisão de partidas já jogadas.
const MODOS = {
  ensinar: { nome: 'Ensinar', texto: 'Para a partida quando você erra, explica o problema e deixa tentar de novo.' },
  comentar: { nome: 'Só comentar', texto: 'Comenta cada lance, mas o jogo segue.' },
  silencioso: { nome: 'No escuro', texto: 'Nenhum aviso, nenhuma dica, sem barra. A análise aparece só no fim.' },
};
const RUINS = ['imprecisao', 'erro', 'grave'];
const enxuto = m => ({ from: m.from, to: m.to, piece: m.piece, color: m.color, san: m.san, ...(m.captured && { captured: m.captured }) });

// Julga o lance i de uma lista [{ antes, depois, uci, m }]. O resultado fica guardado no próprio lance.
async function julgar(lances, i, ms = 1000) {
  const l = lances[i], hist = lances.slice(0, i).map(x => x.m);
  if (l.v) return l.v;
  const c = new Chess(l.depois), a = Motor.analisar(l.antes, { ms }), d = c.isGameOver() ? { linhas: [] } : Motor.analisar(l.depois, { ms });
  const antes = await a, depois = Array.isArray(await d) ? await d : (await d)?.linhas;
  if (!antes?.length || !depois || (!depois.length && !c.isGameOver())) return null;
  return (l.v = Analise.avaliar({ antes: { fen: l.antes, linhas: antes }, depois: { fen: l.depois, linhas: depois }, uci: l.uci, historico: hist, livro: !!Livro.acha(l.antes, l.uci) }));
}
// Resumo de uma partida julgada, pronto para o histórico.
function resumir(lances, cor, primeiras = {}) {
  const lado = c => {
    const v = lances.map((l, i) => (l.m.color === c && !l.pre ? (c === cor && primeiras[i]?.antes === l.antes ? primeiras[i].v : l.v) : null)).filter(Boolean), cont = {};
    v.forEach(x => (cont[x.classe] = (cont[x.classe] || 0) + 1));
    return { precisao: Analise.precisao(v.map(x => x.perda)), cont, v };
  };
  const eu = lado(cor), ele = lado(outraCor(cor)), temas = {};
  eu.v.filter(x => RUINS.includes(x.classe)).forEach(x => x.temas.forEach(t => (temas[t] = (temas[t] || 0) + 1)));
  const det = lances.map((l, i) => {
    const v = l.v, a = v && (l.m.color === 'w' ? v.avaliacao : Analise.vira(v.avaliacao)), pr = primeiras[i];
    return { u: l.uci, s: l.san, ...(v && { c: v.classe, p: v.perda, w: Math.round(Analise.chance(a)), t: v.textos.join(' '), ...(!v.igual && { b: v.melhor, bs: v.melhorSan, r: v.resposta }) }), ...(pr && pr.antes === l.antes && pr.san !== l.san && pr.v && { q: pr.san }) };
  });
  return { precisao: eu.precisao, precisaoDele: ele.precisao, cont: eu.cont, contDele: ele.cont, temas, det };
}

const Jogar = {
  p: null,
  entrar() {
    if (this.pedido) { const x = this.pedido; this.pedido = this.p = Dados.d.emCurso = null; return this.montar(x); }
    if (!this.p && Dados.d.emCurso) this.retomar();
    this.p ? this.tela() : this.montar();
  },
  sair() { this.guardar(); this.t0 = 0; },
  // Outra tela pede uma partida a partir de uma posição.
  async propor(x) {
    const aberta = this.p ? !this.p.fim && this.p.lances.length : Dados.d.emCurso;
    if (aberta && (await App.perguntar('Trocar de partida?', '<p>Você tem uma partida em andamento. Começar outra descarta essa.</p>', [['', 'Manter a atual'], ['sim', 'Começar outra', 1]])) !== 'sim') return;
    this.ficha = {}; this.pedido = x; App.ir('jogar');
  },
  guardar() {
    const p = this.p;
    if (p && !p.fim) { if (this.t0) { p.tempo += performance.now() - this.t0; this.t0 = performance.now(); } Dados.d.emCurso = p.lances.length ? p : null; Dados.gravar(); }
  },
  retomar() {
    try {
      const p = Dados.d.emCurso, j = new Chess(p.fenIni);
      for (const l of p.lances) j.move({ from: l.uci.slice(0, 2), to: l.uci.slice(2, 4), promotion: l.uci[4] });
      this.p = p; this.j = j; this.ficha = {}; this.fala = {}; this.parado = false; this.retomada = true;
    } catch { Dados.d.emCurso = null; }
  },

  // ---------- escolha da partida ----------
  montar(extra) {
    App.fase('lista'); this.p = null;
    const d = Dados.d, fen = extra?.fen || new Chess().fen();
    App.tab.girar(extra?.cor || (d.cor === 'b' ? 'b' : 'w')); App.tab.mostrar(fen, { quem: null }); App.barra(null); App.jogadores();
    App.falar(extra ? extra.texto : TOQUES[Math.floor(Math.random() * TOQUES.length)], { humor: 'feliz' });
    const placar = NIVEIS.map((_, i) => { const v = d.jogos.filter(j => j.nivel === i + 1); return { v: v.filter(j => j.res === 'v').length, n: v.length }; });
    const segm = (nome, rot, itens, atual) => `<fieldset class="segm linha-f"><legend>${rot}</legend><div>${itens.map(([v, t]) => `<label><input type="radio" name="${nome}" value="${v}" ${v === atual ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>`;
    const c = App.corpo(`<fieldset class="niveis"><legend>${extra ? 'Jogar desta posição contra' : 'Escolha o adversário'}</legend><div>${NIVEIS.map((n, i) => `<label><input type="radio" name="nivel" value="${i + 1}" ${i + 1 === d.nivel ? 'checked' : ''}><b>${i + 1}</b><span>${n.nome}</span></label>`).join('')}</div></fieldset><p class="sobre" id="sobre-nivel"></p>
      ${extra ? '' : segm('cor', 'Suas peças', [['w', 'Brancas'], ['b', 'Pretas'], ['s', 'Sorteio']], d.cor)}${segm('modo', 'Professor', Object.entries(MODOS).map(([k, m]) => [k, m.nome]), d.modo)}<p class="sobre" id="sobre-modo"></p>`);
    const conta = () => { const q = placar[d.nivel - 1]; $('#sobre-nivel').textContent = NIVEIS[d.nivel - 1].texto + (q.n ? ` Você ganhou ${q.v} de ${q.n}.` : ''); $('#sobre-modo').textContent = MODOS[d.modo].texto; };
    conta();
    c.onchange = e => { const t = e.target; d[t.name] = t.name === 'nivel' ? +t.value : t.value; Dados.gravar(); conta(); if (t.name === 'cor' && t.value !== 's') App.tab.girar(t.value); };
    App.acoes([{ t: 'Começar partida', principal: true, id: 'comecar', f: () => this.comecar({ ...(extra || {}), nivel: d.nivel, modo: d.modo, cor: extra?.cor || (d.cor === 's' ? 'wb'[Math.floor(Math.random() * 2)] : d.cor) }) }]);
  },
  comecar({ nivel, modo, cor, fenIni, anteriores = [] }) {
    Motor.limpar();
    const j = new Chess(fenIni || undefined);
    this.p = { id: Date.now(), nivel, modo, cor, fenIni: j.fen(), lances: [], primeiras: {}, ajudas: 0, voltas: 0, tempo: 0, fim: null };
    this.j = j; this.ficha = {}; this.fala = {}; this.parado = false; this.retomada = false; this.t0 = 0;
    for (const u of anteriores) this.registra(u, 0, true);
    if (App.atual !== this) return App.ir('jogar');
    this.tela();
  },
  registra(uci, ms = 0, pre = false) {
    const antes = this.j.fen(), m = this.j.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    const l = { uci, san: m.san, m: enxuto(m), antes, depois: this.j.fen(), ms: Math.round(ms), ...(pre && { pre: true }) };
    this.p.lances.push(l);
    return l;
  },

  // ---------- a partida ----------
  tela() {
    App.fase('tab'); App.tab.girar(this.p.cor);
    if (this.p.fim) return this.resultado();
    if (!this.p.lances.length || this.retomada) {
      const cor = this.p.cor === 'w' ? 'brancas' : 'pretas';
      this.fala = { aviso: this.retomada ? 'Continuando de onde você parou.' : this.p.modo === 'silencioso' ? `Você joga de ${cor}. Vou só anotar. No fim a gente conversa.` : `Você joga de ${cor}. Vou comentar os lances. Se travar, peça uma dica.` };
      this.retomada = false;
    }
    if (this.parado && this.reparar) return this.reparar();
    this.desenha(); this.vez();
  },
  desenha() {
    const p = this.p, u = p.lances.at(-1), quem = !p.fim && !this.parado && this.j.turn() === p.cor ? p.cor : null;
    App.tab.mostrar(this.j.fen(), { quem, ultimo: u && [u.m.from, u.m.to] });
    App.jogadores({ [p.cor]: 'Você', [outraCor(p.cor)]: `${NIVEIS[p.nivel - 1].nome}, nível ${p.nivel}` }, this.j.fen());
    this.papel(); this.rodape();
  },
  // Abertura e lista de lances. Separado do tabuleiro para não atrapalhar quem está arrastando uma peça.
  papel() {
    const p = this.p, ab = Livro.nome(p.lances.map(l => l.depois)), escuro = p.modo === 'silencioso';
    const ini = p.fenIni.split(' ');
    App.corpo(`<p class="abertura">${ab ? esc(ab) : p.lances.length ? 'Fora das aberturas conhecidas' : MODOS[p.modo].nome}</p>${App.lista(p.lances.map(l => ({ san: l.san, classe: !escuro && !l.pre && l.v ? l.v.classe : '' })), p.lances.length - 1, ini[1], +ini[5]) || '<p class="vazio">Os lances aparecem aqui.</p>'}`)
      .onclick = e => { const b = e.target.closest('[data-i]'); if (b) this.espia(+b.dataset.i); };
    App.aoFim('#corpo');
  },
  rodape() {
    const p = this.p, minha = !this.parado && this.j.turn() === p.cor, claro = p.modo !== 'silencioso';
    App.acoes([
      claro && { t: ['Dica', 'Mais uma dica', 'Mostrar lance'][this.grau || 0] || 'Dica', id: 'dica', off: !minha || (this.grau || 0) > 2, f: () => this.dica() },
      claro && { t: 'Voltar lance', id: 'voltar', off: !p.lances.some(l => l.m.color === p.cor && !l.pre), f: () => this.volta() },
      { t: 'Girar', id: 'girar', f: () => { App.tab.girar(); this.desenha(); } },
      { t: 'Desistir', id: 'desistir', f: () => this.desiste() },
    ]);
  },
  // Clique num lance antigo: mostra a posição e volta sozinho no próximo lance.
  espia(i) {
    const p = this.p, l = p.lances[i], fim = i === p.lances.length - 1;
    if (fim) { this.desenha(); this.conversa(); return; }
    App.tab.mostrar(l.depois, { quem: null, ultimo: [l.m.from, l.m.to] });
    document.querySelectorAll('#corpo [data-i]').forEach(b => b.toggleAttribute('aria-current', +b.dataset.i === i));
    this.olhando = i;
    if (l.v && p.modo !== 'silencioso' && !l.pre) App.falar({ selo: l.v.classe, texto: [...l.v.textos, l.v.resposta].join(' ') });
    App.acoes([{ t: 'Voltar para a partida', principal: true, f: () => { this.olhando = null; this.desenha(); this.conversa(); } }]);
  },
  tecla(e) {
    const p = this.p;
    if (!p || p.fim || this.parado || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const n = p.lances.length - 1, i = (this.olhando ?? n) + (e.key === 'ArrowLeft' ? -1 : 1);
    if (i < 0 || i > n) return;
    this.olhando = i === n ? null : i; this.espia(i);
  },
  conversa() {
    const { meu, dele, aviso, chance, dica } = this.fala, p = this.p, v = [];
    if (aviso) v.push(aviso);
    if (meu) v.push({ selo: meu.classe, texto: meu.dito });
    if (dele) v.push({ texto: dele, fraco: !!meu });
    if (chance) v.push('Esse lance dele abriu uma chance. Procure.');
    if (dica) v.push('Dica: ' + dica);
    if (this.j.inCheck() && this.j.turn() === p.cor && p.modo !== 'silencioso') v.push('Você está em xeque.');
    if (v.length) App.falar(v, { humor: dica ? 'pensa' : meu ? (RUINS.includes(meu.classe) ? 'alerta' : ['melhor', 'otimo', 'teoria'].includes(meu.classe) ? 'feliz' : 'normal') : 'normal' });
  },
  async vez() {
    const p = this.p, f = (this.ficha = {}), fen = this.j.fen();
    this.grau = 0; this.fala.dica = null; this.olhando = null;
    if (this.j.isGameOver()) return this.terminar();
    this.rodape(); this.conversa();
    const an = Motor.analisar(fen);
    an.then(l => { if (l && f === this.ficha && p.modo !== 'silencioso' && App.atual === this) App.barra(l[0], this.j.turn()); });
    if (this.j.turn() === p.cor) {
      this.t0 = performance.now();
      const i = p.lances.length - 1;
      // Se o adversário errou, o professor avisa que há algo a procurar, sem dizer o quê.
      if (i >= 0 && !p.lances[i].pre) julgar(p.lances, i).then(v => { if (v && f === this.ficha && p.modo === 'ensinar' && ['erro', 'grave'].includes(v.classe) && !this.parado && this.olhando == null) { this.fala.chance = true; this.conversa(); } });
      return;
    }
    this.t0 = 0;
    const espera = new Promise(r => setTimeout(r, 550));
    const n = NIVEIS[p.nivel - 1], livro = p.lances.length < 16 && Math.random() < n.livro ? Livro.sorteia(fen) : null;
    const uci = livro || (await Motor.jogar(fen, p.nivel));
    await espera;
    if (f !== this.ficha || !uci) return;
    const l = this.registra(uci), txt = livro && Livro.acha(fen, uci)?.texto, pq = Analise.motivos(l.antes, uci, p.lances.at(-2)?.m);
    Som.lance(l.m);
    if (p.modo !== 'silencioso') this.fala = { meu: this.fala.meu, dele: `Ele jogou ${Analise.pt(l.san)}: ${txt || (pq.length ? Analise.junta(pq.slice(0, 2)) + '.' : 'sem ameaça imediata.')}` };
    this.guardar();
    if (App.atual !== this) return;
    this.desenha(); this.vez();
  },
  async aoJogar(uci) {
    const p = this.p;
    if (!p || p.fim || this.parado || this.j.turn() !== p.cor || this.olhando != null) return;
    const ms = this.t0 ? performance.now() - this.t0 : 0, f = (this.ficha = {});
    this.t0 = 0; p.tempo += ms;
    const l = this.registra(uci, ms), i = p.lances.length - 1;
    Som.lance(l.m);
    this.fala = {}; this.desenha();
    const veredito = julgar(p.lances, i).then(v => {
      if (!v) return null;
      v.dito = [Livro.acha(l.antes, uci)?.texto || v.textos.join(' '), v.resposta].filter(Boolean).join(' ');
      // Só a primeira tentativa em cada posição conta para a precisão.
      if (p.primeiras[i]?.antes !== l.antes) { p.primeiras[i] = { antes: l.antes, san: l.san, v }; Erros.guardar(l, v, p.cor); }
      return v;
    });
    if (p.modo === 'ensinar' && !this.j.isGameOver()) {
      const t = setTimeout(() => f === this.ficha && App.falar('Deixa eu ver…', { humor: 'pensa' }), 250), v = await veredito;
      clearTimeout(t);
      if (f !== this.ficha) return;
      if (v && ['erro', 'grave'].includes(v.classe)) return this.para(l, v);
      this.fala.meu = v; this.marcaClasse();
    } else if (p.modo === 'comentar') veredito.then(v => { if (v && this.p === p && p.lances[i] === l && p.lances.length <= i + 2) { this.fala.meu = v; this.marcaClasse(); if (App.atual === this && this.olhando == null && !p.fim) this.conversa(); } });
    this.guardar(); this.vez();
  },
  marcaClasse() { if (App.atual === this && this.olhando == null && !this.p.fim) this.papel(); },
  // O professor segura a partida num erro.
  para(l, v) {
    this.parado = true; Som.errado(); this.reparar = () => this.para(l, v);
    const fala = (blocos, bts) => App.falar(blocos, { humor: 'alerta', botoes: bts });
    const libera = () => { this.parado = false; };
    const desfaz = () => { this.j.undo(); this.p.lances.pop(); };
    this.desenha(); App.acoes([]);
    App.tab.marcar({ [l.m.to]: v.classe });
    if (v.avaliacao) App.barra(v.avaliacao, this.p.cor);
    const seguir = { t: 'Seguir assim', id: 'seguir', f: () => { libera(); this.fala = { meu: v }; this.desenha(); this.vez(); } };
    const denovo = { t: 'Tentar de novo', id: 'denovo', principal: true, f: () => { desfaz(); libera(); this.fala = { aviso: 'Tente outra ideia. ' + v.textos.join(' ') }; this.desenha(); this.vez(); } };
    fala({ selo: v.classe, texto: `${Analise.pt(v.san)}. ${v.textos.join(' ')}` }, [denovo, { t: 'Ver resposta', id: 'resposta', f: () => {
      const { from, to } = Analise.joga(l.antes, v.melhor).m;
      App.tab.mostrar(l.antes, { quem: null }); App.tab.setas([{ de: l.m.from, para: l.m.to, cor: MARCA.jogado }, { de: from, para: to, cor: MARCA.melhor }]);
      fala({ texto: v.resposta }, [{ t: `Jogar ${Analise.pt(v.melhorSan)}`, id: 'jogar-melhor', principal: true, f: () => { desfaz(); libera(); this.p.ajudas++; this.desenha(); this.aoJogar(v.melhor); } }, seguir]);
    } }, seguir]);
  },
  async dica() {
    const p = this.p, f = this.ficha, fen = this.j.fen();
    if (this.grau > 2) return;
    this.grau++; p.ajudas++; this.rodape();
    const linhas = await Motor.analisar(fen);
    if (!linhas || f !== this.ficha) return;
    const d = Analise.dica(fen, linhas, this.grau, p.lances.at(-1)?.m);
    this.fala.dica = d.texto; this.conversa();
    if (d.casa) App.tab.marcar({ [d.casa]: 'dica' });
    if (d.seta) App.tab.setas([{ de: d.seta[0], para: d.seta[1], cor: MARCA.dica }]);
  },
  volta() {
    const p = this.p;
    this.ficha = {}; p.voltas++;
    do { this.j.undo(); p.lances.pop(); } while (this.j.turn() !== p.cor && p.lances.length && !p.lances.at(-1).pre);
    this.fala = { aviso: 'Voltei. Pense com calma.' };
    this.guardar(); this.desenha(); this.vez();
  },
  async desiste() {
    const p = this.p, meus = p.lances.filter(l => l.m.color === p.cor && !l.pre).length;
    if (meus && (await App.perguntar('Desistir desta partida?', '<p>Ela entra no histórico como derrota, com a análise completa.</p>', [['', 'Continuar jogando'], ['sim', 'Desistir', 1]])) !== 'sim') return;
    if (meus < 3) { this.ficha = {}; Motor.limpar(); Dados.d.emCurso = null; Dados.gravar(); return this.montar(); }
    this.terminar('desistiu');
  },

  // ---------- fim ----------
  async terminar(motivo) {
    const p = this.p, j = this.j;
    this.ficha = {}; this.parado = false; this.olhando = null;
    if (this.t0) { p.tempo += performance.now() - this.t0; this.t0 = 0; }
    p.fim = motivo ? { res: 'd', motivo: 'Você desistiu' }
      : j.isCheckmate() ? { res: j.turn() === p.cor ? 'd' : 'v', motivo: 'Xeque-mate' }
      : { res: 'e', motivo: j.isStalemate() ? 'Rei afogado' : j.isThreefoldRepetition() ? 'Posição repetida três vezes' : j.isInsufficientMaterial() ? 'Sem peças para dar mate' : 'Cinquenta lances sem captura' };
    this.desenha(); App.acoes([]); App.barra(null);
    if (p.fim.res === 'v') { App.festa(); Som.toca([[523, 0.12], [659, 0.12], [784, 0.12], [1047, 0.35]]); }
    const falta = p.lances.filter(l => !l.v && !l.pre).length;
    if (falta) App.falar('Fim de jogo. Estou revendo a partida inteira…', { humor: 'pensa' });
    for (let i = 0; i < p.lances.length; i++) {
      if (p.lances[i].pre) continue;
      await julgar(p.lances, i, 600);
      if (falta > 6 && App.atual === this && this.p === p) $('#balao').textContent = `Estou revendo a partida: lance ${i + 1} de ${p.lances.length}.`;
    }
    p.lances.forEach((l, i) => { if (l.m.color === p.cor && l.v && !p.primeiras[i]) p.primeiras[i] = { antes: l.antes, san: l.san, v: l.v }; });
    const r = resumir(p.lances, p.cor, p.primeiras);
    p.reg = { id: p.id, data: new Date(p.id).toISOString(), cor: p.cor, nivel: p.nivel, modo: p.modo, ...p.fim, tempo: Math.round(p.tempo), lances: p.lances.filter(l => l.m.color === p.cor && !l.pre).length, abertura: Livro.nome(p.lances.map(l => l.depois)), ajudas: p.ajudas, voltas: p.voltas, fenIni: p.fenIni, ...r };
    Dados.d.jogos.push(p.reg); Dados.d.emCurso = null; Dados.gravar(); App.contaErros();
    if (App.atual === this && this.p === p) this.resultado();
  },
  resultado() {
    const p = this.p, r = p.reg, d = Dados.d;
    if (!r) return;
    const u = p.lances.at(-1);
    App.tab.mostrar(this.j.fen(), { quem: null, ultimo: u && [u.m.from, u.m.to] });
    App.jogadores({ [p.cor]: 'Você', [outraCor(p.cor)]: `${NIVEIS[p.nivel - 1].nome}, nível ${p.nivel}` }, this.j.fen());
    const ruins = (r.cont.erro || 0) + (r.cont.grave || 0);
    App.falar([{ v: 'Vitória!', d: 'Não foi dessa vez.', e: 'Empate.' }[r.res] + ` ${r.motivo}.`, oQueTreinar(r.temas) || (ruins ? 'Reveja os erros: é ali que se aprende.' : 'Partida limpa, sem erro feio.')], { humor: r.res === 'v' ? 'feliz' : 'normal' });
    App.corpo(`<h1>${{ v: 'Você ganhou', d: 'Você perdeu', e: 'Empate' }[r.res]}</h1>${numeros(r)}${contagem(r)}`);
    const sobe = r.res === 'v' && p.nivel < NIVEIS.length, cfg = { modo: p.modo, cor: d.cor === 's' ? 'wb'[Math.floor(Math.random() * 2)] : p.cor };
    App.acoes([
      sobe && { t: `Subir para o nível ${p.nivel + 1}`, id: 'subir', principal: true, f: () => { d.nivel = p.nivel + 1; Dados.gravar(); this.comecar({ ...cfg, nivel: p.nivel + 1 }); } },
      { t: 'Rever a partida', id: 'rever', principal: !sobe, f: () => App.ir('revisao/' + r.id) },
      { t: 'Revanche', id: 'revanche', f: () => this.comecar({ ...cfg, nivel: p.nivel }) },
      { t: 'Mudar opções', id: 'opcoes', f: () => this.montar() },
    ]);
  },
};

// ---------- pedaços usados no fim da partida e na revisão ----------
const LICAO_DO_TEMA = {
  'peça pendurada': 'Você deixou peças sem defesa. Antes de soltar o lance, olhe o que ficou desprotegido.', 'ameaça ignorada': 'Você deixou passar ameaças dele. Pergunte sempre: por que ele jogou isso?',
  'garfo sofrido': 'Você caiu em garfo. Cuidado com peças em casas que um cavalo alcança num salto só.', 'mate sofrido': 'O perigo foi o seu rei. Roque cedo e abra uma janela para ele respirar.',
  'mate perdido': 'Você teve mate e não viu. Olhe todos os xeques antes de qualquer outro lance.', 'ganho perdido': 'Você deixou de ganhar material. Olhe todas as capturas, até as que parecem estranhas.',
  'perda de material': 'Você perdeu material em sequência de lances. Tente calcular a resposta dele e a sua próxima.', 'princípio de abertura': 'Faltou capricho na abertura. Desenvolva, dispute o centro e roque.', 'afogamento': 'Você afogou o rei. Na vantagem, confira se ele ainda tem lance.',
};
const GRAVIDADE = Object.keys(LICAO_DO_TEMA);
const oQueTreinar = temas => { const t = Object.entries(temas || {}).filter(([k]) => LICAO_DO_TEMA[k]).sort((a, b) => b[1] - a[1] || GRAVIDADE.indexOf(a[0]) - GRAVIDADE.indexOf(b[0]))[0]; return t ? LICAO_DO_TEMA[t[0]] : ''; };
const numeros = r => `<dl class="numeros"><div><dt>Sua precisão</dt><dd>${r.precisao ?? '–'}<small>%</small></dd></div>${r.precisaoDele != null ? `<div><dt>Precisão dele</dt><dd>${r.precisaoDele}<small>%</small></dd></div>` : ''}${r.tempo ? `<div><dt>Seu tempo</dt><dd>${tempoTxt(r.tempo)}</dd></div>` : ''}<div><dt>Lances</dt><dd>${r.lances}</dd></div></dl>`;
const contagem = r => `<table class="contagem"><thead><tr><th scope="col">Qualidade</th><th scope="col">Você</th><th scope="col">Ele</th></tr></thead><tbody>${Object.entries(Analise.CLASSES).map(([k, c]) => `<tr><th scope="row"><b class="selo" style="--c:${c.cor}"><i>${c.sinal}</i>${c.nome}</b></th><td>${r.cont[k] || 0}</td><td>${r.contDele?.[k] || 0}</td></tr>`).join('')}</tbody></table>`;

// ---------- revisão ----------
const Revisao = {
  entrar(id) {
    const r = (this.r = Dados.d.jogos.find(j => String(j.id) === id));
    if (!r?.det) { App.ir('historico'); return; }
    this.i = r.det.length - 1;
    const c = new Chess(r.fenIni); this.fens = [c.fen()]; this.ms = [];
    for (const l of r.det) { this.ms.push(c.move({ from: l.u.slice(0, 2), to: l.u.slice(2, 4), promotion: l.u[4] })); this.fens.push(c.fen()); }
    App.tab.girar(r.cor);
    const ini = r.fenIni.split(' ');
    const el = App.corpo(`<h1>${esc(r.abertura || 'Partida')}</h1><p class="sub">${new Date(r.data).toLocaleDateString('pt-BR')} · ${{ v: 'Vitória', d: 'Derrota', e: 'Empate' }[r.res]} · ${esc(r.motivo)}</p>
      <figure class="graf-chance"><figcaption>Sua chance de ganhar, lance a lance</figcaption><div id="graf"></div></figure>
      ${App.lista(r.det.map(l => ({ san: l.s, classe: l.c })), this.i, ini[1], +ini[5])}${numeros(r)}${contagem(r)}`);
    el.onclick = e => { const b = e.target.closest('[data-i]'); if (b) this.vai(+b.dataset.i); };
    this.grafico();
    const g = oQueTreinar(r.temas), treino = g && 'No geral: ' + g.charAt(0).toLowerCase() + g.slice(1);
    this.vai(this.primeiroErro(-1) ?? this.i, treino);
  },
  meu(i) { return this.ms[i].color === this.r.cor; },
  primeiroErro(de) { for (let i = de + 1; i < this.r.det.length; i++) if (this.meu(i) && ['erro', 'grave'].includes(this.r.det[i].c)) return i; return null; },
  vai(i, extra) {
    if (i < -1 || i >= this.r.det.length) return;
    this.i = i;
    const l = this.r.det[i], m = this.ms[i], ruim = l && RUINS.includes(l.c);
    App.tab.mostrar(this.fens[i + 1], { quem: null, ultimo: m && [m.from, m.to] });
    App.jogadores({ [this.r.cor]: 'Você', [outraCor(this.r.cor)]: this.r.nivel ? `${NIVEIS[this.r.nivel - 1].nome}, nível ${this.r.nivel}` : this.r.rival || 'Adversário' }, this.fens[i + 1]);
    if (l?.b && RUINS.concat('bom').includes(l.c)) App.tab.setas([{ de: l.b.slice(0, 2), para: l.b.slice(2, 4), cor: MARCA.melhor }]);
    if (ruim) App.tab.marcar({ [m.to]: l.c });
    const n = l && (m.color === 'w' ? this.fens[i].split(' ')[5] + '. ' : this.fens[i].split(' ')[5] + '... ');
    App.falar(l ? [{ selo: l.c, texto: l.c ? `${n}${Analise.pt(l.s)}. ${this.meu(i) || !ruim ? l.t : this.doOutro(l.t)}` : `${n}${Analise.pt(l.s)}` }, l.r && ruim && l.r, l.q && `Na partida, a sua primeira ideia foi ${Analise.pt(l.q)}.`, extra] : 'Posição inicial.', { humor: ruim && this.meu(i) ? 'alerta' : 'normal' });
    document.querySelectorAll('#corpo .lances [data-i]').forEach(b => b.toggleAttribute('aria-current', +b.dataset.i === i));
    const lista = $('#corpo .lances'), a = $('[aria-current]', lista); if (a) lista.scrollTop = a.offsetTop - lista.offsetTop - lista.clientHeight / 2;
    this.cursor(); if (l && l.w != null) App.barra({ cp: this.cpDe(l.w), mate: null }, 'w', (this.r.cor === 'w' ? l.w : 100 - l.w) + '%'); else App.barra(null);
    const prox = this.primeiroErro(i);
    App.acoes([{ t: '◀', rotulo: 'Lance anterior', id: 'ant', off: i < 0, f: () => this.vai(this.i - 1) }, { t: '▶', rotulo: 'Próximo lance', id: 'prox', off: i >= this.r.det.length - 1, f: () => this.vai(this.i + 1) },
      { t: 'Próximo erro', id: 'prox-erro', principal: true, off: prox == null, f: () => this.vai(prox) }, { t: 'Jogar daqui', id: 'daqui', off: new Chess(this.fens[i + 1]).isGameOver(), f: () => this.daqui() }]);
  },
  // O texto foi escrito para quem jogou o lance; aqui o lance é do adversário.
  doOutro: t => t.replace(/você acaba/g, 'ele acaba').replace(/você entrega/g, 'ele entrega').replace(/\bVocê podia\b/g, 'Ele podia').replace(/\bvocê estava\b/g, 'ele estava').replace(/para você/g, 'para ele').replace(/\bVocê mexeu\b/g, 'Ele mexeu').replace(/\b([Ss])eu (?=peão|cavalo|bispo|rei)/g, (_, s) => (s === 'S' ? 'O ' : 'o ')).replace(/\b([Ss])ua (?=torre|dama)/g, (_, s) => (s === 'S' ? 'A ' : 'a ')).replace(/a sua posição/, 'a posição dele').replace(/Deixa o/, 'Deixa o'),
  cpDe: w => (w >= 100 ? 2000 : w <= 0 ? -2000 : Math.round(-Math.log(2 / ((w - 50) / 50 + 1) - 1) / 0.00368208)),
  tecla(e) { const d = { ArrowLeft: this.i - 1, ArrowRight: this.i + 1, Home: -1, End: this.r.det.length - 1 }[e.key]; if (d != null) { e.preventDefault(); this.vai(d); } },
  daqui() {
    const f = this.fens[this.i + 1];
    Jogar.propor({ fen: f, fenIni: f, cor: this.r.cor, texto: 'Mesma posição, segunda chance. Escolha o adversário e mostre como faria agora.' });
  },
  // Uma linha só: a chance de quem está revendo. Clicar leva ao lance.
  grafico() {
    const r = this.r, el = $('#graf'), pts = r.det.map((l, i) => ({ i, y: l.w == null ? null : r.cor === 'w' ? l.w : 100 - l.w })).filter(p => p.y != null), W = 440, H = 104, n = Math.max(1, r.det.length - 1), x = i => 38 + (i / n) * (W - 48), y = v => 6 + (1 - v / 100) * (H - 12);
    if (pts.length < 2) { el.innerHTML = '<p class="vazio">Partida curta demais para um gráfico.</p>'; return; }
    this.gx = x; this.gy = y; this.pts = pts;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Chance de vitória ao longo da partida">
      ${[0, 50, 100].map(v => `<line x1="38" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" class="grade${v === 50 ? ' meio' : ''}"/><text x="33" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('')}
      <path class="area" d="M${x(pts[0].i)} ${y(0)}${pts.map(p => `L${x(p.i)} ${y(p.y)}`).join('')}L${x(pts.at(-1).i)} ${y(0)}Z"/><path class="linha" d="${pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i)} ${y(p.y)}`).join('')}"/>
      ${pts.filter(p => this.meu(p.i) && ['erro', 'grave'].includes(r.det[p.i].c)).map(p => `<circle cx="${x(p.i)}" cy="${y(p.y)}" r="5" fill="${Analise.CLASSES[r.det[p.i].c].cor}" class="bola"/>`).join('')}
      <line id="cursor" y1="6" y2="${H - 6}" class="cursor"/><rect x="32" y="0" width="${W - 32}" height="${H}" fill="transparent" id="pega"/></svg>`;
    const pega = $('#pega'), dica = $('#dica-graf'), acha = e => { const b = pega.ownerSVGElement.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W; return pts.reduce((a, p) => (Math.abs(x(p.i) - px) < Math.abs(x(a.i) - px) ? p : a)); };
    pega.onpointermove = e => { const p = acha(e), l = r.det[p.i]; dica.hidden = false; dica.innerHTML = `<b>${p.y}%</b> depois de ${this.fens[p.i].split(' ')[5]}${this.ms[p.i].color === 'w' ? '.' : '...'} ${Analise.pt(l.s)}<br>${l.c ? Analise.CLASSES[l.c].nome : ''}`; dica.style.left = Math.min(innerWidth - dica.offsetWidth - 8, Math.max(8, e.clientX - dica.offsetWidth / 2)) + 'px'; dica.style.top = e.clientY - dica.offsetHeight - 14 + 'px'; };
    pega.onpointerleave = () => (dica.hidden = true);
    pega.onclick = e => { dica.hidden = true; this.vai(acha(e).i); };
  },
  cursor() { const c = $('#cursor'); if (c && this.gx) { const x = this.gx(Math.max(0, this.i)); c.setAttribute('x1', x); c.setAttribute('x2', x); } },
  sair() { $('#dica-graf').hidden = true; },
};
