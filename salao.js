// O salão das salas com amigos nos jogos de cartas (Truco, Pôquer e Caxeta): criar a sala ou entrar com o código,
// o convite, os lugares (amigos ou bots) e a espera até começar. Quem cria a sala é o juiz: a partida roda no
// aparelho dele, e cada um recebe só o que pode ver (as próprias cartas). Usa sala.js e qr.js, da raiz.
'use strict';
const Salao = (() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nomeLimpo = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 14);
  const ler = (k, p) => { try { return JSON.parse(localStorage.getItem(k)) ?? p; } catch { return p; } };
  const gravar = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço: segue na memória */ } };
  const NIVEIS = [['facil', 'fácil'], ['medio', 'médio'], ['dificil', 'difícil']];
  const nomeNivel = n => (NIVEIS.find(x => x[0] === n) || [0, n])[1];

  let J = null;            // o jogo (configurar)
  let S = null;            // a sala deste aparelho, guardada no navegador
  let conexao = null, escuta = null, reabrindo = 0, caiu = false;
  let aviso = '', avisoAte = 0, erroInicio = '';
  const online = new Map(); // na mesa: id de cada pessoa -> conectada agora
  let tela = null;
  // Os recados da mesa saem um de cada vez, na ordem: assim ninguém recebe a jogada antes da anterior.
  let envio = Promise.resolve();
  const enfileirar = f => { envio = envio.then(f, f); return envio; };
  const paraUm = (id, msg) => enfileirar(() => conexao?.mandar(id, msg));

  const chave = () => `${J.jogo}.sala.v1`;
  const guardar = () => gravar(chave(), S);
  function meuId() {
    let id = ler('salas.id', '');
    if (!/^[a-z0-9]{12,32}$/.test(id)) { id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join(''); gravar('salas.id', id); }
    return id;
  }
  const apelido = () => ler('salas.apelido', '') || (J.nome && J.nome() !== 'Você' ? nomeLimpo(J.nome()) : '');

  // ---------- a tela da sala ----------
  function garantirTela() {
    if (tela) return tela;
    tela = document.createElement('main');
    tela.id = 'salao';
    tela.className = 'tela salao';
    tela.hidden = true;
    const mesa = $('#mesa');
    mesa.parentNode.insertBefore(tela, mesa);
    return tela;
  }
  function mostrarTela() {
    garantirTela();
    document.querySelectorAll('main.tela').forEach(e => { e.hidden = e !== tela; });
    const info = $('#topo-info');
    if (info && S) info.innerHTML = `<span>Sala <b>${esc(S.codigo)}</b></span>`;
    document.title = `${J.titulo} · sala ${S ? S.codigo : ''}`;
  }
  function esconder() { if (tela) tela.hidden = true; }

  // ---------- o painel "Com amigos" da tela inicial ----------
  // Põe no painel de preparo a escolha entre jogar contra o computador e com amigos.
  function montarInicio(painel) {
    if (!painel.querySelector('.salao-tipo')) {
      const h2 = painel.querySelector('h2');
      const seg = document.createElement('div');
      seg.className = 'segmentos salao-tipo';
      seg.setAttribute('role', 'tablist');
      seg.innerHTML = '<button role="tab" data-aba="pc">Contra o computador</button><button role="tab" data-aba="amigos">Com amigos</button>';
      h2.after(seg);
      const box = document.createElement('div');
      box.className = 'salao-entrada';
      painel.append(box);
      seg.onclick = e => { const b = e.target.closest('[data-aba]'); if (!b) return; gravar(`${J.jogo}.sala.aba`, b.dataset.aba); montarInicio(painel); if (b.dataset.aba === 'amigos') painel.querySelector('#sl-nome')?.focus(); };
    }
    const aba = ler(`${J.jogo}.sala.aba`, 'pc') === 'amigos' ? 'amigos' : 'pc';
    painel.querySelectorAll('.salao-tipo [data-aba]').forEach(b => { b.setAttribute('aria-checked', b.dataset.aba === aba); b.setAttribute('aria-selected', b.dataset.aba === aba); });
    // esconde com uma classe, não com `hidden`: o que o próprio jogo escondeu (um campo que só vale num modo)
    // continua do jeito que o jogo deixou
    for (const el of painel.children) {
      if (el.matches('h2, .salao-tipo')) continue;
      if (el.matches('.salao-entrada')) el.hidden = aba !== 'amigos';
      else el.classList.toggle('salao-fora', aba === 'amigos');
    }
    const h2 = painel.querySelector('h2');
    if (h2) h2.textContent = aba === 'amigos' ? 'Jogar com amigos' : 'Nova partida';
    if (aba === 'amigos') pintarEntrada(painel.querySelector('.salao-entrada'));
  }

  let pedido = '';
  function pintarEntrada(box) {
    box.innerHTML = `
      <div class="campo linha"><label class="rotulo-campo" for="sl-nome">Seu nome</label><input class="entrada" id="sl-nome" maxlength="14" autocomplete="off" placeholder="Como vão te ver" value="${esc(apelido())}"></div>
      ${pedido ? `<p class="salao-chamado">Você foi chamado para a sala <b>${esc(pedido)}</b>.</p>` : `<button class="botao botao-ouro botao-grande" id="sl-criar">Criar uma sala</button>
      <p class="salao-ou"><span>ou entre com o código</span></p>`}
      <form class="salao-codigo" id="sl-form" autocomplete="off"><input class="entrada cod" id="sl-cod" maxlength="4" placeholder="ABCD" autocapitalize="characters" spellcheck="false" aria-label="Código da sala" value="${esc(pedido)}"><button class="botao ${pedido ? 'botao-ouro' : 'botao-fantasma'}">Entrar na sala</button></form>
      <p class="salao-erro" id="sl-erro" aria-live="polite">${esc(erroInicio)}</p>
      <p class="salao-nota">Cada um joga no seu aparelho, sem conta e sem senha. Quem cria a sala escolhe a mesa e quem senta em cada lugar: amigos ou bots.</p>`;
    erroInicio = '';
    const erro = t => { box.querySelector('#sl-erro').textContent = t; };
    const nome = () => {
      const n = nomeLimpo(box.querySelector('#sl-nome').value);
      if (!n) { erro('Diga o seu nome para os outros saberem com quem jogam.'); box.querySelector('#sl-nome').focus(); return null; }
      gravar('salas.apelido', n);
      return n;
    };
    box.querySelector('#sl-cod').oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); };
    const bc = box.querySelector('#sl-criar');
    if (bc) bc.onclick = async () => { const n = nome(); if (!n) return; bc.disabled = true; try { await criar(n, erro); } finally { bc.disabled = false; } };
    box.querySelector('#sl-form').onsubmit = e => {
      e.preventDefault();
      const n = nome(), cod = box.querySelector('#sl-cod').value;
      if (!n) return;
      if (!/^[A-Z]{4}$/.test(cod)) { erro('O código tem 4 letras. Peça para quem criou a sala.'); box.querySelector('#sl-cod').focus(); return; }
      pedido = '';
      entrar(n, cod);
    };
  }

  // ---------- quem cria a sala ----------
  async function criar(nome, erro) {
    let r;
    try { r = await Sala.abrir({ entrada: J.entrada }); } catch (m) {
      erro(m === 'cheio' ? 'O servidor está com muitas salas agora. Tente daqui a pouco.'
        : /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'Para jogar com amigos, abra os jogos pelo ícone Meus Jogos (este servidor é antigo e não abre salas).'
          : 'Neste endereço não dá para abrir sala. Abra os jogos pelo ícone Meus Jogos ou pelo site.');
      return;
    }
    const conf = Object.assign(J.confPadrao(), ler(`${J.jogo}.sala.conf`, {}));
    S = { v: 1, papel: 'mesa', codigo: r.codigo, chave: r.chave, nuvem: !!r.nuvem, enderecos: r.enderecos || [], nome, conf, lugares: [], fase: 'lobby' };
    S.lugares = montar(conf, []);
    online.clear();
    guardar(); ligar(); pintar();
  }

  // Os lugares da mesa para esta configuração. Quem já está na sala continua: primeiro nos lugares
  // abertos, depois no lugar de um bot; se não couber, ouve que a sala ficou cheia.
  function montar(conf, antigos) {
    const modelo = J.lugares(conf);
    if (antigos.length === modelo.length) return antigos.map((l, i) => ({ ...l, time: modelo[i].time ?? null, rotulo: modelo[i].rotulo || '' }));
    const novos = modelo.map((m, i) => {
      const base = { time: m.time ?? null, rotulo: m.rotulo || '' };
      if (m.tipo === 'eu') return { ...base, tipo: 'eu', nome: S.nome };
      if (m.tipo === 'bot') return { ...base, ...bot(i, conf, m.nivel) };
      return { ...base, tipo: m.tipo };
    });
    for (const p of antigos.filter(l => l.tipo === 'pessoa' && !l.saiu)) {
      let k = novos.findIndex(l => l.tipo === 'aberto');
      if (k < 0) k = novos.findIndex(l => l.tipo === 'bot');
      if (k < 0) k = novos.findIndex(l => l.tipo === 'vazio');
      if (k < 0) { paraUm(p.id, { t: 'cheia' }); continue; }
      novos[k] = { ...novos[k], tipo: 'pessoa', id: p.id, nome: p.nome };
    }
    return novos;
  }
  function bot(i, conf, nivel) {
    const b = J.botPadrao(i, conf);
    // nomes diferentes na mesma mesa
    const usados = new Set((S?.lugares || []).filter((l, k) => k !== i && l.tipo === 'bot').map(l => l.nome));
    let nome = b.nome;
    if (usados.has(nome)) nome = (J.nomesBots || []).find(x => !usados.has(x)) || nome;
    return { tipo: 'bot', nivel: nivel || b.nivel || 'medio', nome, cor: b.cor };
  }

  function link() {
    if (!S) return '';
    if (S.papel === 'conv') return S.lobby?.link || '';
    if (S.nuvem) return `${location.origin}/e/${S.codigo}`;
    const x = S.enderecos?.[0];
    return x ? `http://${x.ip}:${x.porta}/e/${S.codigo}` : '';
  }

  const lugarDe = id => (S && S.papel === 'mesa' ? S.lugares.findIndex(l => l.tipo === 'pessoa' && l.id === id) : -1);
  const estaOnline = i => { const l = S?.lugares?.[i]; return !!l && (l.tipo === 'eu' || (l.tipo === 'pessoa' && !l.saiu && !!online.get(l.id))); };

  function visaoLobby(i) {
    return {
      t: 'lobby', fase: S.fase, titulo: J.titulo, dono: S.nome, codigo: S.codigo, link: link(), nuvem: S.nuvem, resumo: J.resumo(S.conf), eu: i, conf: S.conf,
      lugares: S.lugares.map((l, k) => ({ tipo: l.tipo === 'eu' ? 'pessoa' : l.tipo, nome: l.nome || '', nivel: l.nivel || null, cor: l.cor || null, time: l.time, rotulo: l.rotulo, voce: k === i, dono: l.tipo === 'eu', online: l.tipo === 'pessoa' || l.tipo === 'eu' ? estaOnline(k) : null })),
    };
  }
  // Manda a sala para cada pessoa sentada.
  function espalhar() {
    if (!conexao || !S || S.papel !== 'mesa') return;
    const lista = S.lugares.map((l, i) => (l.tipo === 'pessoa' && !l.saiu ? { para: l.id, msg: visaoLobby(i) } : null)).filter(Boolean);
    enfileirar(() => conexao?.lote(lista));
  }

  function avisar(t) { aviso = t; avisoAte = Date.now() + 4500; setTimeout(() => { if (Date.now() >= avisoAte && S && S.fase !== 'jogo') pintar(); }, 4600); }

  // A mesa recebe: quem está na sala, quem entrou ou saiu e os recados de cada um.
  function naMesa(m) {
    if (!S) return;
    if (m.tipo === 'presentes') {
      online.clear();
      for (const id of m.ids) online.set(id, true);
      S.lugares.forEach((l, i) => { if (l.tipo === 'pessoa') J.aoPresenca?.(i, estaOnline(i)); });
      espalhar(); if (S.fase !== 'jogo') pintar();
      return;
    }
    if (m.tipo === 'entrou' || m.tipo === 'saiu') {
      online.set(m.id, m.tipo === 'entrou');
      const i = lugarDe(m.id);
      if (i >= 0) { J.aoPresenca?.(i, estaOnline(i)); espalhar(); }
      if (S.fase !== 'jogo') pintar();
      return;
    }
    if (m.tipo !== 'msg') return;
    const de = m.de, x = m.msg || {};
    const i = lugarDe(de);
    if (x.t === 'oi') {
      const nome = nomeLimpo(x.nome) || 'Amigo';
      if (i >= 0) {
        const l = S.lugares[i];
        if (S.fase !== 'jogo') l.nome = nome;
        l.saiu = false;
        online.set(de, true);
        guardar(); espalhar();
        if (S.fase === 'jogo') { J.aoPresenca?.(i, true); J.aoChegou?.(i); } else pintar();
        return;
      }
      if (S.fase === 'jogo') { paraUm(de, { t: 'cheia', jogo: true }); return; }
      const k = S.lugares.findIndex(l => l.tipo === 'aberto');
      if (k < 0) { paraUm(de, { t: 'cheia' }); return; }
      S.lugares[k] = { ...S.lugares[k], tipo: 'pessoa', id: de, nome };
      online.set(de, true);
      J.som?.('entrou');
      avisar(`${nome} entrou na sala.`);
      guardar(); espalhar(); pintar();
      return;
    }
    if (i < 0) return;
    if (x.t === 'tchau') {
      const l = S.lugares[i];
      if (S.fase === 'jogo') { l.saiu = true; J.aoSaiu?.(i); }
      else S.lugares[i] = { time: l.time, rotulo: l.rotulo, tipo: 'aberto' };
      avisar(`${l.nome} saiu da sala.`);
      guardar(); espalhar(); if (S.fase !== 'jogo') pintar();
      return;
    }
    if (S.fase === 'jogo') J.aoRecado?.(i, x);
  }

  // ---------- quem entra com o código ----------
  function entrar(nome, codigo) {
    S = { v: 1, papel: 'conv', codigo, nome, fase: 'entrando', lobby: null };
    guardar(); ligar(); pintar();
  }
  function noConvidado(m) {
    if (!S) return;
    if (m.tipo === 'ok') { caiu = false; mandar({ t: 'oi', nome: S.nome }); if (S.fase !== 'jogo') pintar(); return; }
    if (m.tipo === 'fechou') { encerrar(`${S.lobby?.dono || 'Quem criou'} fechou a sala.`); return; }
    if (m.t === 'cheia') {
      S.fase = 'cheia';
      S.motivo = m.jogo ? 'A partida desta sala já começou e não tem lugar livre.' : 'Esta sala está completa. Peça para quem criou abrir um lugar (trocando um bot por “Para um amigo”) e tente de novo.';
      guardar(); J.aoSairJogo?.(); pintar();
      return;
    }
    if (m.t === 'tirado') { encerrar(`${S.lobby?.dono || 'Quem criou a sala'} tirou você da sala.`); return; }
    if (m.t === 'lobby') {
      const antes = S.fase;
      S.lobby = m; S.fase = m.fase; guardar();
      if (m.fase === 'jogo') { if (antes !== 'jogo') { esconder(); J.aoEntrarJogo?.(m); } else J.aoGente?.(m); }
      else { if (antes === 'jogo') J.aoSairJogo?.(); pintar(); }
      return;
    }
    // um recado da partida chegou antes do aviso de que ela começou
    if (m.t === 'ev' && S.fase === 'lobby' && S.lobby) { S.fase = 'jogo'; guardar(); esconder(); J.aoEntrarJogo?.(S.lobby); }
    if (S.fase === 'jogo') J.aoConvidado?.(m);
  }
  function mandar(msg) {
    if (!conexao || !S) return;
    if (S.papel === 'mesa') return;
    conexao.mandar(msg).catch(() => setTimeout(() => conexao?.mandar(msg).catch(() => {}), 1200));
  }
  function mandarLugar(i, msg) {
    const l = S?.lugares?.[i];
    if (conexao && l && l.tipo === 'pessoa' && !l.saiu) paraUm(l.id, msg);
  }
  function lote(lista) {
    if (!conexao || S?.papel !== 'mesa') return;
    const L = lista.map(({ i, msg }) => { const l = S.lugares[i]; return l && l.tipo === 'pessoa' && !l.saiu ? { para: l.id, msg } : null; }).filter(Boolean);
    if (L.length) enfileirar(() => conexao?.lote(L));
  }

  // ---------- a conexão ----------
  function ligar() {
    escuta?.fechar();
    if (S.papel === 'mesa') {
      conexao = Sala.mesa(S.codigo, S.chave);
      escuta = conexao.ouvir(naMesa, e => { if (e === 'caiu') reabrir(); });
    } else {
      conexao = Sala.jogador(S.codigo, meuId());
      escuta = conexao.ouvir(noConvidado, e => {
        const antes = caiu;
        caiu = e === 'caiu';
        if (antes !== caiu) { if (S && S.fase !== 'jogo') pintar(); J.aoConexao?.(!caiu); }
      });
    }
  }
  // Se o servidor reiniciou, a sala some: a mesa abre de novo com o mesmo código, e quem entrou volta sozinho.
  function reabrir() {
    if (reabrindo || !S) return;
    reabrindo = setTimeout(async () => { try { if (S) await Sala.abrir({ codigo: S.codigo, chave: S.chave, entrada: J.entrada }); } catch { /* ainda fora */ } reabrindo = 0; }, 2000);
  }

  function sair() {
    if (S?.papel === 'mesa') { const c = conexao; enfileirar(() => c?.fechar()); }
    else if (S && conexao) conexao.mandar({ t: 'tchau' }).catch(() => {});
    escuta?.fechar(); escuta = conexao = null; online.clear();
    S = null; gravar(chave(), null);
    esconder();
    J.aoFim?.();
  }
  // Para quem entrou: a sala acabou (fechada ou tirado). Mostra o recado e volta para o início.
  function encerrar(motivo) {
    escuta?.fechar(); escuta = conexao = null;
    S = null; gravar(chave(), null);
    J.aoSairJogo?.();
    garantirTela();
    document.querySelectorAll('main.tela').forEach(e => { e.hidden = e !== tela; });
    tela.innerHTML = `<div class="salao-recado painel"><h2>Fim da sala</h2><p>${esc(motivo)}</p><button class="botao botao-ouro botao-grande" id="sl-ok">Voltar</button></div>`;
    tela.querySelector('#sl-ok').onclick = () => { esconder(); J.aoFim?.(); };
  }

  // ---------- desenho ----------
  const rotuloTipo = l => (l.tipo === 'bot' ? `Bot ${nomeNivel(l.nivel)}` : l.tipo === 'aberto' ? 'Esperando um amigo…' : l.tipo === 'vazio' ? 'Ninguém senta aqui' : '');
  function linhaLugar(l, i, dono, souEu) {
    const nome = l.tipo === 'aberto' ? 'Lugar aberto' : l.tipo === 'vazio' ? 'Lugar vazio' : l.nome || 'Amigo';
    const pessoa = l.tipo === 'pessoa' || l.tipo === 'eu';
    const fora = pessoa && l.tipo !== 'eu' && (dono ? !estaOnline(i) : l.online === false);
    const quem = l.tipo === 'eu' || l.dono ? (souEu ? 'Você' : 'Criou a sala') : l.tipo === 'pessoa' ? (souEu ? 'Você' : fora ? 'Saiu da conexão' : 'Amigo') : rotuloTipo(l);
    const sub = [l.rotulo && !(l.tipo === 'eu' && !l.rotulo) ? l.rotulo : '', quem].filter(Boolean).join(' · ');
    let ctl = '';
    if (dono && l.tipo !== 'eu') {
      if (l.tipo === 'pessoa') ctl = `${S.lugares.some(x => x.time != null) ? `<button class="botao-icone mini" data-troca="${i}" title="Passar para o outro time" aria-label="Passar ${esc(nome)} para o outro time"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h11l-3-3M17 17H6l3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : ''}<button class="botao-icone mini" data-tira="${i}" title="Tirar da sala" aria-label="Tirar ${esc(nome)} da sala"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>`;
      else {
        const v = l.tipo === 'bot' ? `bot:${l.nivel}` : l.tipo;
        const opts = [['aberto', 'Para um amigo'], ...NIVEIS.map(([k, t]) => [`bot:${k}`, `Bot ${t}`]), ...(J.podeVazio ? [['vazio', 'Ninguém']] : [])];
        ctl = `<select class="entrada salao-sel" data-lugar="${i}" aria-label="Quem senta no lugar ${i + 1}">${opts.map(([k, t]) => `<option value="${k}"${k === v ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
      }
    }
    const ini = l.tipo === 'aberto' ? '+' : l.tipo === 'vazio' ? '·' : esc((nome.trim()[0] || '?').toUpperCase());
    const cor = l.tipo === 'bot' ? l.cor || '#64748b' : pessoa ? (souEu ? 'var(--ouro)' : '#38bdf8') : 'transparent';
    return `<div class="salao-lugar tipo-${l.tipo === 'eu' ? 'pessoa' : l.tipo}${souEu ? ' voce' : ''}${fora ? ' fora' : ''}" style="--i:${i}">
      <span class="salao-av" style="--cor:${cor}">${ini}</span>
      <span class="salao-quem"><b>${esc(nome)}</b><small>${esc(sub)}</small></span>
      <span class="salao-ctl">${ctl}</span></div>`;
  }
  function lugaresHtml(lugares, dono, eu) {
    const times = lugares.some(l => l.time != null);
    const linha = (l, i) => linhaLugar(l, i, dono, dono ? l.tipo === 'eu' : i === eu);
    if (!times) return `<div class="salao-lugares">${lugares.map(linha).join('')}</div>`;
    const meuTime = lugares[dono ? 0 : eu]?.time ?? 0;
    const col = t => `<div class="salao-time t${t === meuTime ? 'nos' : 'eles'}"><h3>${t === meuTime ? 'Seu time' : 'Contra'}</h3>${lugares.map((l, i) => (l.time === t ? linha(l, i) : '')).join('')}</div>`;
    return `<div class="salao-lugares times">${col(meuTime)}${col(1 - meuTime)}</div>`;
  }
  function conviteHtml(cod, lk, nuvem, dono) {
    return `<section class="painel salao-convite">
      <p class="salao-rot">Código da sala</p>
      <b class="salao-cod">${esc(cod)}</b>
      ${lk ? `<div class="salao-qr" aria-hidden="true">${QR.svg(lk, { cor: '#10202a' })}</div><p class="salao-link">${esc(lk)}</p>` : ''}
      <div class="salao-botoes">${lk ? `<button class="botao botao-ouro" id="sl-copiar">Copiar o convite</button>${navigator.share ? '<button class="botao botao-fantasma" id="sl-compartilhar">Compartilhar</button>' : ''}` : ''}</div>
      <p class="salao-nota">${nuvem ? 'Mande o link ou o código. Dá para entrar de qualquer lugar, no Wi-Fi ou nos dados móveis.' : dono ? 'Quem estiver no mesmo Wi-Fi aponta a câmera do celular para o código.' : 'Chame mais gente com o mesmo código.'}</p>
    </section>`;
  }
  function ligarConvite(cod, lk) {
    const c = tela.querySelector('#sl-copiar');
    const texto = `Bora jogar ${J.titulo}? Entre em ${lk} (sala ${cod}).`;
    if (c) c.onclick = async () => { try { await navigator.clipboard.writeText(texto); c.textContent = 'Copiado!'; setTimeout(() => { c.textContent = 'Copiar o convite'; }, 1800); } catch { c.textContent = lk; } };
    const s = tela.querySelector('#sl-compartilhar');
    if (s) s.onclick = () => navigator.share({ title: J.titulo, text: texto, url: lk }).catch(() => {});
  }

  function opcoesHtml() {
    return J.opcoes(S.conf).map((o, k) => `<div class="campo"><span class="rotulo-campo">${esc(o.rotulo)}</span><div class="segmentos salao-op" role="radiogroup" data-op="${k}">${o.valores.map(([v, t, sub], q) => `<button role="radio" data-q="${q}" aria-checked="${S.conf[o.k] === v}">${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}</button>`).join('')}</div></div>`).join('');
  }

  function pintar() {
    if (!S) return;
    garantirTela();
    mostrarTela();
    const dono = S.papel === 'mesa';
    if (!dono && S.fase === 'cheia') {
      tela.innerHTML = `<div class="salao-recado painel"><h2>Sala ${esc(S.codigo)}</h2><p>${esc(S.motivo)}</p><div class="salao-botoes"><button class="botao botao-ouro" id="sl-tentar">Tentar de novo</button><button class="botao botao-fantasma" id="sl-sair">Sair</button></div></div>`;
      tela.querySelector('#sl-tentar').onclick = () => { S.fase = 'entrando'; guardar(); mandar({ t: 'oi', nome: S.nome }); pintar(); };
      tela.querySelector('#sl-sair').onclick = sair;
      return;
    }
    if (!dono && !S.lobby) {
      tela.innerHTML = `<div class="salao-recado painel"><h2>Sala ${esc(S.codigo)}</h2><p>${caiu ? 'Não achei essa sala ainda. Confira o código; se estiver certo, espere: assim que quem criou abrir a sala, você entra.' : 'Entrando na sala…'}</p><div class="salao-botoes"><button class="botao botao-fantasma" id="sl-sair">Sair</button></div></div>`;
      tela.querySelector('#sl-sair').onclick = sair;
      return;
    }
    const lk = link();
    const L = dono ? S.lugares : S.lobby.lugares;
    const abertos = dono ? S.lugares.filter(l => l.tipo === 'aberto').length : 0;
    const gente = L.filter(l => l.tipo !== 'vazio' && l.tipo !== 'aberto').length;
    const poucos = gente < (J.min || 2);
    const avisoVivo = aviso && Date.now() < avisoAte ? aviso : '';
    let rodape;
    if (dono) {
      const txt = abertos ? `Esperando ${abertos === 1 ? 'um amigo' : `${abertos} amigos`}` : poucos ? `Precisa de ${J.min || 2} na mesa` : 'Começar a partida';
      rodape = `<p class="salao-aviso" aria-live="polite">${esc(avisoVivo || (abertos ? `Quando ${abertos === 1 ? 'o amigo entrar' : 'todos entrarem'}, a partida pode começar. Para começar já, ponha um bot no lugar aberto.` : ''))}</p>
        <button class="botao botao-ouro botao-grande" id="sl-comecar"${abertos || poucos ? ' disabled' : ''}>${txt}</button>
        <div class="links"><button class="botao-texto" id="sl-fechar">Fechar a sala</button></div>`;
    } else {
      rodape = `<p class="salao-aviso espera" aria-live="polite">${caiu ? 'A conexão caiu. Tentando voltar…' : `<span class="salao-pontos"><i></i><i></i><i></i></span> Esperando ${esc(S.lobby.dono)} começar a partida.`}</p>
        <div class="links"><button class="botao-texto" id="sl-sair">Sair da sala</button></div>`;
    }
    tela.innerHTML = `<div class="salao-grade">
      ${conviteHtml(S.codigo, lk, dono ? S.nuvem : S.lobby.nuvem, dono)}
      <section class="painel salao-mesa">
        <h2>${esc(J.titulo)} com amigos</h2>
        ${dono ? opcoesHtml() : `<p class="salao-resumo">${esc(S.lobby.resumo)}</p>`}
        <div class="campo"><span class="rotulo-campo">Na mesa</span>${lugaresHtml(L, dono, dono ? 0 : S.lobby.eu)}</div>
        ${rodape}
      </section></div>`;
    ligarConvite(S.codigo, lk);
    if (dono) ligarDono(); else tela.querySelector('#sl-sair').onclick = sair;
  }

  function ligarDono() {
    tela.querySelectorAll('.salao-op').forEach(seg => {
      const o = J.opcoes(S.conf)[+seg.dataset.op];
      seg.onclick = e => {
        const b = e.target.closest('[data-q]');
        if (!b || !o) return;
        S.conf[o.k] = o.valores[+b.dataset.q][0];
        J.ajustarConf?.(S.conf);
        gravar(`${J.jogo}.sala.conf`, S.conf);
        S.lugares = montar(S.conf, S.lugares);
        guardar(); espalhar(); pintar();
      };
    });
    tela.querySelectorAll('.salao-sel').forEach(sel => {
      sel.onchange = () => {
        const i = +sel.dataset.lugar, l = S.lugares[i], v = sel.value;
        const base = { time: l.time, rotulo: l.rotulo };
        S.lugares[i] = v.startsWith('bot:') ? { ...base, ...bot(i, S.conf, v.slice(4)) } : { ...base, tipo: v };
        guardar(); espalhar(); pintar();
      };
    });
    tela.querySelectorAll('[data-tira]').forEach(b => {
      b.onclick = () => {
        const i = +b.dataset.tira, l = S.lugares[i];
        if (!confirm(`Tirar ${l.nome} da sala?`)) return;
        paraUm(l.id, { t: 'tirado' });
        S.lugares[i] = { time: l.time, rotulo: l.rotulo, tipo: 'aberto' };
        guardar(); espalhar(); pintar();
      };
    });
    tela.querySelectorAll('[data-troca]').forEach(b => {
      b.onclick = () => {
        const i = +b.dataset.troca, t = S.lugares[i].time;
        // troca com alguém do outro time: de preferência um lugar aberto ou um bot
        const outros = S.lugares.map((l, k) => k).filter(k => S.lugares[k].time !== t && S.lugares[k].tipo !== 'eu');
        const k = outros.find(k => S.lugares[k].tipo !== 'pessoa') ?? outros[0];
        if (k === undefined) return;
        const a = S.lugares[i], c = S.lugares[k];
        S.lugares[i] = { ...c, time: a.time, rotulo: a.rotulo };
        S.lugares[k] = { ...a, time: c.time, rotulo: c.rotulo };
        guardar(); espalhar(); pintar();
      };
    });
    tela.querySelector('#sl-comecar').onclick = comecar;
    tela.querySelector('#sl-fechar').onclick = () => { if (confirm('Fechar a sala? Quem entrou sai junto.')) sair(); };
  }

  function comecar() {
    if (!S || S.papel !== 'mesa' || S.lugares.some(l => l.tipo === 'aberto')) return;
    // quem saiu da sala de vez não volta para a próxima partida
    S.lugares = S.lugares.map(l => (l.tipo === 'pessoa' && l.saiu ? { time: l.time, rotulo: l.rotulo, ...bot(S.lugares.indexOf(l), S.conf) } : l));
    S.fase = 'jogo';
    guardar(); espalhar();
    esconder();
    J.aoComecar(S);
  }
  // De volta para a sala (depois de uma partida): dá para mudar a mesa e os lugares.
  function voltarSala() {
    if (!S || S.papel !== 'mesa') return;
    S.fase = 'lobby';
    S.lugares = S.lugares.map((l, i) => (l.tipo === 'pessoa' && l.saiu ? { time: l.time, rotulo: l.rotulo, tipo: 'aberto' } : l));
    guardar(); espalhar(); pintar();
  }

  // ---------- começo da página ----------
  // Volta para a sala guardada, ou atende um convite (?s=CODIGO). Devolve true se a sala tomou a tela.
  function iniciar() {
    S = ler(chave(), null);
    if (S && (S.v !== 1 || !/^[A-Z]{4}$/.test(S.codigo || ''))) { S = null; gravar(chave(), null); }
    const cod = (new URLSearchParams(location.search).get('s') || '').toUpperCase();
    if (/^[A-Z]{4}$/.test(cod)) {
      history.replaceState(null, '', location.pathname);
      if (!S || S.codigo !== cod) {
        if (S) { if (S.papel === 'mesa') Sala.mesa(S.codigo, S.chave).fechar(); S = null; gravar(chave(), null); }
        pedido = cod;
        gravar(`${J.jogo}.sala.aba`, 'amigos');
        return false;
      }
    }
    if (!S) return false;
    ligar();
    if (S.papel === 'mesa' && S.fase === 'jogo') {
      if (J.aoRetomar?.(S)) return true;
      S.fase = 'lobby'; guardar();
    }
    if (S.papel === 'conv' && S.fase === 'jogo') { J.aoEntrarJogo?.(S.lobby); return true; }
    pintar();
    return true;
  }

  return {
    configurar(j) { J = j; },
    iniciar, montarInicio, pintar, sair, voltarSala, comecar, mandar, mandarLugar, lote, espalhar, estaOnline,
    get S() { return S; },
    ativo: () => !!S && (S.fase === 'jogo'),
    dono: () => !!S && S.papel === 'mesa',
    convidado: () => !!S && S.papel === 'conv',
    caiu: () => caiu,
    lugares: () => (S ? (S.papel === 'mesa' ? S.lugares : S.lobby?.lugares || []) : []),
    nomeNivel,
  };
})();
