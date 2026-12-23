// QR code em SVG, feito aqui mesmo (modo byte, correção de erro média), para o celular entrar na sala apontando a câmera.
const QR = (() => {
  // Por versão (1 a 20): palavras de correção por bloco e quantos blocos, no nível M.
  const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
  const BLOCOS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];
  const NIVEL_M = 0;

  const modulosDados = v => {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return r;
  };
  const capacidade = v => Math.floor(modulosDados(v) / 8) - ECC[v - 1] * BLOCOS[v - 1];

  // Aritmética no corpo de 256 elementos (polinômio 0x11D) e o resto de Reed-Solomon.
  const vezes = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; };
  function divisor(grau) {
    const r = Array(grau).fill(0); r[grau - 1] = 1;
    let raiz = 1;
    for (let i = 0; i < grau; i++) {
      for (let j = 0; j < grau; j++) { r[j] = vezes(r[j], raiz); if (j + 1 < grau) r[j] ^= r[j + 1]; }
      raiz = vezes(raiz, 2);
    }
    return r;
  }
  function resto(dados, div) {
    const r = div.map(() => 0);
    for (const b of dados) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= vezes(c, f); }); }
    return r;
  }

  const alinhamentos = v => {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2, passo = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2, r = [6];
    for (let p = v * 4 + 17 - 7; r.length < n; p -= passo) r.splice(1, 0, p);
    return r;
  };
  const MASCARAS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
    (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];

  function matriz(texto) {
    const dados = new TextEncoder().encode(texto);
    let v = 1;
    while (v < 20 && 4 + (v <= 9 ? 8 : 16) + dados.length * 8 > capacidade(v) * 8) v++;
    const cap = capacidade(v) * 8, bits = [];
    const poe = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    poe(4, 4); poe(dados.length, v <= 9 ? 8 : 16);
    for (const b of dados) poe(b, 8);
    poe(0, Math.min(4, cap - bits.length));
    poe(0, (8 - (bits.length % 8)) % 8);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) poe(p, 8);
    const palavras = [];
    for (let i = 0; i < bits.length; i += 8) palavras.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));

    // Divide em blocos, calcula a correção de cada um e intercala.
    const nb = BLOCOS[v - 1], ne = ECC[v - 1], total = Math.floor(modulosDados(v) / 8), curtos = nb - (total % nb), tamCurto = Math.floor(total / nb), div = divisor(ne), blocos = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const d = palavras.slice(k, k + tamCurto - ne + (i < curtos ? 0 : 1));
      k += d.length;
      const ec = resto(d, div);
      if (i < curtos) d.push(0);
      blocos.push(d.concat(ec));
    }
    const final = [];
    for (let i = 0; i < blocos[0].length; i++) blocos.forEach((b, j) => { if (i !== tamCurto - ne || j >= curtos) final.push(b[i]); });

    const n = v * 4 + 17, M = Array.from({ length: n }, () => Array(n).fill(false)), F = Array.from({ length: n }, () => Array(n).fill(false));
    const marca = (x, y, escuro) => { M[y][x] = escuro; F[y][x] = true; };
    for (let i = 0; i < n; i++) { marca(6, i, i % 2 === 0); marca(i, 6, i % 2 === 0); }
    const olho = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && x < n && y >= 0 && y < n) marca(x, y, d !== 2 && d !== 4); } };
    olho(3, 3); olho(n - 4, 3); olho(3, n - 4);
    const al = alinhamentos(v), u = al.length - 1;
    al.forEach((a, i) => al.forEach((b, j) => {
      if ((!i && !j) || (!i && j === u) || (i === u && !j)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) marca(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const formato = m => {
      const d = (NIVEL_M << 3) | m;
      let r = d;
      for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const f = ((d << 10) | r) ^ 0x5412, b = i => ((f >>> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) marca(8, i, b(i));
      marca(8, 7, b(6)); marca(8, 8, b(7)); marca(7, 8, b(8));
      for (let i = 9; i < 15; i++) marca(14 - i, 8, b(i));
      for (let i = 0; i < 8; i++) marca(n - 1 - i, 8, b(i));
      for (let i = 8; i < 15; i++) marca(8, n - 15 + i, b(i));
      marca(8, n - 8, true);
    };
    formato(0);
    if (v >= 7) {
      let r = v;
      for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      const f = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const b = ((f >>> i) & 1) === 1, a = n - 11 + (i % 3), c = Math.floor(i / 3); marca(a, c, b); marca(c, a, b); }
    }
    // Os dados descem e sobem em colunas duplas, da direita para a esquerda.
    let i = 0;
    for (let dir = n - 1; dir >= 1; dir -= 2) {
      if (dir === 6) dir = 5;
      for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
        const x = dir - j, sobe = ((dir + 1) & 2) === 0, y = sobe ? n - 1 - vert : vert;
        if (!F[y][x] && i < final.length * 8) { M[y][x] = ((final[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
      }
    }
    // Escolhe a máscara que deixa o desenho mais fácil de ler.
    const aplicar = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && MASCARAS[m](x, y)) M[y][x] = !M[y][x]; };
    let melhor = 0, menor = Infinity;
    for (let m = 0; m < 8; m++) {
      aplicar(m); formato(m);
      const p = penalidade(M, n);
      if (p < menor) { menor = p; melhor = m; }
      aplicar(m);
    }
    aplicar(melhor); formato(melhor);
    return M;
  }

  function penalidade(M, n) {
    let p = 0, escuros = 0;
    const linha = (get) => {
      let corrida = 1;
      for (let i = 1; i <= n; i++) {
        if (i < n && get(i) === get(i - 1)) corrida++;
        else { if (corrida >= 5) p += 3 + corrida - 5; corrida = 1; }
      }
      // Parecido com um olho: 1 0 1 1 1 0 1 com quatro claros de um lado.
      for (let i = -4; i < n; i++) {
        const at = k => (k >= 0 && k < n ? get(k) : false);
        const nucleo = at(i) && !at(i + 1) && at(i + 2) && at(i + 3) && at(i + 4) && !at(i + 5) && at(i + 6);
        if (nucleo && ((!at(i - 1) && !at(i - 2) && !at(i - 3) && !at(i - 4)) || (!at(i + 7) && !at(i + 8) && !at(i + 9) && !at(i + 10)))) p += 40;
      }
    };
    for (let y = 0; y < n; y++) linha(x => M[y][x]);
    for (let x = 0; x < n; x++) linha(y => M[y][x]);
    for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (M[y][x]) escuros++;
    p += (Math.ceil(Math.abs(escuros * 20 - n * n * 10) / (n * n)) - 1) * 10;
    return p;
  }

  function svg(texto, { cor = '#111', fundo = '#fff', margem = 4 } = {}) {
    const M = matriz(texto), n = M.length, t = n + margem * 2;
    let d = '';
    M.forEach((l, y) => l.forEach((e, x) => { if (e) d += `M${x + margem} ${y + margem}h1v1h-1z`; }));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges" role="img"><rect width="${t}" height="${t}" fill="${fundo}"/><path d="${d}" fill="${cor}"/></svg>`;
  }

  return { matriz, svg };
})();
if (typeof module === 'object') module.exports = QR;
