// Partida com um amigo, cada um no seu aparelho. Quem cria a sala é o juiz: confere cada lance e manda a partida para o outro.
// A sala tem dois lugares (o xadrez é de dois): quem chegar depois ouve "sala cheia".
const Amigo = {
  A: null, conexao: null, escuta: null, j: null,
  // O apelido e um código deste aparelho ficam guardados com os dados do xadrez.
  get apelido() { return Dados.d.apelido || ''; },
  meuId() { return (Dados.d.amigoId ||= Array.from(crypto.getRandomValues(new Uint8Array(12)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')); },

  entrar() {
    this.A ??= Dados.d.amigo || null;
    // Chegou por um convite (/e/CODIGO): um convite novo toma o lugar da sala antiga.
    const pedido = (new URLSearchParams(location.search).get('s') || '').toUpperCase();
    if (/^[A-Z]{4}$/.test(pedido)) {
      history.replaceState(null, '', location.pathname + '#amigo');
      if (this.A?.codigo !== pedido) { this.escuta?.fechar(); this.escuta = this.conexao = null; this.A = null; this.pedido = pedido; }
    }
    if (this.A && !this.conexao) this.ligar();
    this.A ? this.pinta() : this.lobby();
  },
  sair() {},
  guardar() { Dados.d.amigo = this.A; Dados.gravar(); },

  // ---------- criar ou entrar ----------
  lobby() {
    App.fase('lista'); App.tab.girar(Dados.d.corAmigo === 'b' ? 'b' : 'w'); App.tab.mostrar(new Chess().fen(), { quem: null }); App.barra(null); App.jogadores();
    App.falar(this.pedido ? `Você foi chamado para a sala ${this.pedido}. Diga o seu nome e entre.` : 'Jogue com alguém de verdade, cada um no seu aparelho. Um cria a sala e manda o código; o outro entra com ele.', { humor: 'feliz' });
    const cor = Dados.d.corAmigo || 's';
    const c = App.corpo(`<form class="sala-form" id="f-sala" autocomplete="off">
      <label class="campo-txt"><span>Seu nome</span><input id="a-nome" maxlength="18" value="${esc(this.apelido)}" placeholder="Como o outro vai te ver" autocapitalize="words"></label>
      ${this.pedido ? '' : `<h2>Criar uma sala</h2>
      <fieldset class="segm linha-f"><legend>Suas peças</legend><div>${[['w', 'Brancas'], ['b', 'Pretas'], ['s', 'Sorteio']].map(([v, t]) => `<label><input type="radio" name="cor" value="${v}" ${v === cor ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></fieldset>
      <button class="bt forte largo" id="a-criar" type="button">Criar sala e pegar o código</button>
      <h2>Ou entrar numa sala</h2>`}
      <label class="campo-txt"><span>Código da sala</span><input id="a-cod" maxlength="4" value="${this.pedido || ''}" placeholder="ABCD" autocapitalize="characters" spellcheck="false" class="cod"></label>
      <button class="bt ${this.pedido ? 'forte ' : ''}largo" id="a-entrar">Entrar</button>
      <p class="sala-erro" id="a-erro" aria-live="polite"></p></form>`);
    const nome = () => { const n = $('#a-nome').value.replace(/\s+/g, ' ').trim().slice(0, 18); if (!n) { $('#a-erro').textContent = 'Diga o seu nome para o outro saber com quem joga.'; $('#a-nome').focus(); return null; } Dados.d.apelido = n; Dados.gravar(); return n; };
    $('#a-cod').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); };
    c.onchange = e => { if (e.target.name === 'cor') { Dados.d.corAmigo = e.target.value; Dados.gravar(); if (e.target.value !== 's') App.tab.girar(e.target.value); } };
    if ($('#a-criar')) $('#a-criar').onclick = () => { const n = nome(); if (n) this.criar(n); };
    $('#f-sala').onsubmit = e => {
      e.preventDefault();
      const n = nome(), cod = $('#a-cod').value;
      if (!n) return;
      if (!/^[A-Z]{4}$/.test(cod)) { $('#a-erro').textContent = 'O código tem 4 letras. Peça para quem criou a sala.'; $('#a-cod').focus(); return; }
      this.pedido = null;
      this.A = { v: 1, papel: 'conv', codigo: cod, nome: n, cor: null, outro: null, fenIni: null, lances: [], fim: null, oferta: null };
      this.guardar(); this.ligar(); this.pinta();
    };
    App.acoes([{ t: 'Voltar para o computador', id: 'voltar-pc', f: () => App.ir('jogar') }]);
  },
  async criar(nome) {
    let r;
    try { r = await Sala.abrir({ entrada: '/xadrez/index.html' }); }
    catch (m) { $('#a-erro').textContent = m === 'cheio' ? 'O servidor está com muitas salas agora. Tente daqui a pouco.' : /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'Para jogar com outra pessoa, abra os jogos pelo ícone Meus Jogos (o servidor antigo não abre salas).' : 'Neste endereço não dá para abrir sala.'; return; }
    const cor = Dados.d.corAmigo === 'w' || Dados.d.corAmigo === 'b' ? Dados.d.corAmigo : 'wb'[Math.floor(Math.random() * 2)];
    this.A = { v: 1, papel: 'mesa', codigo: r.codigo, chave: r.chave, nuvem: !!r.nuvem, enderecos: r.enderecos, nome, cor, outro: null, fenIni: new Chess().fen(), lances: [], fim: null, oferta: null };
    this.guardar(); this.ligar(); this.pinta();
  },
  link() {
    const A = this.A, x = A.enderecos?.[0];
    return A.nuvem ? `${location.origin}/e/${A.codigo}` : x ? `http://${x.ip}:${x.porta}/e/${A.codigo}` : '';
  },

  // ---------- a conexão ----------
  ligar() {
    const A = this.A;
    this.escuta?.fechar();
    if (A.papel === 'mesa') {
      this.conexao = Sala.mesa(A.codigo, A.chave);
      this.escuta = this.conexao.ouvir(m => this.naMesa(m), e => { if (e === 'caiu') this.reabrir(); });
    } else {
      this.conexao = Sala.jogador(A.codigo, this.meuId());
      this.escuta = this.conexao.ouvir(m => this.noConvidado(m), e => { this.caiu = e === 'caiu'; if (App.atual === this) this.pinta(); });
    }
  },
  // Se o servidor reiniciou, a sala some: a mesa abre de novo com o mesmo código, e o convidado volta sozinho.
  reabrir() {
    if (this.reabrindo) return;
    this.reabrindo = setTimeout(async () => { try { await Sala.abrir({ codigo: this.A.codigo, chave: this.A.chave, entrada: '/xadrez/index.html' }); } catch { /* ainda fora */ } this.reabrindo = 0; }, 2000);
  },
  mandar(msg) {
    const A = this.A;
    if (A.papel === 'mesa') { if (A.outro) this.conexao.mandar(A.outro.id, msg); }
    else this.conexao.mandar(msg).catch(() => setTimeout(() => this.conexao.mandar(msg).catch(() => {}), 1200));
  },
  estadoPara() {
    const A = this.A;
    return { t: 'estado', cor: outraCor(A.cor), nomes: { [A.cor]: A.nome, [outraCor(A.cor)]: A.outro?.nome || '' }, fenIni: A.fenIni, lances: A.lances, fim: A.fim, oferta: A.oferta };
  },
  espalhar() { this.guardar(); this.mandar(this.estadoPara()); if (App.atual === this) this.pinta(); },

  // A mesa recebe: quem está na sala, quem entrou ou saiu e os recados do convidado.
  naMesa(m) {
    const A = this.A;
    if (m.tipo === 'presentes') { if (A.outro) { A.outro.online = m.ids.includes(A.outro.id); if (A.outro.online) this.mandar(this.estadoPara()); } }
    else if (m.tipo === 'entrou') { if (A.outro?.id === m.id) { A.outro.online = true; this.mandar(this.estadoPara()); } }
    else if (m.tipo === 'saiu') { if (A.outro?.id === m.id) A.outro.online = false; }
    if (m.tipo !== 'msg') { if (App.atual === this) this.pinta(); return; }
    else {
      const de = m.de, x = m.msg || {};
      if (x.t === 'oi') {
        if (A.outro && A.outro.id !== de) { this.conexao.mandar(de, { t: 'cheia' }); return; }
        const novo = !A.outro;
        A.outro = { id: de, nome: String(x.nome || 'Convidado').replace(/\s+/g, ' ').trim().slice(0, 18) || 'Convidado', online: true };
        if (novo) { Som.certo(); App.aviso(`${A.outro.nome} entrou na sala.`); }
        this.espalhar(); return;
      }
      if (!A.outro || A.outro.id !== de) return;
      if (x.t === 'lance') {
        const j = this.jogo();
        if (!A.fim && x.n === A.lances.length && j.turn() === outraCor(A.cor)) {
          try { const mv = j.move({ from: x.uci.slice(0, 2), to: x.uci.slice(2, 4), promotion: x.uci[4] }); if (mv) { A.lances.push(x.uci); A.oferta = null; Som.lance(mv); this.confereFim(j); } } catch { /* lance que não vale: a partida volta como estava */ }
        }
        this.espalhar();
      } else if (x.t === 'desisto' && !A.fim) { A.fim = { res: A.cor, motivo: `${A.outro.nome} desistiu` }; this.espalhar(); }
      else if (x.t === 'empate' && !A.fim) { A.oferta = outraCor(A.cor); this.espalhar(); }
      else if (x.t === 'aceito' && A.oferta === A.cor && !A.fim) { A.fim = { res: 'e', motivo: 'Empate combinado' }; A.oferta = null; this.espalhar(); }
      else if (x.t === 'recuso' && A.oferta === A.cor) { A.oferta = null; App.aviso(`${A.outro.nome} recusou o empate.`); this.espalhar(); }
      else if (x.t === 'revanche' && A.fim) App.aviso(`${A.outro.nome} quer a revanche. Toque em "Nova partida".`);
    }
  },
  // O convidado recebe a partida inteira a cada lance: é só refazer e desenhar.
  noConvidado(m) {
    const A = this.A;
    if (m.tipo === 'ok') { this.caiu = false; this.mandar({ t: 'oi', nome: A.nome }); return; }
    if (m.t === 'cheia') { this.sairDaSala(); App.falar('Essa sala já tem dois jogadores. Peça um código novo para quem criou.', { humor: 'alerta' }); return; }
    if (m.t !== 'estado') return;
    const antes = A.lances.length, eraFim = !!A.fim, comecou = !A.cor;
    Object.assign(A, { cor: m.cor, outro: { nome: m.nomes[outraCor(m.cor)] }, fenIni: m.fenIni, lances: m.lances, fim: m.fim, oferta: m.oferta });
    this.guardar();
    if (comecou) Som.certo();
    if (A.lances.length > antes && A.lances.length) { const j = this.jogo(), u = j.history({ verbose: true }).at(-1); if (u && u.color !== A.cor) Som.lance(u); }
    if (A.fim && !eraFim) this.festeja();
    if (App.atual === this) this.pinta();
  },

  // ---------- a partida ----------
  jogo() {
    const A = this.A, j = new Chess(A.fenIni || undefined);
    for (const u of A.lances) j.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    return (this.j = j);
  },
  confereFim(j) {
    const A = this.A;
    if (!j.isGameOver()) return;
    A.fim = j.isCheckmate() ? { res: outraCor(j.turn()), motivo: 'Xeque-mate' } : { res: 'e', motivo: j.isStalemate() ? 'Rei afogado' : j.isThreefoldRepetition() ? 'Posição repetida três vezes' : j.isInsufficientMaterial() ? 'Sem peças para dar mate' : 'Cinquenta lances sem captura' };
    this.festeja();
  },
  festeja() { if (this.A.fim?.res === this.A.cor) { App.festa(); Som.vitoria(); } },
  aoJogar(uci) {
    const A = this.A;
    if (!A?.cor || A.fim || !A.outro) return;
    const j = this.jogo();
    if (j.turn() !== A.cor) return;
    let mv;
    try { mv = j.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return; }
    if (!mv) return;
    Som.lance(mv);
    if (A.papel === 'mesa') { A.lances.push(uci); A.oferta = null; this.confereFim(j); this.espalhar(); }
    else { const n = A.lances.length; A.lances = [...A.lances, uci]; this.guardar(); this.mandar({ t: 'lance', uci, n }); this.pinta(); }
  },

  pinta() {
    const A = this.A;
    App.fase('tab'); App.barra(null);
    if (A.papel === 'mesa' && !A.outro) return this.convite();
    if (!A.cor) {
      App.tab.mostrar(new Chess().fen(), { quem: null }); App.jogadores();
      App.corpo(`<p class="sala-cod-peq">Sala <b>${A.codigo}</b></p>`);
      App.falar(this.caiu ? 'Não achei essa sala ainda. Confira o código; se estiver certo, espere: assim que quem criou abrir a sala, você entra.' : 'Entrando na sala…', { humor: 'pensa' });
      App.acoes([{ t: 'Sair da sala', id: 'sair-sala', f: () => this.sairDaSala() }]);
      return;
    }
    const j = this.jogo(), hist = j.history({ verbose: true }), u = hist.at(-1), minha = !A.fim && j.turn() === A.cor;
    const nomes = { [A.cor]: `${A.nome} (você)`, [outraCor(A.cor)]: A.outro?.nome || 'Convidado' };
    if (this.corVista !== A.cor) { this.corVista = A.cor; App.tab.girar(A.cor); }
    App.tab.mostrar(j.fen(), { quem: minha ? A.cor : null, ultimo: u && [u.from, u.to] });
    App.jogadores(nomes, j.fen());
    const ini = (A.fenIni || new Chess().fen()).split(' ');
    App.corpo(`<p class="abertura">${esc(Livro.nome(this.fens(j)) || 'Partida com um amigo')} · sala ${A.codigo}</p>${App.lista(hist.map(m => ({ san: m.san })), hist.length - 1, ini[1], +ini[5]) || '<p class="vazio">Os lances aparecem aqui.</p>'}`);
    App.aoFim('#corpo');
    const outro = A.outro?.nome || 'o outro', fora = A.papel === 'mesa' && A.outro && A.outro.online === false;
    if (A.fim) {
      const t = A.fim.res === 'e' ? `Empate. ${A.fim.motivo}.` : A.fim.res === A.cor ? `Você ganhou! ${A.fim.motivo}.` : `${outro} ganhou. ${A.fim.motivo}.`;
      App.falar(t, { humor: A.fim.res === A.cor ? 'feliz' : 'normal' });
      App.acoes([A.papel === 'mesa' ? { t: 'Nova partida (troca as cores)', id: 'nova', principal: true, f: () => this.nova() } : { t: 'Pedir revanche', id: 'revanche', principal: true, f: () => { this.mandar({ t: 'revanche' }); App.aviso('Pedido enviado.'); } }, { t: 'Girar', id: 'girar', f: () => { App.tab.girar(); this.pinta(); } }, { t: 'Sair da sala', id: 'sair-sala', f: () => this.sairDaSala() }]);
      return;
    }
    if (A.oferta && A.oferta !== A.cor) App.falar(`${outro} propõe empate.`, { humor: 'pensa', botoes: [{ t: 'Aceitar', principal: true, f: () => this.responde(true) }, { t: 'Recusar', f: () => this.responde(false) }] });
    else App.falar([fora ? `${outro} saiu da sala. Quando voltar, a partida continua de onde parou.` : this.caiu ? 'A conexão caiu. Tentando voltar…' : minha ? (j.inCheck() ? 'Sua vez. Você está em xeque!' : 'Sua vez.') : `Vez de ${outro}.`, A.oferta === A.cor ? { texto: 'Você propôs empate. Esperando a resposta.', fraco: true } : ''], { humor: minha ? 'normal' : 'pensa' });
    App.acoes([
      { t: 'Propor empate', id: 'empate', off: !!A.oferta || hist.length < 2, f: () => this.propoe() },
      { t: 'Girar', id: 'girar', f: () => { App.tab.girar(); this.pinta(); } },
      { t: 'Desistir', id: 'desistir', f: () => this.desiste() },
    ]);
  },
  fens(j) { const c = new Chess(this.A.fenIni || undefined), v = []; for (const m of j.history({ verbose: true })) { c.move(m); v.push(c.fen()); } return v; },
  convite() {
    const A = this.A, link = this.link();
    App.tab.girar(A.cor); App.tab.mostrar(A.fenIni, { quem: null }); App.jogadores();
    App.corpo(`<div class="sala-convite"><p>Código da sala</p><b class="sala-cod">${A.codigo}</b>
      ${link ? `<div class="sala-qr">${QR.svg(link, { cor: '#14284b' })}</div><p class="sala-link">${esc(link)}</p>` : ''}
      <p class="sobre">Você joga de <b>${A.cor === 'w' ? 'brancas' : 'pretas'}</b>. A sala tem lugar para mais uma pessoa.</p></div>`);
    App.falar(A.nuvem ? 'Mande o link ou o código para o seu amigo. Ele pode estar em qualquer lugar.' : 'Peça para o seu amigo apontar a câmera do celular para o código, no mesmo Wi-Fi deste computador.', { humor: 'feliz' });
    App.acoes([
      link && { t: 'Copiar o convite', id: 'copiar', principal: true, f: async () => { try { await navigator.clipboard.writeText(`Bora jogar xadrez? Entre em ${link} (sala ${A.codigo}).`); App.aviso('Convite copiado.'); } catch { App.aviso(link); } } },
      { t: 'Cancelar a sala', id: 'sair-sala', f: () => this.sairDaSala() },
    ]);
  },
  propoe() { const A = this.A; if (A.papel === 'mesa') { A.oferta = A.cor; this.espalhar(); } else { A.oferta = A.cor; this.mandar({ t: 'empate' }); this.pinta(); } },
  responde(sim) {
    const A = this.A;
    if (A.papel === 'mesa') { if (sim) A.fim = { res: 'e', motivo: 'Empate combinado' }; A.oferta = null; this.espalhar(); }
    else { this.mandar({ t: sim ? 'aceito' : 'recuso' }); A.oferta = null; this.pinta(); }
  },
  async desiste() {
    const A = this.A;
    if ((await App.perguntar('Desistir desta partida?', `<p>${esc(A.outro?.nome || 'O outro')} ganha a partida.</p>`, [['', 'Continuar jogando'], ['sim', 'Desistir', 1]])) !== 'sim') return;
    if (A.papel === 'mesa') { A.fim = { res: outraCor(A.cor), motivo: 'Você desistiu' }; this.espalhar(); }
    else this.mandar({ t: 'desisto' });
  },
  nova() { const A = this.A; A.cor = outraCor(A.cor); A.fenIni = new Chess().fen(); A.lances = []; A.fim = null; A.oferta = null; this.espalhar(); },
  sairDaSala() {
    const A = this.A;
    if (A?.papel === 'mesa') this.conexao?.fechar();
    this.escuta?.fechar(); this.escuta = this.conexao = null;
    this.A = null; Dados.d.amigo = null; Dados.gravar(); this.corVista = null;
    App.ir('amigo');
  },
  tecla() {},
};
