// Servidor local dos jogos. Sem dependências: só o Node.
//   node servidor.mjs           serve a pasta em http://localhost:8137
//   node servidor.mjs --abrir   também abre o jogo numa janela própria e desliga sozinho quando ela fecha
// Os cabeçalhos COOP/COEP isolam a página, e só assim o Stockfish pode usar vários núcleos do processador.
// Para jogar com o celular (o Bingo), a página do PC abre uma sala: só então o servidor passa a ouvir também a rede de casa.
// Na nuvem (Google Cloud Run, ou NUVEM=1), ele ouve a porta que o Cloud Run manda e qualquer pessoa abre sala pelo link.
import { createServer, get } from 'node:http';
import { stat } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import { extname, join, normalize, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { randomBytes } from 'node:crypto';

const RAIZ = dirname(fileURLToPath(import.meta.url));
const NUVEM = !!process.env.K_SERVICE || process.env.NUVEM === '1';
const PRIMEIRA = +(NUVEM ? process.env.PORT : process.env.PORTA) || (NUVEM ? 8080 : 8137);
const ABRIR = process.argv.includes('--abrir');
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
};
const ISOLA = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
};

// A janela do jogo avisa a cada 20 s que continua aberta. Sem aviso por 150 s, o servidor sai.
let ultimoSinal = Date.now();
const vigia = () => setInterval(() => { if (Date.now() - ultimoSinal > 150000) { console.log('A janela do jogo fechou. Até a próxima!'); process.exit(0); } }, 5000);

// ---------- salas: o PC é a mesa e os celulares entram pela rede de casa ----------
// O servidor só leva os recados: quem decide o jogo é a página da mesa, no PC.
// A mesa ouve tudo o que os celulares mandam; cada celular ouve só o que a mesa manda para ele (ou para todos).
const salas = new Map();
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem I e O, que se confundem com 1 e 0
const ehLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
// Na nuvem, limites para ninguém encher o servidor: salas por endereço, salas no total, gente por sala e recados por segundo.
const LIMITE = { salasPorHora: 12, salas: 300, porSala: 60, recados: 40 };
const criou = new Map();
const quem = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
function podeCriar(req) {
  const ip = quem(req), agora = Date.now(), vezes = (criou.get(ip) || []).filter(t => agora - t < 3600000);
  if (vezes.length >= LIMITE.salasPorHora) return false;
  vezes.push(agora); criou.set(ip, vezes);
  return true;
}
// Cada celular pode mandar até 40 recados a cada 10 segundos (sobra para marcar e gritar; falta para inundar a mesa).
function dentroDoRitmo(s, id) {
  const agora = Date.now(), r = (s.ritmo ??= new Map()).get(id) || { desde: agora, n: 0 };
  if (agora - r.desde > 10000) { r.desde = agora; r.n = 0; }
  r.n++; s.ritmo.set(id, r);
  return r.n <= LIMITE.recados;
}
const json = (res, cod, obj) => { res.writeHead(cod, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...ISOLA }); res.end(JSON.stringify(obj)); };
const corpo = req => new Promise((ok, erro) => {
  let t = '';
  req.setEncoding('utf8');
  req.on('data', c => { t += c; if (t.length > 256 * 1024) { erro(new Error('grande demais')); req.destroy(); } });
  req.on('end', () => { try { ok(t ? JSON.parse(t) : {}); } catch (e) { erro(e); } });
  req.on('error', erro);
});
const enviar = (res, obj) => { try { res.write(`data: ${JSON.stringify(obj)}\n\n`); } catch { /* conexão caiu */ } };
const fluxo = res => { res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no', ...ISOLA }); res.write('retry: 1500\n\n'); };
// Um sinal a cada 15 s mantém a conexão do celular acordada no Wi-Fi.
setInterval(() => { for (const s of salas.values()) { if (s.mesa) s.mesa.write(': ping\n\n'); for (const r of s.jogadores.values()) r.write(': ping\n\n'); } }, 15000).unref();
// Sala vazia por 30 minutos some; sem salas, o servidor para de ouvir a rede.
setInterval(() => {
  for (const [cod, s] of salas) if (!s.mesa && !s.jogadores.size && Date.now() - s.visto > 30 * 60000) salas.delete(cod);
  if (!salas.size && rede && Date.now() - rede.desde > 2 * 60000) fecharRede();
}, 60000).unref();

// Os endereços do PC na rede de casa, do mais provável (Wi-Fi, cabo) ao menos provável. Adaptadores virtuais ficam de fora.
function enderecos() {
  const lista = [];
  for (const [nome, placas] of Object.entries(networkInterfaces())) for (const p of placas || []) {
    if (p.internal || (p.family !== 'IPv4' && p.family !== 4)) continue;
    if (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(p.address)) continue;
    if (/vEthernet|VirtualBox|VMware|WSL|Hyper-V|Loopback|Bluetooth|docker|vbox|Npcap/i.test(nome)) continue;
    if (/^(0a:00:27|08:00:27|00:15:5d|00:50:56|00:0c:29|00:05:69|00:1c:42)/i.test(p.mac || '')) continue; // placas de máquinas virtuais
    lista.push({ nome, ip: p.address, nota: (/wi-?fi|wlan|wireless|sem fio/i.test(nome) ? 0 : /ethernet|eth|^en/i.test(nome) ? 1 : 2) + (p.address.startsWith('192.168.') ? 0 : 0.5) });
  }
  return lista.sort((a, b) => a.nota - b.nota);
}
let rede = null, portaLocal = PRIMEIRA;
async function abrirRede() {
  if (rede) { rede.desde = Date.now(); return rede; }
  const servidores = [], lista = [];
  for (const { ip, nome } of enderecos()) {
    for (let porta = portaLocal, t = 0; t < 6; t++, porta++) {
      const s = await new Promise(ok => { const s = createServer(trata); s.once('error', () => ok(null)); s.listen(porta, ip, () => ok(s)); });
      if (s) { servidores.push(s); lista.push({ ip, porta, nome }); break; }
    }
  }
  rede = { servidores, lista, desde: Date.now() };
  if (lista.length) console.log('Celulares podem entrar por', lista.map(e => `http://${e.ip}:${e.porta}/`).join(' ou '));
  return rede;
}
function fecharRede() { if (!rede) return; for (const s of rede.servidores) { s.closeAllConnections?.(); s.close(); } rede = null; }

async function sala(req, res, url) {
  const acao = url.pathname.slice(8), cod = (url.searchParams.get('s') || '').toUpperCase(), chave = url.searchParams.get('k'), id = url.searchParams.get('id');
  const s = salas.get(cod);
  if (acao === 'nova') {
    // Só o próprio PC abre sala. Quem manda o código e a chave de antes retoma a mesma sala (a página recarregou ou o servidor reiniciou).
    if (req.method !== 'POST') return json(res, 405, { erro: 'POST' });
    if (!NUVEM && !ehLocal(req)) return json(res, 403, { erro: 'só no PC' });
    const pedido = await corpo(req).catch(() => ({}));
    let codigo = String(pedido.codigo || '').toUpperCase(), k = String(pedido.chave || '');
    const velha = salas.get(codigo);
    const nova = !/^[A-Z]{4}$/.test(codigo) || k.length < 16 || (velha && velha.chave !== k);
    if (NUVEM && (nova || !velha) && (salas.size >= LIMITE.salas || !podeCriar(req))) return json(res, 429, { erro: 'muitas salas' });
    if (nova) {
      do codigo = Array.from({ length: 4 }, () => LETRAS[randomBytes(1)[0] % LETRAS.length]).join(''); while (salas.has(codigo));
      k = randomBytes(16).toString('hex');
    }
    const entrada = /^\/[\w/.-]+$/.test(pedido.entrada || '') && !pedido.entrada.includes('..') ? pedido.entrada : '/';
    if (!salas.has(codigo)) salas.set(codigo, { chave: k, mesa: null, jogadores: new Map(), fila: [], visto: Date.now(), entrada });
    else salas.get(codigo).entrada = entrada;
    if (NUVEM) return json(res, 200, { codigo, chave: k, enderecos: [], porta: portaLocal, nuvem: true });
    const r = await abrirRede();
    return json(res, 200, { codigo, chave: k, enderecos: r.lista.map(({ ip, porta }) => ({ ip, porta })), porta: portaLocal });
  }
  if (!s) return json(res, 404, { erro: 'sala não existe' });
  s.visto = Date.now();
  const mesa = chave && chave === s.chave;
  if (acao === 'ouvir') {
    if (mesa) {
      if (s.mesa) s.mesa.end();
      fluxo(res); s.mesa = res;
      enviar(res, { tipo: 'presentes', ids: [...s.jogadores.keys()] });
      for (const m of s.fila.splice(0)) enviar(res, m);
      req.on('close', () => { if (s.mesa === res) { s.mesa = null; s.visto = Date.now(); } });
      return;
    }
    if (!/^[a-z0-9]{6,32}$/.test(id || '')) return json(res, 400, { erro: 'id' });
    if (!s.jogadores.has(id) && s.jogadores.size >= LIMITE.porSala) return json(res, 429, { erro: 'sala cheia' });
    s.jogadores.get(id)?.end();
    fluxo(res); s.jogadores.set(id, res);
    enviar(res, { tipo: 'ok', mesa: !!s.mesa });
    if (s.mesa) enviar(s.mesa, { tipo: 'entrou', id });
    req.on('close', () => { if (s.jogadores.get(id) === res) { s.jogadores.delete(id); s.visto = Date.now(); if (s.mesa) enviar(s.mesa, { tipo: 'saiu', id }); } });
    return;
  }
  if (acao === 'mandar' && req.method === 'POST') {
    const b = await corpo(req).catch(() => null);
    if (!b) return json(res, 400, { erro: 'corpo' });
    if (mesa) {
      // A mesa manda um recado para todos ("*"), para um celular ou um lote com um recado para cada um.
      for (const { para, msg } of b.lote || [b]) {
        if (para === '*') for (const r of s.jogadores.values()) enviar(r, msg);
        else { const r = s.jogadores.get(para); if (r) enviar(r, msg); }
      }
      return json(res, 200, { ok: true });
    }
    if (!s.jogadores.has(id)) return json(res, 409, { erro: 'conecte primeiro' });
    if (!dentroDoRitmo(s, id)) return json(res, 429, { erro: 'devagar' });
    const m = { tipo: 'msg', de: id, msg: b.msg };
    if (s.mesa) enviar(s.mesa, m); else { s.fila.push(m); if (s.fila.length > 100) s.fila.shift(); }
    return json(res, 200, { ok: true, mesa: !!s.mesa });
  }
  if (acao === 'fechar' && mesa && req.method === 'POST') {
    for (const r of s.jogadores.values()) { enviar(r, { tipo: 'fechou' }); r.end(); }
    s.mesa?.end(); salas.delete(cod);
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { erro: 'não sei' });
}

async function responde(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/__vivo') { ultimoSinal = Date.now(); res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', ...ISOLA }); return res.end('jogos'); }
  if (url.pathname.startsWith('/__sala/')) return sala(req, res, url);
  // Endereço curto para digitar no celular: /e/CODIGO leva à página de entrada da sala.
  const curto = /^\/e\/([a-z]{4})\/?$/i.exec(url.pathname);
  if (curto) { const s = salas.get(curto[1].toUpperCase()); res.writeHead(302, { Location: s ? `${s.entrada}?s=${curto[1].toUpperCase()}` : '/', 'Cache-Control': 'no-store' }); return res.end(); }
  let caminho;
  try { caminho = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  // Nada fora da pasta, nada escondido (.git e afins).
  const partes = caminho.split('/').filter(Boolean);
  if (partes.some(p => p.startsWith('.') || p === 'node_modules')) { res.writeHead(404); return res.end(); }
  let arquivo = normalize(join(RAIZ, ...partes));
  if (arquivo !== RAIZ && !arquivo.startsWith(RAIZ + sep)) { res.writeHead(404); return res.end(); }
  let info = await stat(arquivo).catch(() => null);
  if (info?.isDirectory()) {
    if (!caminho.endsWith('/')) { res.writeHead(301, { Location: url.pathname + '/' + url.search }); return res.end(); }
    arquivo = join(arquivo, 'index.html'); info = await stat(arquivo).catch(() => null);
  }
  if (!info?.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...ISOLA }); return res.end('Não encontrado'); }
  const mudou = info.mtime.toUTCString();
  const cab = { 'Content-Type': TIPOS[extname(arquivo).toLowerCase()] || 'application/octet-stream', 'Last-Modified': mudou, 'Cache-Control': 'no-cache', ...ISOLA };
  if (req.headers['if-modified-since'] === mudou) { res.writeHead(304, cab); return res.end(); }
  res.writeHead(200, { ...cab, 'Content-Length': info.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(arquivo).pipe(res);
}

// Abre numa janela de aplicativo (sem abas nem barra de endereço) se achar o Chrome ou o Edge.
function abre(url) {
  const ondes = process.platform === 'win32'
    ? [process.env.LOCALAPPDATA, process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)']].filter(Boolean).flatMap(b => [join(b, 'Google/Chrome/Application/chrome.exe'), join(b, 'Microsoft/Edge/Application/msedge.exe')])
    : process.platform === 'darwin' ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  const nav = ondes.find(existsSync);
  const solto = { detached: true, stdio: 'ignore' };
  if (nav) return spawn(nav, [`--app=${url}`, '--window-size=1480,940'], solto).unref();
  if (process.platform === 'win32') return spawn('cmd', ['/c', 'start', '', url], solto).unref();
  spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], solto).unref();
}

// Se já tem um servidor nosso nessa porta, só abre a janela.
const ehNosso = porta => new Promise(ok => { const r = get({ host: '127.0.0.1', port: porta, path: '/__vivo', timeout: 800 }, s => { let t = ''; s.on('data', d => (t += d)).on('end', () => ok(t === 'jogos')); }); r.on('error', () => ok(false)).on('timeout', () => { r.destroy(); ok(false); }); });

const trata = (req, res) => responde(req, res).catch(() => { try { res.writeHead(500); res.end(); } catch { /* conexão já fechada */ } });
function sobe(porta, tentativas = 10) {
  const s = createServer(trata);
  s.on('error', async e => {
    if (e.code !== 'EADDRINUSE' || !tentativas) { console.error('Não consegui ligar o servidor:', e.message); process.exit(1); }
    if (await ehNosso(porta)) { console.log(`Os jogos já estão rodando em http://localhost:${porta}/`); if (ABRIR) abre(`http://localhost:${porta}/`); return setTimeout(() => process.exit(0), 300); }
    sobe(porta + 1, tentativas - 1);
  });
  s.listen(porta, '127.0.0.1', () => {
    portaLocal = porta;
    const url = `http://localhost:${porta}/`;
    console.log(`Jogos rodando em ${url}`);
    console.log(ABRIR ? 'Esta janela pode ficar minimizada. Ela fecha sozinha quando você fechar o jogo.' : 'Para desligar, aperte Ctrl+C.');
    if (ABRIR) { abre(url); vigia(); }
  });
}
if (NUVEM) {
  // No Cloud Run: todas as interfaces, a porta dele, sem janela e sem desligar sozinho.
  createServer(trata).listen(PRIMEIRA, '0.0.0.0', () => { portaLocal = PRIMEIRA; console.log(`Jogos na nuvem, porta ${PRIMEIRA}`); });
  setInterval(() => { const agora = Date.now(); for (const [ip, v] of criou) if (!v.some(t => agora - t < 3600000)) criou.delete(ip); }, 600000).unref();
} else sobe(PRIMEIRA);
