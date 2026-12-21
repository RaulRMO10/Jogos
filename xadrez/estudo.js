// Aberturas, lições e a revanche contra os próprios erros.

// ---------- aberturas ----------
const Aberturas = {
  entrar(rota) {
    const [id, i, modo] = rota.split('/'), ab = ABERTURAS.find(a => a.id === id);
    this.ficha = {};
    if (!ab) return this.indice();
    if (i == null) return this.ficheiro(ab);
    this.estudar(ab, ab.linhas[+i] || ab.linhas[0], modo === 'praticar');
  },
  sair() { this.ficha = {}; },
  feito: l => Dados.d.linhas[l.id] || {},
  indice() {
    App.fase('lista'); App.tab.girar('w'); App.tab.mostrar(new Chess().fen(), { quem: null });
    App.falar('Escolha uma abertura. Você aprende os lances com o motivo de cada um e depois repete de memória.', { humor: 'feliz' });
    const grupos = [...new Set(ABERTURAS.map(a => a.grupo))];
    const c = App.corpo(`<h1>Aberturas</h1>${grupos.map(g => `<h2>${g === 'Brancas' ? 'Para jogar de brancas' : g}</h2><ul class="lista">${ABERTURAS.filter(a => a.grupo === g).map(a => {
      const ok = a.linhas.filter(l => this.feito(l).ok).length;
      return `<li><a href="#aberturas/${a.id}" data-ab="${a.id}"><span><b>${a.nome}</b>${a.facil ? '<em>boa para começar</em>' : ''}</span><span class="andou" aria-label="${ok} de ${a.linhas.length} linhas de memória">${a.linhas.map(l => `<i class="${this.feito(l).ok ? 'ok' : this.feito(l).vista ? 'meio' : ''}"></i>`).join('')}</span></a></li>`;
    }).join('')}</ul>`).join('')}`);
    // Passar o mouse mostra a posição típica no tabuleiro.
    const espia = e => { const a = e.target.closest('[data-ab]'); if (!a || a.dataset.ab === this.visto) return; this.visto = a.dataset.ab; const ab = ABERTURAS.find(x => x.id === this.visto), p = ab.linhas[0].passos; App.tab.girar(ab.cor); App.tab.mostrar(p[Math.min(p.length, 8) - 1].depois, { quem: null }); };
    this.visto = null; c.onmouseover = espia;
  },
  ficheiro(ab) {
    const p = ab.linhas[0].passos[Math.min(ab.linhas[0].passos.length, 8) - 1];
    App.fase('lista'); App.tab.girar(ab.cor); App.tab.mostrar(p.depois, { quem: null });
    App.falar(ab.resumo, { humor: 'feliz' });
    App.corpo(`<h1>${ab.nome}</h1><p class="sub">Você joga de ${ab.cor === 'w' ? 'brancas' : 'pretas'}</p><h2>Ideias para guardar</h2><ul class="ideias">${ab.ideias.map(t => `<li>${t}</li>`).join('')}</ul>
      <h2>Linhas</h2><ul class="linhas">${ab.linhas.map((l, i) => { const f = this.feito(l); return `<li><div><b>${l.nome}</b><small>${Math.ceil(l.passos.length / 2)} lances. ${f.ok ? `De memória${f.min ? `, melhor com ${f.min} ${f.min === 1 ? 'erro' : 'erros'}` : ' e sem errar'}.` : f.vista ? 'Aprendida. Falta praticar.' : 'Ainda não vista.'}</small></div><a class="bt${f.vista ? '' : ' forte'}" href="#aberturas/${ab.id}/${i}">Aprender</a><a class="bt${f.vista ? ' forte' : ''}" href="#aberturas/${ab.id}/${i}/praticar">Praticar</a></li>`; }).join('')}</ul>`);
    App.acoes([{ t: 'Todas as aberturas', f: () => App.ir('aberturas') }]);
  },
  estudar(ab, linha, praticar) {
    Object.assign(this, { ab, linha, praticar, i: 0, erros: 0, falhou: 0, dito: [], ficha: {} });
    App.tab.girar(ab.cor); App.tab.mostrar(linha.passos[0].antes, { quem: null, anima: false });
    this.dito = [praticar ? 'Agora sem seta. Jogue a linha de memória.' : 'Siga a seta. A cada lance eu conto o motivo.'];
    this.segue();
  },
  desenha() {
    const { ab, linha, i } = this;
    App.corpo(`<h1>${ab.nome}</h1><p class="sub">${linha.nome}${this.praticar ? ' · de memória' : ''}</p><div class="trilho" role="img" aria-label="Lance ${i} de ${linha.passos.length}"><i style="width:${(i / linha.passos.length) * 100}%"></i></div>${App.lista(linha.passos.slice(0, i).map(p => ({ san: p.san })), i - 1) || '<p class="vazio">Os lances aparecem aqui.</p>'}`);
    App.aoFim('#corpo');
    App.jogadores({ [ab.cor]: 'Você', [outraCor(ab.cor)]: ab.cor === 'w' ? 'Pretas' : 'Brancas' }, (linha.passos[i - 1] || { depois: linha.passos[0].antes }).depois);
  },
  // Joga as respostas do outro lado até chegar a vez de quem estuda.
  async segue() {
    const f = this.ficha, { linha, ab } = this;
    this.desenha(); this.pes();
    if (this.dito.length) App.falar(this.dito, { humor: 'normal' });
    if (this.i >= linha.passos.length) return this.fim();
    const p = linha.passos[this.i], ant = linha.passos[this.i - 1], u = ant && [ant.uci.slice(0, 2), ant.uci.slice(2, 4)];
    if (p.cor !== ab.cor) {
      App.tab.mostrar(p.antes, { quem: null, ultimo: u });
      await new Promise(r => setTimeout(r, this.i ? 900 : 500));
      if (f !== this.ficha) return;
      Som.lance({ san: p.san, captured: p.san.includes('x'), from: p.uci.slice(0, 2), to: p.uci.slice(2, 4) });
      this.i++;
      this.dito = [...this.dito.slice(-1), `${ab.cor === 'w' ? 'Pretas' : 'Brancas'} jogam ${Analise.pt(p.san)}. ${this.praticar ? '' : p.texto}`];
      App.tab.mostrar(p.depois, { quem: null, ultimo: [p.uci.slice(0, 2), p.uci.slice(2, 4)] });
      return this.segue();
    }
    App.tab.mostrar(p.antes, { quem: ab.cor, ultimo: u });
    if (!this.praticar || this.falhou > 1) this.seta(p);
  },
  seta(p) { App.tab.setas([{ de: p.uci.slice(0, 2), para: p.uci.slice(2, 4), cor: MARCA.dica }]); },
  pes() {
    const i = this.ab.linhas.indexOf(this.linha);
    App.acoes([
      this.praticar && { t: 'Me lembra', id: 'lembra', off: this.i >= this.linha.passos.length, f: () => { const p = this.linha.passos[this.i]; if (p?.cor !== this.ab.cor) return; this.erros++; this.falhou = 2; this.seta(p); App.falar(`É ${Analise.pt(p.san)}. ${p.texto}`); } },
      { t: 'Recomeçar', id: 'recomecar', f: () => this.estudar(this.ab, this.linha, this.praticar) },
      !this.praticar && { t: 'Praticar', f: () => App.ir(`aberturas/${this.ab.id}/${i}/praticar`) },
      { t: 'Sair da linha', f: () => App.ir('aberturas/' + this.ab.id) },
    ]);
  },
  aoJogar(uci) {
    const p = this.linha?.passos[this.i];
    if (!p || p.cor !== this.ab.cor) return;
    if (uci === p.uci) {
      Som.lance({ san: p.san, captured: p.san.includes('x'), from: p.uci.slice(0, 2), to: p.uci.slice(2, 4) });
      this.i++; this.falhou = 0; this.dito = [`${Analise.pt(p.san)}. ${p.texto}`];
      App.tab.mostrar(p.depois, { quem: null, ultimo: [uci.slice(0, 2), uci.slice(2, 4)] });
      return this.segue();
    }
    Som.errado(); this.falhou++; if (this.praticar) this.erros++;
    const ant = this.linha.passos[this.i - 1], outra = this.ab.linhas.find(l => l !== this.linha && l.passos[this.i]?.uci === uci && l.passos[this.i].antes === p.antes), san = Analise.pt(Analise.joga(p.antes, uci).m.san);
    App.tab.mostrar(p.antes, { quem: this.ab.cor, ultimo: ant && [ant.uci.slice(0, 2), ant.uci.slice(2, 4)] });
    if (!this.praticar || this.falhou > 1) this.seta(p);
    App.falar(outra ? `${san} também existe: é a linha "${outra.nome}". Aqui a gente segue por outro caminho.` : this.praticar && this.falhou < 2 ? `${san} não é o lance desta linha. Pense no plano: ${this.ab.ideias[0]}` : `Nesta linha o lance é ${Analise.pt(p.san)}. ${p.texto}`, { humor: 'alerta' });
  },
  fim() {
    const { ab, linha, praticar, erros } = this, f = (Dados.d.linhas[linha.id] ||= {}), i = ab.linhas.indexOf(linha), ult = linha.passos.at(-1);
    App.tab.mostrar(ult.depois, { quem: null, ultimo: [ult.uci.slice(0, 2), ult.uci.slice(2, 4)] });
    f.vista = 1;
    if (praticar) { f.vezes = (f.vezes || 0) + 1; f.min = Math.min(f.min ?? 99, erros); if (erros <= 1) f.ok = 1; }
    Dados.gravar(); Som.certo();
    if (praticar && !erros) App.festa();
    App.falar([...(praticar ? [] : this.dito.slice(-1)), praticar ? (erros ? `Linha completa com ${erros} ${erros === 1 ? 'erro' : 'erros'}. ${erros > 1 ? 'Com no máximo um, ela conta como decorada.' : 'Já conta como decorada.'}` : 'Linha completa sem nenhum erro!') : 'Essa é a linha. Agora tente repetir de memória.'], { humor: 'feliz' });
    const prox = ab.linhas[i + 1];
    App.acoes([
      { t: praticar ? 'Repetir de memória' : 'Praticar de memória', id: 'praticar', principal: !praticar || erros > 1, f: () => (praticar ? this.estudar(ab, linha, true) : App.ir(`aberturas/${ab.id}/${i}/praticar`)) },
      { t: 'Jogar desta posição', id: 'continuar', principal: praticar && erros <= 1, f: () => { const u = linha.passos.map(p => p.uci); Jogar.propor({ fen: ult.depois, anteriores: u, cor: ab.cor, texto: `${ab.nome} montada. Agora é com você: ponha as ideias em prática.` }); } },
      prox && { t: 'Próxima linha', id: 'proxima', f: () => App.ir(`aberturas/${ab.id}/${i + 1}`) },
      { t: 'Voltar', f: () => App.ir('aberturas/' + ab.id) },
    ]);
  },
};

// ---------- lições ----------
const Licoes = {
  entrar(id) {
    this.ficha = {};
    const l = LICOES.find(x => x.id === id);
    l ? this.abrir(l) : this.indice();
  },
  sair() { this.ficha = {}; },
  indice() {
    this.l = null; App.fase('lista');
    App.tab.girar('w'); App.tab.mostrar(LICOES[1].passos[0].fen, { quem: null });
    App.falar('Tática ganha partida, final garante a vitória. Dez minutos por dia já mudam o seu jogo.', { humor: 'feliz' });
    App.corpo(`<h1>Lições</h1>${['Tática', 'Mates', 'Finais'].map(t => `<h2>${t}</h2><ul class="lista">${LICOES.filter(l => l.tema === t).map(l => `<li><a href="#licoes/${l.id}"><span><b>${l.nome}</b></span><span class="andou">${Dados.d.licoes[l.id] ? '<em class="feita">feita</em>' : ''}</span></a></li>`).join('')}</ul>`).join('')}`);
  },
  abrir(l) { this.l = l; this.k = 0; this.passo(); },
  passo() {
    const l = this.l, p = l.passos[this.k];
    this.ficha = {}; this.fen = p.fen; this.s = 0; this.n = 0; this.falhas = 0; this.ult = null; this.acabou = false;
    this.cor = p.fen.split(' ')[1];
    App.tab.girar(this.cor); App.tab.mostrar(p.fen, { quem: this.cor }); App.jogadores();
    this.texto(); App.falar(p.pede); this.pes();
    if (l.meta) Motor.analisar(p.fen);
  },
  texto() {
    const l = this.l;
    App.corpo(`<h1>${l.nome}</h1><p class="aula">${l.texto}</p>${l.passos.length > 1 ? `<p class="sub">Posição ${this.k + 1} de ${l.passos.length}</p>` : ''}${l.meta ? `<p class="sub">Lances usados: <b>${this.n}</b> de ${l.limite}</p>` : ''}`);
  },
  pes(fim) {
    const l = this.l, ultimo = this.k + 1 >= l.passos.length, prox = LICOES[LICOES.indexOf(l) + 1];
    App.acoes(fim ? [ultimo ? prox && { t: 'Próxima lição', id: 'prox-licao', principal: true, f: () => App.ir('licoes/' + prox.id) } : { t: 'Próxima posição', id: 'prox-pos', principal: true, f: () => { this.k++; this.passo(); } }, { t: 'Repetir', f: () => this.passo() }, { t: 'Todas as lições', f: () => App.ir('licoes') }]
      : [{ t: 'Dica', id: 'dica', f: () => this.dica() }, { t: 'Recomeçar', id: 'recomecar', f: () => this.passo() }, { t: 'Todas as lições', f: () => App.ir('licoes') }]);
  },
  alvo() { const p = this.l.passos[this.k]; return p.seq ? [p.seq[this.s]] : p.certo; },
  async dica() {
    const f = this.ficha, fen = this.fen;
    this.falhas++;
    if (this.l.meta) { const v = await Motor.analisar(fen); if (!v || f !== this.ficha || fen !== this.fen) return; const d = Analise.dica(fen, v, 3); App.tab.setas([{ de: d.seta[0], para: d.seta[1], cor: MARCA.dica }]); return App.falar(d.texto); }
    const m = new Chess(fen).move(this.alvo()[0]);
    App.tab.mostrar(fen, { quem: this.cor, ultimo: this.ult });
    if (this.falhas > 1) { App.tab.setas([{ de: m.from, para: m.to, cor: MARCA.dica }]); App.falar(`O lance é ${Analise.pt(m.san)}.`); } else { App.tab.marcar({ [m.from]: 'dica' }); App.falar(`O lance é com ${Analise.o(m.piece)} de ${m.from}.`); }
  },
  conclui(texto) {
    this.acabou = true;
    const ultimo = this.k + 1 >= this.l.passos.length;
    Som.certo();
    if (ultimo) { Dados.d.licoes[this.l.id] = 1; Dados.gravar(); App.festa(); }
    App.falar([texto, ultimo && 'Lição concluída.'], { humor: 'feliz' }); this.pes(true);
  },
  async aoJogar(uci) {
    if (!this.l || this.acabou) return;
    const f = this.ficha, antes = this.fen, { c, m } = Analise.joga(antes, uci), l = this.l, p = l.passos[this.k];
    this.ult = [m.from, m.to]; Som.lance(m);
    const erra = (blocos, volta = true) => { Som.errado(); this.falhas++; this.fen = antes; if (volta) { this.ult = null; App.tab.mostrar(antes, { quem: this.cor }); } App.falar(blocos, { humor: 'alerta' }); };
    if (l.meta) return this.metaLance({ f, antes, c, m, uci, erra });
    if (this.alvo().includes(m.san)) {
      App.tab.mostrar(c.fen(), { quem: null, ultimo: this.ult });
      if (p.seq && ++this.s < p.seq.length) {
        App.falar('Isso! Continue.', { humor: 'feliz' });
        await new Promise(r => setTimeout(r, 650));
        if (f !== this.ficha) return;
        const r = c.moves({ verbose: true })[0]; c.move(r); this.fen = c.fen(); this.ult = [r.from, r.to]; Som.lance(r);
        return App.tab.mostrar(this.fen, { quem: this.cor, ultimo: this.ult });
      }
      return this.conclui(p.fim);
    }
    // Lance errado: o motor conta o que há de errado nele.
    App.tab.mostrar(c.fen(), { quem: null, ultimo: this.ult });
    const v = await julgar([{ antes, depois: c.fen(), uci, m }], 0, 500);
    if (f !== this.ficha) return;
    erra([`${Analise.pt(m.san)} não é o lance. ${v && v.perda > 5 ? v.textos.join(' ') : 'Existe algo mais forte aqui.'}`, 'Tente de novo.']);
  },
  async metaLance({ f, antes, c, m, uci, erra }) {
    const l = this.l;
    this.n++; this.fen = c.fen();
    App.tab.mostrar(this.fen, { quem: null, ultimo: this.ult }); this.texto();
    if (l.meta === 'mate' && c.isCheckmate()) return this.conclui(`Xeque-mate em ${this.n} ${this.n === 1 ? 'lance' : 'lances'}!`);
    if (l.meta === 'promover' && m.promotion && !c.isGameOver() && !c.moves({ verbose: true }).some(x => x.to === m.to)) return this.conclui(`Promoveu em ${this.n} lances. Com a dama, é só dar o mate.`);
    if (c.isGameOver()) { this.n--; this.texto(); return erra([c.isStalemate() ? 'Afogou: ele não tem lance e não está em xeque. Empate!' : 'Assim a partida empata.', 'Voltei o lance. Tente de novo.']); }
    const v = await Motor.analisar(this.fen, { ms: 500 });
    if (f !== this.ficha) return;
    if (v && Analise.chance(Analise.vira(v[0])) < 70) { this.n--; this.texto(); return erra([`${Analise.pt(m.san)} deixa escapar a vitória. Com a defesa certa, ele empata.`, 'Voltei o lance. Tente outro.']); }
    if (this.n >= l.limite) { this.acabou = true; App.falar(`Chegou aos ${l.limite} lances. A posição ainda ganha, mas dá para ser mais direto. Peça dicas na próxima.`, { humor: 'pensa' }); return this.pes(true); }
    const u = await Motor.defender(this.fen);
    if (f !== this.ficha || !u) return;
    const r = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    this.fen = c.fen(); this.ult = [r.from, r.to]; Som.lance(r);
    App.tab.mostrar(this.fen, { quem: this.cor, ultimo: this.ult });
    App.falar(this.n === 1 ? 'Continue. Se travar, peça uma dica.' : c.isStalemate() ? 'Empate.' : 'Sua vez.');
  },
};

// ---------- meus erros ----------
const Erros = {
  // Chamado pela partida: guarda a posição em que houve erro de verdade.
  guardar(l, v, cor) {
    const d = Dados.d, k = Livro.chave(l.antes);
    if (v.perda <= 10 || !v.melhor) return;
    const ja = d.erros.find(e => Livro.chave(e.fen) === k);
    if (ja) { ja.acertos = 0; ja.quando = Date.now(); return App.contaErros(); }
    d.erros.push({ fen: l.antes, cor, uci: v.uci, san: v.san, melhor: v.melhor, melhorSan: v.melhorSan, texto: v.textos.join(' '), resposta: v.resposta, acertos: 0, quando: Date.now() });
    while (d.erros.length > 200) { const i = d.erros.findIndex(e => e.acertos > 1); d.erros.splice(Math.max(0, i), 1); }
    App.contaErros();
  },
  entrar() { this.vistos = new Set(); this.proximo(); },
  sair() { this.ficha = {}; },
  fila() { return Dados.d.erros.filter(e => e.acertos < 2 && !this.vistos.has(e)).sort((a, b) => a.acertos - b.acertos || a.quando - b.quando); },
  proximo() {
    const e = (this.e = this.fila()[0]), total = Dados.d.erros, resolvidos = total.filter(x => x.acertos > 1).length;
    this.ficha = {}; this.tentou = false;
    if (!e) {
      App.fase('lista');
      const resta = total.filter(x => x.acertos < 2).length;
      App.tab.mostrar(new Chess().fen(), { quem: null });
      App.falar(!total.length ? 'Nenhum erro guardado ainda. Jogue uma partida: toda posição em que você tropeçar vem parar aqui.' : resta ? 'Rodada completa. Volte mais tarde: cada posição precisa ser acertada duas vezes.' : 'Tudo resolvido. Você venceu os seus próprios erros!', { humor: 'feliz' });
      App.corpo(`<h1>Meus erros</h1>${total.length ? `<dl class="numeros"><div><dt>Resolvidos</dt><dd>${resolvidos}</dd></div><div><dt>Faltam</dt><dd>${resta}</dd></div></dl>` : '<p class="aula">Aqui você reencontra as suas próprias posições, e não problemas de livro. Acertou duas vezes, ela sai da fila.</p>'}`);
      return App.acoes([resta ? { t: 'Mais uma rodada', id: 'rodada', principal: true, f: () => this.entrar() } : { t: 'Jogar uma partida', principal: true, f: () => App.ir('jogar') }]);
    }
    App.tab.girar(e.cor); App.tab.mostrar(e.fen, { quem: e.cor });
    App.corpo(`<h1>Meus erros</h1><p class="sub">Faltam ${total.length - resolvidos}. Resolvidos: ${resolvidos}.</p><p class="aula">Você joga de ${e.cor === 'w' ? 'brancas' : 'pretas'}. Na partida, esta posição deu errado. Ache um lance melhor.${e.acertos ? ' Você já acertou uma vez.' : ''}</p>`);
    App.falar('Olhe com calma: xeques, capturas, ameaças.', { humor: 'pensa' });
    Motor.analisar(e.fen);
    this.pes();
  },
  pes(fim) {
    App.acoes(fim ? [{ t: 'Próxima posição', id: 'prox-erro', principal: true, f: () => this.proximo() }, { t: 'Jogar daqui', f: () => { const e = this.e; Jogar.propor({ fen: e.fen, fenIni: e.fen, cor: e.cor, texto: 'Mesma posição, segunda chance. Escolha o adversário.' }); } }]
      : [{ t: 'Ver resposta', id: 'resposta', f: () => { this.mostra(); } }, { t: 'Pular', id: 'pular', f: () => { this.vistos.add(this.e); this.proximo(); } }]);
  },
  mostra() {
    const e = this.e;
    this.vistos.add(e); e.quando = Date.now(); e.acertos = 0; Dados.gravar();
    App.tab.mostrar(e.fen, { quem: null }); App.tab.setas([{ de: e.uci.slice(0, 2), para: e.uci.slice(2, 4), cor: MARCA.jogado }, { de: e.melhor.slice(0, 2), para: e.melhor.slice(2, 4), cor: MARCA.melhor }]);
    App.falar([`Você jogou ${Analise.pt(e.san)}. ${e.texto}`, e.resposta]); this.pes(true);
  },
  async aoJogar(uci) {
    const e = this.e, f = this.ficha;
    if (!e) return;
    const { c, m } = Analise.joga(e.fen, uci);
    Som.lance(m); App.tab.mostrar(c.fen(), { quem: null, ultimo: [m.from, m.to] });
    App.falar('Conferindo…', { humor: 'pensa' });
    const v = await julgar([{ antes: e.fen, depois: c.fen(), uci, m }], 0);
    if (f !== this.ficha) return;
    if (v && v.perda <= 5) {
      if (!this.tentou) e.acertos++;
      e.quando = Date.now(); this.vistos.add(e); Dados.gravar(); App.contaErros(); Som.certo();
      App.falar([{ selo: v.classe, texto: [...v.textos, v.resposta].join(' ') }, e.acertos > 1 ? 'Segunda vez certa: resolvida!' : this.tentou ? 'Certo, mas ela volta para você acertar de primeira.' : 'Mais um acerto em outro dia e ela sai da fila.'], { humor: 'feliz' });
      return this.pes(true);
    }
    this.tentou = true; e.acertos = 0; Som.errado(); Dados.gravar();
    App.tab.mostrar(e.fen, { quem: e.cor });
    App.falar([v ? { selo: v.classe, texto: `${Analise.pt(m.san)}. ${uci === e.uci ? 'É o mesmo erro da partida. ' : ''}${v.textos.join(' ')}` } : 'Não consegui conferir.', 'Tente outro lance.'], { humor: 'alerta' });
  },
};
