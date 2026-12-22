// Servidor local dos jogos. Sem dependências: só o Node.
//   node servidor.mjs           serve a pasta em http://localhost:8137
//   node servidor.mjs --abrir   também abre o jogo numa janela própria e desliga sozinho quando ela fecha
// Os cabeçalhos COOP/COEP isolam a página, e só assim o Stockfish pode usar vários núcleos do processador.
import { createServer, get } from 'node:http';
import { stat } from 'node:fs/promises';
import { createReadStream, existsSync } from 'node:fs';
import { extname, join, normalize, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const RAIZ = dirname(fileURLToPath(import.meta.url));
const PRIMEIRA = +process.env.PORTA || 8137;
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

async function responde(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/__vivo') { ultimoSinal = Date.now(); res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', ...ISOLA }); return res.end('jogos'); }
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

function sobe(porta, tentativas = 10) {
  const s = createServer((req, res) => responde(req, res).catch(() => { try { res.writeHead(500); res.end(); } catch { /* conexão já fechada */ } }));
  s.on('error', async e => {
    if (e.code !== 'EADDRINUSE' || !tentativas) { console.error('Não consegui ligar o servidor:', e.message); process.exit(1); }
    if (await ehNosso(porta)) { console.log(`Os jogos já estão rodando em http://localhost:${porta}/`); if (ABRIR) abre(`http://localhost:${porta}/`); return setTimeout(() => process.exit(0), 300); }
    sobe(porta + 1, tentativas - 1);
  });
  s.listen(porta, '127.0.0.1', () => {
    const url = `http://localhost:${porta}/`;
    console.log(`Jogos rodando em ${url}`);
    console.log(ABRIR ? 'Esta janela pode ficar minimizada. Ela fecha sozinha quando você fechar o jogo.' : 'Para desligar, aperte Ctrl+C.');
    if (ABRIR) { abre(url); vigia(); }
  });
}
sobe(PRIMEIRA);
