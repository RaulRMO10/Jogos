// O Stockfish em dois "cérebros": um analisa os seus lances, o outro faz o papel do adversário.
const NIVEIS = [
  { nome: 'Peão distraído', texto: 'Entrega peças sem querer. Bom para aquecer.', prof: 2, temp: 260, vacilo: 0.35, livro: 0.3 },
  { nome: 'Peão esperto', texto: 'Já captura o que está solto, mas ainda se perde.', prof: 3, temp: 180, vacilo: 0.22, livro: 0.5 },
  { nome: 'Cavalo afoito', texto: 'Ataca antes de pensar na defesa.', prof: 4, temp: 130, vacilo: 0.13, livro: 0.7 },
  { nome: 'Cavalo treinado', texto: 'Enxerga golpes de dois lances.', prof: 5, temp: 85, vacilo: 0.06, livro: 0.9 },
  { nome: 'Bispo calmo', texto: 'Erra pouco e espera o seu erro.', prof: 6, temp: 68, vacilo: 0.045, livro: 1 },
  { nome: 'Bispo sagaz', texto: 'Pune peça solta e conhece aberturas.', prof: 7, temp: 52, vacilo: 0.025, livro: 1 },
  { nome: 'Torre firme', texto: 'Pune quase todo descuido.', prof: 7, temp: 38, vacilo: 0.012, livro: 1 },
  { nome: 'Torre de ferro', texto: 'Quase não dá presente.', prof: 9, temp: 22, vacilo: 0, livro: 1 },
  { nome: 'Dama', texto: 'Só cai para quem calcula fundo.', elo: 2000, ms: 450, livro: 1 },
  { nome: 'Rei', texto: 'Stockfish sem freio. Ninguém ganha dele, mas dá para aprender.', ms: 900, livro: 1 },
];

// Escolha dos níveis baixos: quanto maior a "temperatura", mais o lance ruim entra no sorteio.
function sorteiaLance(linhas, legais, nivel, acaso = Math.random) {
  const nota = l => (l.mate != null ? (l.mate > 0 ? 3000 - l.mate : -3000 - l.mate) : l.cp), melhor = nota(linhas[0]);
  // Do nível 4 para cima, ninguém deixa passar uma dama de graça por distração.
  const obvio = nivel.vacilo < 0.1 && (!linhas[1] || melhor - nota(linhas[1]) > 400);
  if (!obvio && acaso() < nivel.vacilo) return legais[Math.floor(acaso() * legais.length)];
  const pesos = linhas.map(l => Math.exp((nota(l) - melhor) / nivel.temp));
  let x = acaso() * pesos.reduce((a, b) => a + b, 0);
  for (let i = 0; i < linhas.length; i++) if ((x -= pesos[i]) <= 0) return linhas[i].pv[0];
  return linhas[0].pv[0];
}

const Motor = (() => {
  // Servido com isolamento (servidor.mjs ou Vercel), o Stockfish usa vários núcleos. Aberto direto do disco, usa a versão de um núcleo embutida no arquivo.
  const rapido = () => self.crossOriginIsolated && /^https?:$/.test(location.protocol) && typeof SharedArrayBuffer !== 'undefined';
  const nucleos = Math.max(2, navigator.hardwareConcurrency || 4);
  let embutido = null;
  // O motor de um núcleo pesa 9,7 MB: só baixa se for preciso.
  const carregaEmbutido = () => (embutido ||= window.STOCKFISH ? Promise.resolve() : new Promise((ok, erro) => { const s = document.createElement('script'); s.src = 'lib/stockfish.js'; s.onload = ok; s.onerror = erro; document.head.append(s); }));
  class Cerebro {
    constructor(parte, hash) { this.parte = parte; this.hash = hash; this.fila = []; this.atual = null; this.quebrado = false; this.espera = []; }
    get fios() { return this.rapido ? Math.max(1, Math.min(12, Math.round(nucleos * this.parte))) : 1; }
    liga() {
      if (this.k || this.ligando) return;
      this.rapido = Motor.rapido && rapido();
      if (this.rapido) return this.abre(new Worker('lib/sf/stockfish-18-lite.js'));
      this.ligando = true;
      carregaEmbutido().then(() => {
        // Pelo arquivo local o navegador não deixa buscar o .wasm, então ele já vai embutido.
        const pre = '{const b=atob("' + STOCKFISH.wasm + '"),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);self.fetch=()=>Promise.resolve(new Response(u,{headers:{"Content-Type":"application/wasm"}}))}\n';
        const url = URL.createObjectURL(new Blob([pre, STOCKFISH.js], { type: 'text/javascript' }));
        this.ligando = false; this.abre(new Worker(url + '#motor.wasm'));
      }, () => this.falhou());
    }
    abre(k) {
      this.k = k; this.pronto = false;
      k.onmessage = e => String(e.data).split('\n').forEach(l => this.ouve(l.trim()));
      k.onerror = () => {
        // O motor de vários núcleos não abriu: volta para o de um núcleo sem perder o pedido em andamento.
        if (this.rapido && !this.pronto) { k.terminate(); this.k = null; Motor.rapido = false; if (this.atual) { this.fila.unshift(this.atual); this.atual = null; } this.espera = []; this.liga(); this.anda(); return; }
        this.falhou();
      };
      for (const m of ['uci', `setoption name Hash value ${this.rapido ? this.hash : 32}`, ...(this.rapido ? [`setoption name Threads value ${this.fios}`] : []), 'isready']) k.postMessage(m);
      this.espera.splice(0).forEach(m => k.postMessage(m));
    }
    falhou() { this.quebrado = true; this.ligando = false; this.limpa(true); Motor.aoFalhar?.(); }
    envia(m) { if (this.k) this.k.postMessage(m); else this.espera.push(m); }
    // aoMudar recebe as linhas a cada volta completa do motor, para quem quer ver a análise crescendo.
    // serve() diz se a resposta ainda interessa: pedido velho sai da fila sem gastar tempo.
    pede(fen, go, mpv = 1, opcoes = [], aoMudar = null, serve = null) {
      this.liga();
      return new Promise(ok => { if (this.quebrado) return ok(null); this.fila.push({ fen, go, mpv, opcoes, aoMudar, serve, ok }); this.anda(); });
    }
    anda() {
      if (this.atual) return;
      while (this.fila[0]?.serve && !this.fila[0].serve()) this.fila.shift().ok(null);
      if (!this.fila.length) return;
      const p = (this.atual = this.fila.shift());
      p.linhas = []; p.t = 0;
      for (const m of ['setoption name MultiPV value ' + p.mpv, ...p.opcoes, 'position fen ' + p.fen, 'go ' + p.go]) this.envia(m);
    }
    ouve(l) {
      if (l === 'readyok') { this.pronto = true; return; }
      const p = this.atual;
      if (!p) return;
      const m = l.match(/^info depth (\d+) .*?multipv (\d+) score (cp|mate) (-?\d+)(?! (?:lower|upper)bound).*? pv (.+)/);
      if (m) { this.pronto = true; p.linhas[m[2] - 1] = { d: +m[1], cp: m[3] === 'cp' ? +m[4] : null, mate: m[3] === 'mate' ? +m[4] : null, pv: m[5].split(' ').slice(0, 12) }; }
      if (m && p.aoMudar && !p.solto && p.linhas.length >= +m[2] && !p.linhas.slice(+m[2]).some(Boolean) && +m[1] >= 6 && p.linhas.every(x => x && x.d === +m[1]) && performance.now() - (p.t || 0) > 140) { p.t = performance.now(); p.aoMudar(p.linhas.slice()); }
      if (l.startsWith('bestmove')) { this.pronto = true; this.atual = null; p.ok(p.solto ? null : { linhas: p.linhas.filter(Boolean), lance: l.split(' ')[1] }); this.anda(); }
    }
    limpa(tudo) {
      this.fila.splice(0).forEach(p => p.ok(null));
      if (!this.atual) return;
      this.atual.solto = true;
      if (tudo) { this.atual.ok(null); this.atual = null; } else this.envia('stop');
    }
  }
  const analista = new Cerebro(0.5, 128), rival = new Cerebro(0.375, 64), memoria = new Map();

  // Análise de uma posição: [{ cp|mate, pv }] do ponto de vista de quem joga. Guarda o resultado para não repetir.
  function analisar(fen, { ms = 1000, linhas = 2, serve } = {}) {
    const pronto = memoria.get(fen);
    if (pronto && pronto.ms >= ms) return pronto.p;
    const p = analista.pede(fen, `depth 18 movetime ${ms}`, linhas, [], null, serve).then(r => { if (!r) { if (memoria.get(fen)?.p === p) memoria.delete(fen); return null; } return r.linhas; });
    memoria.set(fen, { ms, p });
    if (memoria.size > 600) memoria.delete(memoria.keys().next().value);
    return p;
  }
  // Análise ao vivo para explorar: os melhores lances de uma posição, melhorando enquanto você olha.
  // Usa o cérebro do adversário, que fica parado fora da partida. Uma posição por vez: pedir outra cancela a anterior.
  const vivos = new Map();
  function aoVivo(fen, aoMudar, { linhas = 4, ms = 7000, prof = analista.rapido ? 26 : 20 } = {}) {
    rival.limpa();
    const pronto = vivos.get(fen);
    if (pronto) aoMudar(pronto.linhas, pronto.fim);
    if (pronto?.fim) return;
    const guarda = (v, fim) => { vivos.delete(fen); vivos.set(fen, { linhas: v, fim }); if (vivos.size > 300) vivos.delete(vivos.keys().next().value); aoMudar(v, fim); };
    rival.pede(fen, `depth ${prof} movetime ${ms}`, linhas, ['setoption name UCI_LimitStrength value false'], v => guarda(v, false)).then(r => { if (r?.linhas.length) guarda(r.linhas, true); });
  }
  async function jogar(fen, nivel) {
    const n = NIVEIS[nivel - 1], legais = new Chess(fen).moves({ verbose: true }).map(m => m.from + m.to + (m.promotion || ''));
    if (legais.length === 1) return legais[0];
    if (n.temp) {
      const r = await rival.pede(fen, 'depth ' + n.prof, 12, ['setoption name UCI_LimitStrength value false']);
      return r && sorteiaLance(r.linhas, legais, n);
    }
    const op = n.elo ? ['setoption name UCI_LimitStrength value true', 'setoption name UCI_Elo value ' + n.elo] : ['setoption name UCI_LimitStrength value false'];
    return (await rival.pede(fen, 'movetime ' + n.ms, 1, op))?.lance;
  }
  // Defesa mais teimosa possível, para os finais das lições.
  const defender = fen => rival.pede(fen, 'depth 14 movetime 400', 1, ['setoption name UCI_LimitStrength value false']).then(r => r?.lance);
  return { rapido: true, analisar, aoVivo, jogar, defender, parar: () => rival.limpa(), limpar: () => { analista.limpa(); rival.limpa(); }, ligar: () => { analista.liga(); rival.liga(); }, aoFalhar: null,
    // Para mostrar na tela: quantos núcleos cada cérebro usa.
    get nucleos() { return analista.k ? analista.fios + (rival.k ? rival.fios : 0) : 0; } };
})();
if (typeof module !== 'undefined') module.exports = { NIVEIS, sorteiaLance };
