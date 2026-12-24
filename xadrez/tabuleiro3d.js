// O tabuleiro em 3D: peças torneadas em madeira, luz e sombra de verdade.
// Tem a mesma interface do tabuleiro plano (tabuleiro.js): mostrar, girar, marcar, setas e chegada.
// A madeira não é foto: é calculada na placa de vídeo, então fica nítida em qualquer zoom e cada peça tem o seu veio.

// ---------- acabamentos ----------
// Cores em sRGB. claro/escuro: as duas cores do veio. aneis: quantos anéis por casa. fibra: quanto aparece a fibra fina.
const TEMAS_3D = {
  nogueira: {
    nome: 'Nogueira', texto: 'Bordo e nogueira, peças de buxo e pau-rosa.', fundo: ['#3b2b1f', '#120c08'],
    casaC: ['#ecd2a2', '#cfa66c', 6.5, 0.7], casaE: ['#83522f', '#3e2213', 8, 1], moldura: ['#5c3621', '#24130a', 7.5], filete: '#f0d39c',
    w: { cor: ['#f3d9a6', '#d2a56a', 11, 0.55], mancha: 0.1, rug: 0.4, verniz: 0.55 }, b: { cor: ['#5a3322', '#170a06', 10, 0.9], mancha: 0.16, rug: 0.34, verniz: 0.7 },
  },
  mogno: {
    nome: 'Mogno', texto: 'Bétula e mogno avermelhado.', fundo: ['#3d2018', '#140806'],
    casaC: ['#f2e0bd', '#d9b783', 6, 0.6], casaE: ['#93402a', '#4b170b', 7.5, 1], moldura: ['#702c18', '#2a0b04', 7], filete: '#f3d9a4',
    w: { cor: ['#f6e1b8', '#d6ae74', 11, 0.55], mancha: 0.1, rug: 0.4, verniz: 0.55 }, b: { cor: ['#7e331c', '#2a0b04', 10, 0.9], mancha: 0.18, rug: 0.33, verniz: 0.72 },
  },
  ebano: {
    nome: 'Ébano', texto: 'Ébano e marfim, com filete dourado.', fundo: ['#2b2724', '#0b0a09'],
    casaC: ['#f4e9d2', '#ddc9a5', 4.5, 0.45], casaE: ['#4a3a30', '#16100c', 9, 0.8], moldura: ['#251c17', '#070504', 9], filete: '#e0b862',
    w: { cor: ['#f6eedd', '#e0d0b0', 9, 0.25], mancha: 0.05, rug: 0.3, verniz: 0.8 }, b: { cor: ['#2e231e', '#060404', 12, 0.6], mancha: 0.1, rug: 0.24, verniz: 0.9 },
  },
  marmore: {
    nome: 'Mármore', texto: 'Mármore branco e verde, peças de pedra polida.', fundo: ['#28302d', '#0b0f0e'], marmore: true,
    casaC: ['#f1eee8', '#9b958d'], casaE: ['#23312b', '#8aa598'], moldura: ['#3b2a20', '#130b07', 7], filete: '#cfa65c',
    w: { cor: ['#f4f1ec', '#aaa298'], rug: 0.2, verniz: 0.9 }, b: { cor: ['#26272a', '#7a7671'], rug: 0.18, verniz: 1 },
  },
};

const Tabuleiro3D = (() => {
  const T = window.THREE;
  if (!T) return { suportado: () => false };
  const CALMO3 = matchMedia('(prefers-reduced-motion: reduce)');
  const V2 = (x, y) => new T.Vector2(x, y);
  const LADO = 4.6, ALTURA = 0.3; // meia largura do tabuleiro com a moldura, e a espessura dele

  // ---------- ruído e madeira em GLSL ----------
  const GLSL = `
    float h3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    float r3(vec3 x) {
      vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
      return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
    }
    float fbm3(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * r3(p); p = p * 2.07 + 11.3; a *= .5; } return v; }
    // p no espaço do tronco: o eixo da árvore é o y. A distância até ele dá os anéis.
    // mancha: quanto o veio ondula e escurece em manchas largas (tábua) ou fica fino e reto (peça torneada).
    vec3 madeira(vec3 p, vec3 claro, vec3 escuro, float aneis, float fibra, float mancha, out float rug) {
      float torce = fbm3(p * vec3(1.2, .16, 1.2));
      float r = length(p.xz) * aneis + torce * (1. + 3.8 * mancha);
      float a = fract(r);
      float tardio = smoothstep(.5, .86, a) * (1. - smoothstep(.9, 1., a));
      float fio = r3(vec3(p.x * 70., p.y * 2.4, p.z * 70.));
      float poro = smoothstep(.74, .96, r3(vec3(p.x * 150., p.y * 7., p.z * 150.)));
      float t = clamp(tardio * (.26 + .8 * mancha) + (fio - .5) * .3 * fibra + (torce - .45) * mancha + poro * .2 * fibra, 0., 1.);
      rug = 1. + tardio * .1 + poro * .25 * fibra;
      return mix(claro, escuro, t);
    }
    // Mármore: veios que mudam de espessura e somem aos poucos, sobre uma base com nuvens.
    vec3 marmore(vec3 p, vec3 base, vec3 veio, out float rug) {
      float t1 = fbm3(p * .8), t2 = fbm3(p * 2.1 + 5.);
      float v = abs(sin((p.x * .8 + p.z * .5 + p.y * .35) * 1.5 + t1 * 6.5 + t2 * 1.6));
      float larg = .015 + .07 * fbm3(p * 1.4 + 19.), forte = smoothstep(.32, .68, fbm3(p * 1.1 + 31.));
      float fino = (1. - smoothstep(0., larg, v)) * forte;
      float nevoa = (1. - smoothstep(0., .45, v)) * .16 * (.4 + forte);
      float v2 = abs(sin((p.z * 1.3 - p.x * .6) * 2.2 + t2 * 5.)), fio = (1. - smoothstep(0., .012, v2)) * .35 * smoothstep(.55, .8, fbm3(p * 1.7 + 47.));
      float nuvem = fbm3(p * 3.3 + 7.);
      rug = 1. - fino * .2;
      vec3 c = mix(base, mix(base, veio, .22), smoothstep(.3, .8, nuvem));
      return mix(c, veio, clamp(fino * .75 + nevoa + fio, 0., .85));
    }`;
  function comShader(m, u, frag, chave) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPosO; varying vec3 vNrmO;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPosO = position; vNrmO = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vPosO; varying vec3 vNrmO;\n${Object.keys(u).map(k => `uniform ${u[k].tipo} ${k};`).join('\n')}\n${GLSL}\n${frag.funcoes || ''}`)
        .replace('#include <map_fragment>', `#include <map_fragment>\nfloat rugM = 1.;\n${frag.cor}\n`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * rugM, .04, 1.);');
    };
    m.customProgramCacheKey = () => chave;
    return m;
  }
  const un = (tipo, value) => ({ tipo, value });

  // ---------- peças torneadas ----------
  // Um perfil é uma lista de trechos, de baixo para cima. Cada trecho é liso por dentro e faz quina com o próximo.
  // ['r', [raio, y]...] retas; ['c', ...] curva suave; ['b', y do centro, raio, ângulo inicial] meia bola até o topo.
  const LADOS = 64;
  function torneia(trechos) {
    const v = [];
    for (const t of trechos) {
      if (t[0] === 'r') { for (let i = 1; i < t.length - 1; i++) v.push(new T.LatheGeometry([V2(...t[i]), V2(...t[i + 1])], LADOS)); continue; }
      let pts;
      if (t[0] === 'b') { const [, cy, r, a0] = t, n = 20; pts = []; for (let i = 0; i <= n; i++) { const a = a0 + ((Math.PI / 2 - a0) * i) / n; pts.push(V2(Math.max(0, Math.cos(a) * r), cy + Math.sin(a) * r)); } pts.at(-1).x = 0; }
      else pts = new T.SplineCurve(t.slice(1).map(p => V2(...p))).getPoints(Math.max(8, (t.length - 2) * 7));
      v.push(new T.LatheGeometry(pts, LADOS));
    }
    return v;
  }
  // Pé comum: base com feltro, bisel, garganta e um anel.
  const pe = R => [['r', [0, 0.012], [R, 0.012], [R, 0.052]], ['c', [R, 0.052], [R - 0.008, 0.068], [R - 0.034, 0.079]], ['c', [R - 0.034, 0.079], [R * 0.79, 0.094], [R * 0.745, 0.112]], ['c', [R * 0.745, 0.112], [R * 0.805, 0.128], [R * 0.79, 0.146], [R * 0.69, 0.157]]];
  // Bola que encosta no pescoço em x = rx.
  const bola = (cy, r, rx) => { const a0 = -Math.acos(rx / r); return { inicio: [rx, cy + Math.sin(a0) * r], t: ['b', cy, r, a0] }; };
  const colar = (r0, y, R, r1) => [['r', [r0, y], [R, y + 0.012]], ['c', [R, y + 0.012], [R + 0.011, y + 0.028], [R, y + 0.044]], ['r', [R, y + 0.044], [r1, y + 0.054]]];

  const PERFIS = {
    p() {
      const R = 0.27, b = bola(0.565, 0.118, 0.079);
      return torneia([...pe(R), ['c', [R * 0.69, 0.157], [0.15, 0.2], [0.118, 0.28], [0.1, 0.36], [0.098, 0.383]], ...colar(0.098, 0.383, 0.168, 0.088), ['c', [0.088, 0.437], [0.077, 0.455], b.inicio], b.t]);
    },
    r() {
      const R = 0.31, v = torneia([...pe(R), ['c', [R * 0.69, 0.157], [0.19, 0.2], [0.176, 0.34], [0.172, 0.49], [0.18, 0.56]], ['c', [0.18, 0.56], [0.2, 0.598], [0.236, 0.622], [0.252, 0.63]],
        ['r', [0.252, 0.63], [0.252, 0.648], [0.238, 0.652], [0.238, 0.7], [0.168, 0.7], [0.168, 0.742], [0, 0.742]]]);
      // Seis ameias em volta do topo.
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3, w = 0.36, s = new T.Shape();
        s.absarc(0, 0, 0.238, a - w, a + w, false); s.absarc(0, 0, 0.168, a + w * 0.85, a - w * 0.85, true); s.closePath();
        const g = new T.ExtrudeGeometry(s, { depth: 0.082, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2, curveSegments: 10 });
        g.rotateX(-Math.PI / 2); g.translate(0, 0.708, 0); v.push(alisa(g));
      }
      return v;
    },
    n() {
      const R = 0.31, v = torneia([...pe(R), ['c', [R * 0.69, 0.157], [0.2, 0.176], [0.205, 0.196]], ['r', [0.205, 0.196], [0.205, 0.214], [0, 0.214]]]);
      const s = new T.Shape();
      s.moveTo(-0.165, 0.19);
      s.bezierCurveTo(-0.215, 0.36, -0.2, 0.53, -0.13, 0.665);
      s.bezierCurveTo(-0.1, 0.745, -0.075, 0.8, -0.055, 0.85);
      s.lineTo(-0.04, 0.925); s.lineTo(-0.002, 0.845);
      s.bezierCurveTo(0.07, 0.815, 0.14, 0.74, 0.19, 0.645);
      s.bezierCurveTo(0.215, 0.595, 0.236, 0.555, 0.226, 0.518);
      s.bezierCurveTo(0.215, 0.482, 0.17, 0.47, 0.13, 0.49);
      s.bezierCurveTo(0.092, 0.508, 0.062, 0.52, 0.042, 0.5);
      s.bezierCurveTo(0.085, 0.42, 0.172, 0.33, 0.158, 0.19);
      s.lineTo(-0.165, 0.19);
      const g = new T.ExtrudeGeometry(s, { depth: 0.15, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.036, bevelSegments: 5, curveSegments: 24 });
      g.translate(0, 0, -0.075); v.push(alisa(g));
      // Olhos em relevo e a crina.
      for (const z of [-1, 1]) { const o = new T.SphereGeometry(0.021, 14, 10); o.translate(0.105, 0.705, z * 0.108); v.push(o); }
      const crina = new T.CapsuleGeometry(0.032, 0.36, 6, 12); crina.rotateZ(-0.42); crina.translate(-0.188, 0.6, 0); v.push(crina);
      return v;
    },
    b() {
      const R = 0.3, b = bola(0.962, 0.042, 0.034);
      return torneia([...pe(R), ['c', [R * 0.69, 0.157], [0.17, 0.21], [0.13, 0.34], [0.105, 0.48], [0.1, 0.54]], ...colar(0.1, 0.54, 0.186, 0.12),
        ['c', [0.12, 0.594], [0.148, 0.606], [0.12, 0.619]], ['r', [0.12, 0.619], [0.086, 0.624]],
        ['c', [0.086, 0.624], [0.122, 0.66], [0.151, 0.72], [0.149, 0.79], [0.121, 0.86], [0.072, 0.912], b.inicio], b.t]);
    },
    q() {
      const R = 0.33, b = bola(1.116, 0.05, 0.04), v = torneia([...pe(R), ['c', [R * 0.69, 0.157], [0.19, 0.22], [0.145, 0.38], [0.118, 0.55], [0.112, 0.62]], ...colar(0.112, 0.62, 0.205, 0.13),
        ['c', [0.13, 0.674], [0.16, 0.69], [0.13, 0.706]], ['r', [0.13, 0.706], [0.1, 0.71]],
        ['c', [0.1, 0.71], [0.11, 0.78], [0.15, 0.88], [0.2, 0.95], [0.213, 0.966]], ['r', [0.213, 0.966], [0.213, 0.985], [0.17, 0.99]],
        ['c', [0.17, 0.99], [0.14, 1.03], [0.08, 1.07], b.inicio], b.t]);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, o = new T.SphereGeometry(0.031, 14, 10); o.translate(Math.cos(a) * 0.196, 1.0, Math.sin(a) * 0.196); v.push(o); }
      return v;
    },
    k() {
      const R = 0.34, v = torneia([...pe(R), ['c', [R * 0.69, 0.157], [0.195, 0.23], [0.15, 0.4], [0.123, 0.58], [0.118, 0.66]], ...colar(0.118, 0.66, 0.21, 0.135),
        ['c', [0.135, 0.714], [0.165, 0.73], [0.135, 0.746]], ['r', [0.135, 0.746], [0.105, 0.751]],
        ['c', [0.105, 0.751], [0.115, 0.83], [0.16, 0.94], [0.2, 1.0], [0.206, 1.01]], ['r', [0.206, 1.01], [0.206, 1.03], [0.16, 1.035]],
        ['c', [0.16, 1.035], [0.12, 1.08], [0.07, 1.108], [0.05, 1.114]], ['r', [0.05, 1.114], [0, 1.12]]]);
      const a = new T.RoundedBoxGeometry(0.062, 0.21, 0.062, 3, 0.016); a.translate(0, 1.21, 0);
      const c = new T.RoundedBoxGeometry(0.18, 0.058, 0.062, 3, 0.016); c.translate(0, 1.235, 0);
      v.push(a, c);
      return v;
    },
  };
  const RAIO = { p: 0.27, r: 0.31, n: 0.31, b: 0.3, q: 0.33, k: 0.34 };
  const ALTO = { p: 0.68, r: 0.79, n: 0.93, b: 1.0, q: 1.17, k: 1.31 };
  // Normais suaves numa geometria que veio facetada (o extrudado sai assim).
  function alisa(g) {
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = T.mergeVertices(g, 1e-4); g.computeVertexNormals(); g = g.toNonIndexed();
    g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  }
  let GEO = null;
  // O contorno de cada tipo de peça em fatias: em cada altura, o raio do ponto mais afastado do eixo. Contém a peça inteira.
  const FATIAS = {};
  function fatias(g, n = 40) {
    const pos = g.attributes.position, ix = g.index, bb = g.boundingBox, y0 = bb.min.y, h = (bb.max.y - y0) / n, r = new Float32Array(n);
    const qtd = ix ? ix.count : pos.count, v = k => (ix ? ix.getX(k) : k);
    for (let i = 0; i + 2 < qtd; i += 3) {
      let ya = Infinity, yb = -Infinity, rm = 0;
      for (let k = 0; k < 3; k++) { const j = v(i + k), y = pos.getY(j); ya = Math.min(ya, y); yb = Math.max(yb, y); rm = Math.max(rm, Math.hypot(pos.getX(j), pos.getZ(j))); }
      const a = Math.max(0, Math.floor((ya - y0) / h)), b = Math.min(n - 1, Math.floor((yb - y0) / h));
      for (let s = a; s <= b; s++) r[s] = Math.max(r[s], rm);
    }
    return { n, y0, h, r, raio: Math.max(...r) };
  }
  // Onde o raio entra no cilindro em pé (base em y0, altura h, raio r); null se não cruza.
  function cruzaCilindro(o, d, cx, y0, cz, r, h) {
    const ox = o.x - cx, oz = o.z - cz, a = d.x * d.x + d.z * d.z, b = 2 * (ox * d.x + oz * d.z), c = ox * ox + oz * oz - r * r;
    let t0 = -Infinity, t1 = Infinity;
    if (a < 1e-12) { if (c > 0) return null; }
    else { const disc = b * b - 4 * a * c; if (disc < 0) return null; const q = Math.sqrt(disc); t0 = (-b - q) / (2 * a); t1 = (-b + q) / (2 * a); }
    if (Math.abs(d.y) < 1e-12) { if (o.y < y0 || o.y > y0 + h) return null; }
    else { let u0 = (y0 - o.y) / d.y, u1 = (y0 + h - o.y) / d.y; if (u0 > u1) [u0, u1] = [u1, u0]; t0 = Math.max(t0, u0); t1 = Math.min(t1, u1); }
    return t0 > t1 || t1 < 0 ? null : Math.max(t0, 0);
  }
  function geometrias() {
    if (GEO) return GEO;
    GEO = {};
    for (const t in PERFIS) {
      const partes = PERFIS[t]().map(g => (g.index ? g.toNonIndexed() : g));
      partes.forEach(g => { if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); });
      const madeira = T.mergeGeometries(partes), feltro = new T.CylinderGeometry(RAIO[t] - 0.012, RAIO[t] - 0.012, 0.012, LADOS, 1).toNonIndexed();
      feltro.translate(0, 0.006, 0);
      GEO[t] = T.mergeGeometries([madeira, feltro], true);
      GEO[t].computeBoundingSphere(); GEO[t].computeBoundingBox();
      FATIAS[t] = fatias(GEO[t]);
      partes.forEach(g => g.dispose()); madeira.dispose(); feltro.dispose();
    }
    return GEO;
  }

  // ---------- materiais ----------
  const FRAG_PECA = {
    funcoes: '',
    cor: `vec3 pM = vPosO + uSemente;
      #ifdef MARMORE
      vec3 corM = marmore(pM * 1.5, uClaro, uEscuro, rugM);
      #else
      vec3 corM = madeira(pM, uClaro, uEscuro, uAneis, uFibra, uMancha, rugM);
      #endif
      if (uFenda > .5) { float f = (1. - smoothstep(.0045, .012, abs(dot(vPosO, normalize(vec3(.78, .63, 0.))) - .55))) * step(.02, vPosO.x) * step(.66, vPosO.y); corM *= 1. - .85 * f; rugM += f; }
      diffuseColor.rgb *= corM;`,
  };
  function materialPeca(tema, cor, t) {
    const a = tema[cor], u = {
      uClaro: un('vec3', new T.Color(a.cor[0])), uEscuro: un('vec3', new T.Color(a.cor[1])), uAneis: un('float', a.cor[2] || 6), uFibra: un('float', a.cor[3] ?? 1), uMancha: un('float', a.mancha ?? 0.12),
      uSemente: un('vec3', new T.Vector3(2.4 + Math.random() * 2.2, Math.random() * 50, 2.4 + Math.random() * 2.2)), uFenda: un('float', t === 'b' ? 1 : 0),
    };
    const m = comShader(new T.MeshPhysicalMaterial({ roughness: a.rug, metalness: 0, clearcoat: a.verniz, clearcoatRoughness: 0.24 }), u, FRAG_PECA, 'peca3d');
    m.userData.u = u; marmoreia(m, tema);
    return m;
  }
  function vestePeca(m, tema, cor, t) {
    const a = tema[cor], u = m.userData.u;
    u.uClaro.value.set(a.cor[0]); u.uEscuro.value.set(a.cor[1]); u.uAneis.value = a.cor[2] || 6; u.uFibra.value = a.cor[3] ?? 1; u.uMancha.value = a.mancha ?? 0.12; u.uFenda.value = t === 'b' ? 1 : 0;
    m.roughness = a.rug; m.clearcoat = a.verniz;
  }
  // Mármore ou madeira é um #define (MARMORE), não um uniform: cada programa leva só um dos dois desenhos,
  // e casas e moldura dividem a mesma chamada de madeira. Assim o sombreador compila bem mais rápido.
  function marmoreia(m, tema) { if (tema.marmore) m.defines.MARMORE = ''; else delete m.defines.MARMORE; }
  const FRAG_TAB = {
    funcoes: `
      vec3 ptMoldura(vec3 p, vec3 n) {
        vec2 q = p.xz;
        if (n.y > .5) return abs(q.x) > abs(q.y) ? vec3(abs(q.x) - 4.3, q.y + 31., 2.9) : vec3(abs(q.y) - 4.3, q.x + 57., 2.9);
        return vec3(p.y * 1.4 + .2, (abs(n.x) > .5 ? q.y : q.x) + 83., 3.1);
      }`,
    cor: `vec3 corM; vec2 q = vPosO.xz; float mq = max(abs(q.x), abs(q.y));
      bool casa = vNrmO.y > .5 && mq < 4.;
      vec2 c = floor(q + 4.), l = fract(q + 4.);
      float s = h3(vec3(c * 1.37, 5.1)), sv = h3(vec3(c * 2.11, 9.7));
      bool escura = mod(c.x + c.y, 2.) > .5;
      vec3 pt = casa ? vec3(l.x - .5 + (s - .5) * 2.4, l.y * .9 + sv * 40., 2.4 + s * 2.6) : ptMoldura(vPosO, vNrmO);
      vec3 c1 = casa ? (escura ? uE1 : uC1) : uM1, c2 = casa ? (escura ? uE2 : uC2) : uM2;
      float an = casa ? (escura ? uAE : uAC) : uAM, fi = casa ? (escura ? uFE : uFC) : 1., ma = casa && !escura ? .36 : .42;
      #ifdef MARMORE
      if (casa) corM = marmore(vec3(q.x, (escura ? s : sv) * 3., q.y) * .8 + (escura ? 13. : 41.), c1, c2, rugM); else
      #endif
      corM = madeira(pt, c1, c2, an, fi, ma, rugM);
      if (casa) {
        vec2 d = min(l, 1. - l); float j = min(d.x, d.y);
        corM *= mix(.74, 1., smoothstep(.0, .01, j));
      } else if (vNrmO.y > .5) {
        float f = smoothstep(4.04, 4.05, mq) * (1. - smoothstep(4.08, 4.09, mq));
        float g = 1. - smoothstep(4., 4.016, mq);
        corM = mix(corM, uFilete, f); corM *= 1. - .55 * g;
        float a = texture2D(uRot, q / ${(LADO * 2).toFixed(1)} + .5).a;
        corM = mix(corM, uFilete, a * .94); rugM = mix(rugM, 1.3, a);
      }
      diffuseColor.rgb *= corM;`,
  };
  function materialTabuleiro(tema, rotulos) {
    const c = x => new T.Color(x), u = {
      uC1: un('vec3', c(tema.casaC[0])), uC2: un('vec3', c(tema.casaC[1])), uE1: un('vec3', c(tema.casaE[0])), uE2: un('vec3', c(tema.casaE[1])),
      uM1: un('vec3', c(tema.moldura[0])), uM2: un('vec3', c(tema.moldura[1])), uFilete: un('vec3', c(tema.filete)),
      uAC: un('float', tema.casaC[2] || 6), uAE: un('float', tema.casaE[2] || 8), uFC: un('float', tema.casaC[3] ?? 0.7), uFE: un('float', tema.casaE[3] ?? 1), uAM: un('float', tema.moldura[2] || 7),
      uRot: un('sampler2D', rotulos),
    };
    const m = comShader(new T.MeshPhysicalMaterial({ roughness: 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.2 }), u, FRAG_TAB, 'tab3d');
    m.userData.u = u; marmoreia(m, tema);
    return m;
  }
  function vesteTabuleiro(m, tema) {
    const u = m.userData.u;
    u.uC1.value.set(tema.casaC[0]); u.uC2.value.set(tema.casaC[1]); u.uE1.value.set(tema.casaE[0]); u.uE2.value.set(tema.casaE[1]);
    u.uM1.value.set(tema.moldura[0]); u.uM2.value.set(tema.moldura[1]); u.uFilete.value.set(tema.filete);
    u.uAC.value = tema.casaC[2] || 6; u.uAE.value = tema.casaE[2] || 8; u.uFC.value = tema.casaC[3] ?? 0.7; u.uFE.value = tema.casaE[3] ?? 1; u.uAM.value = tema.moldura[2] || 7;
    m.clearcoat = tema.marmore ? 0.8 : 0.55; m.roughness = tema.marmore ? 0.25 : 0.42;
  }
  // Letras e números gravados na moldura, nos quatro lados: cada jogador lê os do seu lado.
  function rotulos() {
    const S = 2048, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'), px = v => ((v + LADO) / (LADO * 2)) * S, meio = 4.3;
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${Math.round((0.27 / (LADO * 2)) * S)}px Georgia, 'Times New Roman', serif`;
    const escreve = (t, x, z, giro) => { g.save(); g.translate(px(x), px(z)); g.rotate(giro); g.fillText(t, 0, 0); g.restore(); };
    for (let i = 0; i < 8; i++) {
      const l = 'abcdefgh'[i], x = i - 3.5, n = String(8 - i), z = i - 3.5;
      escreve(l, x, meio, 0); escreve(l, x, -meio, Math.PI);
      escreve(n, -meio, z, 0); escreve(n, meio, z, Math.PI);
    }
    const t = new T.CanvasTexture(cv); t.flipY = false; t.anisotropy = 8; t.colorSpace = T.NoColorSpace;
    return t;
  }

  // Destaques das casas: um quadro 8x8 de códigos e um shader que desenha tudo de uma vez, nítido em qualquer tamanho.
  // r: preenchimento (1 último, 2 escolhida, 3 erro, 4 grave, 5 imprecisão, 6 dica, 7 em cima), g: 1 ponto, 2 anel, b: xeque, a: cursor do teclado.
  const PREENCHE = { ultimo: 1, sel: 2, erro: 3, grave: 4, imprecisao: 5, dica: 6, sobre: 7 };
  function materialDestaques(estado) {
    const v4 = (h, a) => { const c = new T.Color(h); return new T.Vector4(c.r, c.g, c.b, a); };
    return new T.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
      uniforms: {
        uEst: { value: estado },
        uCor: { value: [v4('#000000', 0), v4('#f6d873', 0.3), v4('#ffe58a', 0.42), v4('#f0762a', 0.55), v4('#ee3350', 0.52), v4('#e8b02c', 0.5), v4('#6fb3ff', 0.48), v4('#ffffff', 0.16)] },
        uAlvo: { value: new T.Vector4(0.08, 0.05, 0.03, 0.42) }, uCursor: { value: new T.Vector3(1, 0.82, 0.3) },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        uniform sampler2D uEst; uniform vec4 uCor[8]; uniform vec4 uAlvo; uniform vec3 uCursor; varying vec2 vUv;
        vec4 sobre(vec4 b, vec4 c) { float a = c.a + b.a * (1. - c.a); return a < 1e-4 ? vec4(0.) : vec4((c.rgb * c.a + b.rgb * b.a * (1. - c.a)) / a, a); }
        void main() {
          vec2 q = vUv * 8., c = floor(q), l = fract(q) - .5;
          vec4 e = floor(texture2D(uEst, (c + .5) / 8.) * 255. + .5);
          vec4 cor = uCor[int(e.r)];
          float d = length(l), w = fwidth(d) * 1.2, b = max(abs(l.x), abs(l.y)), wb = fwidth(b) * 1.2;
          if (e.r == 7.) cor = sobre(cor, vec4(1., 1., 1., .8 * smoothstep(.435 - wb, .435 + wb, b)));
          if (e.b > .5) cor = sobre(cor, vec4(1., .1, .16, .88 * (1. - smoothstep(.12, .66, d))));
          if (e.g == 1.) cor = sobre(cor, vec4(uAlvo.rgb, uAlvo.a * (1. - smoothstep(.14 - w, .14 + w, d))));
          if (e.g == 2.) cor = sobre(cor, vec4(uAlvo.rgb, uAlvo.a * smoothstep(.405 - w, .405 + w, d) * (1. - smoothstep(.48 - w, .48 + w, d))));
          if (e.a > .5) cor = sobre(cor, vec4(uCursor, smoothstep(.43 - wb, .43 + wb, b) * (1. - smoothstep(.5 - wb, .5, b))));
          gl_FragColor = cor;
        }`,
    });
  }

  // Curva de tempo de um movimento: sai devagar, corre no meio e pousa macio.
  const bezier = (x1, y1, x2, y2) => k => {
    let t = k;
    for (let i = 0; i < 6; i++) { const x = 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t - k, dx = 3 * (1 - t) * (1 - t) * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2); if (Math.abs(dx) < 1e-6) break; t = Math.min(1, Math.max(0, t - x / dx)); }
    return 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
  };
  const ANDA = bezier(0.34, 0.06, 0.2, 1), SAI = k => 1 - (1 - k) ** 3, ENTRA = k => k * k * k, LINEAR = k => k, MOLE = k => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
  const VISTAS = { inclinada: 0.68, cima: 0.2, baixa: 0.98 };

  class Tabuleiro3D {
    // Sem criar um contexto só para testar (custava um quarto de segundo na abertura): se a placa recusar, o App cai no plano.
    static suportado() { return !!window.WebGL2RenderingContext && !Tabuleiro3D.falhou; }
    constructor(raiz, aoJogar, { tema = 'nogueira', vista = 'inclinada', dicas = true } = {}) {
      this.aoJogar = aoJogar; this.raiz = raiz; this.tres = true;
      this.cor = 'w'; this.quem = null; this.fen = ''; this.sel = null; this.pecas = new Map(); this.marcas = {}; this.setasV = []; this.legais = [];
      this.anims = new Set(); this.nomeTema = TEMAS_3D[tema] ? tema : 'nogueira'; this.mostraDicas = dicas;
      this.cam3 = { theta: 0, phi: VISTAS[vista] ?? VISTAS.inclinada, zoom: 1 }; this.vistaNome = VISTAS[vista] ? vista : 'inclinada';
      raiz.classList.add('tabuleiro', 't3d');
      raiz.innerHTML = '<canvas class="t3d-tela"></canvas><div class="tb-promo" hidden></div><div class="so-leitor" aria-live="polite"></div>';
      [this.tela, this.elPromo, this.fala] = raiz.children;
      raiz.tabIndex = 0; raiz.setAttribute('role', 'application');
      raiz.setAttribute('aria-label', 'Tabuleiro em 3D. Use as setas para andar pelas casas, Enter para escolher a peça e a casa.');
      this.monta();
      this.ouvintes = [];
      const ouve = (alvo, ev, f, op) => { alvo.addEventListener(ev, f, op); this.ouvintes.push([alvo, ev, f, op]); };
      ouve(this.tela, 'pointerdown', e => this.pega(e));
      ouve(this.tela, 'contextmenu', e => e.preventDefault());
      ouve(this.tela, 'wheel', e => this.roda(e), { passive: false });
      ouve(this.tela, 'dblclick', e => { if (!this.pecaEm(e)) this.vista(this.vistaNome); });
      ouve(this.tela, 'pointerleave', () => this.paira(null));
      ouve(window, 'pointermove', e => this.move(e));
      ouve(window, 'pointerup', e => this.solta(e));
      ouve(window, 'pointercancel', e => this.solta(e, true));
      ouve(raiz, 'keydown', e => this.tecla(e));
      ouve(raiz, 'focus', () => { this.cursor = true; this.pinta(); });
      ouve(raiz, 'blur', () => { this.cursor = false; this.pinta(); });
      ouve(this.tela, 'webglcontextlost', e => e.preventDefault());
      this.ro = new ResizeObserver(() => this.mede()); this.ro.observe(raiz);
      this.mede();
      // Os sombreadores compilam em segundo plano (na primeira vez levam segundos e travavam a página inteira).
      // Até lá a tela não desenha; depois o tabuleiro entra suave.
      // O reflexo do ambiente também espera a página aparecer.
      const pronto = () => { if (!this.morto) { this.vivo = true; this.pede(); } };
      requestAnimationFrame(() => setTimeout(() => {
        if (this.morto) return;
        this.ambienta();
        if (this.r.compileAsync) this.r.compileAsync(this.cena, this.cam).then(pronto, pronto); else pronto();
      }, 0));
    }
    ambienta() {
      const pm = new T.PMREMGenerator(this.r);
      this.ambiente = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; pm.dispose();
      this.cena.environment = this.ambiente;
    }

    // ---------- cena ----------
    monta() {
      const r = (this.r = new T.WebGLRenderer({ canvas: this.tela, antialias: true, alpha: true, powerPreference: 'high-performance' }));
      r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.05;
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
      const cena = (this.cena = new T.Scene());
      cena.environmentIntensity = 0.5; // o reflexo do ambiente (pesado) vem depois da primeira pintura, em ambienta()
      this.cam = new T.PerspectiveCamera(30, 1, 0.5, 80);
      const sol = (this.sol = new T.DirectionalLight('#fff1dc', 2.3));
      sol.position.set(-5.5, 12, 6.5); sol.castShadow = true;
      Object.assign(sol.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 2, far: 30 });
      sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 5; sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02;
      cena.add(sol, new T.HemisphereLight('#fff4e4', '#3a2a1e', 0.55));
      const contra = new T.DirectionalLight('#d9e4ff', 0.5); contra.position.set(6, 6, -8); cena.add(contra);
      // A mesa: só recebe a sombra do tabuleiro, o resto é o fundo da página.
      const mesa = new T.Mesh(new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ opacity: 0.42 }));
      mesa.rotation.x = -Math.PI / 2; mesa.position.y = -ALTURA; mesa.receiveShadow = true; cena.add(mesa);
      this.rot = rotulos();
      this.tab = new T.Mesh(new T.RoundedBoxGeometry(LADO * 2, ALTURA, LADO * 2, 5, 0.05), materialTabuleiro(TEMAS_3D[this.nomeTema], this.rot));
      this.tab.position.y = -ALTURA / 2; this.tab.receiveShadow = true; this.tab.castShadow = true; cena.add(this.tab);
      // Destaques das casas
      this.est = new T.DataTexture(new Uint8Array(256), 8, 8, T.RGBAFormat); this.est.magFilter = this.est.minFilter = T.NearestFilter; this.est.needsUpdate = true;
      const pl = new T.PlaneGeometry(8, 8); pl.rotateX(-Math.PI / 2);
      this.destaques = new T.Mesh(pl, materialDestaques(this.est)); this.destaques.position.y = 0.002; this.destaques.renderOrder = 1; cena.add(this.destaques);
      this.grupoSetas = new T.Group(); this.grupoSetas.renderOrder = 2; cena.add(this.grupoSetas);
      this.feltro = new T.MeshStandardMaterial({ color: '#23402c', roughness: 1 });
      // Sombra de contato: escurece a madeira bem embaixo de cada peça, que assim pousa em vez de flutuar.
      const cv = document.createElement('canvas'); cv.width = cv.height = 128;
      const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,.75)'); gr.addColorStop(0.7, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      this.manchaTex = new T.CanvasTexture(cv);
      this.manchaGeo = new T.PlaneGeometry(1, 1); this.manchaGeo.rotateX(-Math.PI / 2);
      this.ray = new T.Raycaster(); this.ndc = new T.Vector2(); this.chao = new T.Plane(new T.Vector3(0, 1, 0), 0); this.v = new T.Vector3();
      geometrias();
      this.tema(this.nomeTema);
      // Moldes escondidos, um de cada material que entra depois (peça, sombra de contato, seta): compilam junto com o resto.
      const moldes = [new T.Mesh(GEO.p, [materialPeca(TEMAS_3D[this.nomeTema], 'w', 'p'), this.feltro]), new T.Mesh(this.manchaGeo, new T.MeshBasicMaterial({ map: this.manchaTex, color: '#000', transparent: true, depthWrite: false, toneMapped: false, opacity: 0.5 })),
        new T.Mesh(this.manchaGeo, new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }))];
      moldes[0].castShadow = moldes[0].receiveShadow = true;
      for (const m of moldes) { m.visible = false; cena.add(m); }
    }
    mede() {
      const w = this.raiz.clientWidth, h = this.raiz.clientHeight;
      if (!w || !h) return;
      this.r.setSize(w, h, false); this.cam.aspect = w / h; this.w = w; this.h = h;
      this.enquadra(); this.pede();
    }
    // Põe a câmera na distância em que o tabuleiro inteiro cabe na tela, e centraliza o que aparece.
    enquadra() {
      const { theta, phi, zoom } = this.cam3, cam = this.cam, alvo = new T.Vector3(0, 0, 0);
      cam.clearViewOffset(); cam.updateProjectionMatrix();
      const pts = [];
      for (const x of [-LADO, LADO]) for (const z of [-LADO, LADO]) pts.push(new T.Vector3(x, 0, z), new T.Vector3(x, -ALTURA, z));
      for (const x of [-3.5, 3.5]) for (const z of [-3.5, 3.5]) pts.push(new T.Vector3(x, 1.25, z));
      const poe = d => { cam.position.set(Math.sin(phi) * Math.sin(theta) * d, Math.cos(phi) * d, Math.sin(phi) * Math.cos(theta) * d); cam.up.set(phi < 0.01 ? -Math.sin(theta) : 0, phi < 0.01 ? 0 : 1, phi < 0.01 ? -Math.cos(theta) : 0); cam.lookAt(alvo); cam.updateMatrixWorld(); };
      const caixa = () => { let a = 9, b = -9, c = 9, d = -9; for (const p of pts) { const q = this.v.copy(p).project(cam); a = Math.min(a, q.x); b = Math.max(b, q.x); c = Math.min(c, q.y); d = Math.max(d, q.y); } return [a, b, c, d]; };
      let lo = 4, hi = 80;
      for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; poe(m); const [a, b, c, d] = caixa(); if (b - a > 1.94 || d - c > 1.94) lo = m; else hi = m; }
      poe(hi * zoom);
      const [a, b, c, d] = caixa();
      cam.setViewOffset(this.w, this.h, ((a + b) / 2) * (this.w / 2), -((c + d) / 2) * (this.h / 2), this.w, this.h);
      cam.updateProjectionMatrix();
      this.sol.position.set(-5.5 * Math.cos(theta) + 6.5 * Math.sin(theta), 12, 6.5 * Math.cos(theta) + 5.5 * Math.sin(theta));
    }
    pede() { if (!this.raf && !this.morto) this.raf = requestAnimationFrame(t => this.quadro(t)); }
    quadro(agora) {
      this.raf = 0;
      for (const a of [...this.anims]) {
        if (agora < a.t0) { if (!a.ja) { a.ja = true; a.passo(0, 0); } continue; }
        const k = a.dur ? Math.min(1, (agora - a.t0) / a.dur) : 1;
        a.passo(a.curva(k), k);
        if (k >= 1) { this.anims.delete(a); a.fim?.(); }
      }
      for (const o of this.pecas.values()) this.assombra(o);
      for (const o of this.saindo || []) this.assombra(o);
      if (this.vivo) { this.r.render(this.cena, this.cam); if (!this.visto) { this.visto = true; this.tela.classList.add('pronto'); } }
      if (this.anims.size) this.pede();
    }
    assombra(o) {
      const m = o.m, s = o.sombra, d = RAIO[o.p[1]] * 2.5 * m.scale.x, y = m.position.y, tomba = this.tombado?.o === o;
      s.position.set(m.position.x, 0.0015, m.position.z); s.scale.set(d * (1 + y * 0.6), 1, d * (1 + y * 0.6));
      s.material.opacity = tomba ? 0.15 : 0.55 * Math.max(0, 1 - y / 0.45) * Math.min(1, m.scale.y);
    }
    // Uma animação: passo(e, k) recebe o progresso já com a curva (e) e o tempo (k), de 0 a 1.
    anima(dur, passo, { atraso = 0, curva = MOLE, fim } = {}) {
      const a = { t0: performance.now() + atraso, dur: CALMO3.matches ? 0 : dur, passo, curva, fim };
      this.anims.add(a); this.pede();
      return a;
    }
    para(a) { if (a) this.anims.delete(a); }
    // Resolve quando nada se mexe na cena e não há peça na mão (no máximo 1,5 s): contas pesadas esperam por isso.
    ocioso() {
      return new Promise(ok => {
        const t0 = performance.now(), ve = () => (!this.arr && !this.orb && !this.anims.size) || performance.now() - t0 > 1500 ? ok() : requestAnimationFrame(ve);
        ve();
      });
    }
    depois(ms, f) { return this.anima(0, () => {}, { atraso: ms, fim: f }); }

    tema(nome) {
      const t = TEMAS_3D[nome] || TEMAS_3D.nogueira;
      this.nomeTema = TEMAS_3D[nome] ? nome : 'nogueira';
      vesteTabuleiro(this.tab.material, t);
      for (const o of this.pecas.values()) vestePeca(o.m.material[0], t, o.p[0], o.p[1]);
      // Madeira <-> mármore troca o programa: compila em segundo plano e, enquanto isso, a tela fica no último quadro.
      if (this.marm !== undefined && this.marm !== !!t.marmore) {
        this.cena.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (m.userData.u) { marmoreia(m, t); m.needsUpdate = true; } });
        if (this.vivo) { this.vivo = false; const ok = () => { if (!this.morto) { this.vivo = true; this.pede(); } }; this.r.compileAsync(this.cena, this.cam).then(ok, ok); }
      }
      this.marm = !!t.marmore;
      this.raiz.style.setProperty('--fundo3d-a', t.fundo[0]); this.raiz.style.setProperty('--fundo3d-b', t.fundo[1]);
      this.destaques.material.uniforms.uAlvo.value.set(...(t.marmore ? [0.06, 0.09, 0.08, 0.45] : [0.08, 0.05, 0.03, 0.42]));
      this.pede();
    }
    vista(nome) {
      if (VISTAS[nome] == null) return;
      this.vistaNome = nome;
      const c = this.cam3, de = { ...c }, base = this.cor === 'w' ? 0 : Math.PI;
      // O ângulo volta pelo caminho mais curto.
      let alvo = base; while (alvo - de.theta > Math.PI) alvo -= Math.PI * 2; while (de.theta - alvo > Math.PI) alvo += Math.PI * 2;
      this.para(this.camAnim);
      this.camAnim = this.anima(620, e => { c.theta = de.theta + (alvo - de.theta) * e; c.phi = de.phi + (VISTAS[nome] - de.phi) * e; c.zoom = de.zoom + (1 - de.zoom) * e; this.enquadra(); }, { curva: MOLE });
    }
    girar(cor = this.cor === 'w' ? 'b' : 'w', { anima = true } = {}) {
      if (cor === this.cor) return;
      this.largaArraste(); this.cor = cor; this.sel = null;
      const c = this.cam3, de = c.theta, alvo = de + Math.PI;
      this.para(this.camAnim);
      if (anima && this.fen) this.camAnim = this.anima(760, e => { c.theta = de + (alvo - de) * e; this.enquadra(); }, { curva: MOLE });
      else { c.theta = alvo; this.enquadra(); this.pede(); }
      this.pinta();
    }

    // ---------- posição ----------
    xz(casa) { return [casa.charCodeAt(0) - 97 - 3.5, 4.5 - casa[1]]; }
    mostrar(fen, { ultimo = null, quem = this.quem, anima = true } = {}) {
      this.largaArraste(); this.fechaPromo(); this.levanta();
      this.quem = quem; this.ultimo = ultimo; this.marcas = {}; this.sel = null; this.paira(null, true);
      for (const o of this.pecas.values()) if (o.m.position.y > 1e-3) this.ergue(o, 0);
      this.jogo = new Chess(fen);
      const novas = new Map(this.jogo.board().flat().filter(Boolean).map(p => [p.square, p.color + p.type]));
      let chega = 0;
      if (fen !== this.fen) chega = this.arruma(novas, ultimo, anima);
      this.fen = fen; this.solto = null;
      this.setas([]);
      this.legais = this.quem === this.jogo.turn() ? this.jogo.moves({ verbose: true }) : [];
      this.pinta();
      if (this.jogo.isCheckmate()) this.derruba(chega);
      this.pede();
    }
    arruma(novas, ultimo, anima) {
      const sobra = [], falta = [], [de, para] = ultimo || [];
      for (const [c, o] of this.pecas) if (novas.get(c) !== o.p) { sobra.push({ c, o }); this.pecas.delete(c); }
      for (const [c, p] of novas) if (!this.pecas.has(c)) falta.push({ c, p });
      const pulo = falta.length > 2 || sobra.length > 3;
      let chega = 0;
      falta.sort((a, b) => (b.c === para) - (a.c === para));
      for (const { c, p } of falta) {
        const [fx, fz] = this.xz(c);
        let i = c === para ? sobra.findIndex(x => x.c === de && x.o.p === p) : -1, promove = false;
        if (i < 0) { let menor = 99; sobra.forEach((x, k) => { if (x.o.p !== p) return; const [a, b] = this.xz(x.c), d = Math.hypot(a - fx, b - fz); if (d < menor) { menor = d; i = k; } }); }
        if (i < 0 && c === para) { i = sobra.findIndex(x => x.c === de && x.o.p[0] === p[0] && x.o.p[1] === 'p'); promove = i >= 0; }
        if (i < 0) { const o = this.criaPeca(p, c); this.pecas.set(c, o); if (anima && this.fen) this.surge(o, 0); continue; }
        const { o, c: era } = sobra.splice(i, 1)[0], roque = p[1] === 'r' && c !== para && de && novas.get(para)?.[1] === 'k';
        this.pecas.set(c, o); o.casa = c;
        const dur = !anima ? 0 : pulo ? 420 : this.duracao(era, c, p), salto = pulo ? 0.22 : p[1] === 'n' ? 0.62 : roque ? 0.58 : 0.08 + 0.025 * Math.hypot(...this.xz(era).map((v, k) => v - [fx, fz][k]));
        const t = this.poe(o, c, { dur, salto, atraso: roque ? 110 : 0 });
        if (c === para || !chega) chega = Math.max(chega, t);
        if (promove && t) this.depois(t * 0.96, () => { this.veste(o, p); this.surge(o, 0, true); });
        else if (o.p !== p) this.veste(o, p);
      }
      sobra.forEach(x => this.some(x.o, anima && this.fen ? (x.c === para || !pulo ? chega * 0.72 : 0) : -1));
      return chega;
    }
    duracao(a, b, p) { const [x, y] = this.xz(a), [u, v] = this.xz(b); return Math.min(560, 230 + 58 * Math.hypot(x - u, y - v) + (p[1] === 'n' ? 70 : 0)); }
    // Em quantos segundos o lance toca a casa: o som espera por isso.
    chegada(de, para) { const o = this.pecas.get(de); if (CALMO3.matches || !o) return 0; return this.solto === para ? 0.1 : (this.duracao(de, para, o.p) * 0.86) / 1000; }
    criaPeca(p, casa) {
      const m = new T.Mesh(GEO[p[1]], [materialPeca(TEMAS_3D[this.nomeTema], p[0], p[1]), this.feltro]);
      m.castShadow = m.receiveShadow = true;
      const sombra = new T.Mesh(this.manchaGeo, new T.MeshBasicMaterial({ map: this.manchaTex, color: '#000', transparent: true, depthWrite: false, toneMapped: false, opacity: 0.5 }));
      const o = { m, p, casa, alt: 0, sombra };
      m.userData.o = o; this.orienta(o);
      const [x, z] = this.xz(casa); m.position.set(x, 0, z);
      this.cena.add(m, sombra);
      return o;
    }
    orienta(o) {
      const [c, t] = o.p;
      // Cavalo olha para o lado, para a silhueta aparecer. Bispo mostra o corte para o dono. O resto gira ao acaso, para o veio variar.
      o.m.rotation.y = t === 'n' ? (c === 'w' ? Math.PI - 0.35 : -0.35) : t === 'b' ? (c === 'w' ? -Math.PI / 2 : Math.PI / 2) : Math.random() * Math.PI * 2;
    }
    veste(o, p) {
      o.p = p; o.m.geometry = GEO[p[1]];
      vestePeca(o.m.material[0], TEMAS_3D[this.nomeTema], p[0], p[1]); this.orienta(o);
    }
    poe(o, casa, { dur = 0, atraso = 0, salto = 0 } = {}) {
      // Já está indo para lá (a peça que você soltou com o mouse, por exemplo): não recomeça.
      if (o.destino === casa && o.movendo) return 0;
      const m = o.m, [x, z] = this.xz(casa), x0 = m.position.x, z0 = m.position.z, y0 = m.position.y;
      this.para(o.vai); o.vai = null; m.scale.setScalar(1); o.destino = casa;
      if (!dur || CALMO3.matches) { m.position.set(x, 0, z); o.movendo = false; this.pede(); return 0; }
      if (Math.abs(x - x0) < 1e-4 && Math.abs(z - z0) < 1e-4 && y0 < 1e-4) return 0;
      // Pousa um pouco antes do fim e termina deslizando: o som sai nesse toque (chegada).
      o.movendo = true;
      o.vai = this.anima(dur, e => { m.position.set(x0 + (x - x0) * e, y0 * Math.max(0, 1 - e / 0.985) + salto * Math.sin(Math.PI * Math.min(1, e / 0.985)), z0 + (z - z0) * e); }, { atraso, curva: ANDA, fim: () => { o.vai = null; o.movendo = false; m.position.y = 0; this.assenta(o); } });
      return dur + atraso;
    }
    // Um leve achatar quando a peça pousa: parece que tem peso.
    assenta(o) { const m = o.m; o.vai = this.anima(150, (e, k) => { const s = Math.sin(Math.PI * k) * 0.035; m.scale.set(1 + s * 0.5, 1 - s, 1 + s * 0.5); }, { curva: LINEAR, fim: () => m.scale.setScalar(1) }); }
    surge(o, atraso = 0, pop = false) {
      const m = o.m;
      this.para(o.vai); o.movendo = true;
      o.vai = this.anima(pop ? 260 : 300, e => { const s = pop ? 0.75 + 0.25 * e + Math.sin(Math.PI * e) * 0.12 : Math.max(0.001, e); m.scale.setScalar(s); m.position.y = pop ? 0 : (1 - e) * 0.25; }, { atraso, curva: SAI, fim: () => { o.vai = null; o.movendo = false; m.scale.setScalar(1); m.position.y = 0; } });
    }
    // A capturada espera a outra encostar e só então sai.
    some(o, atraso) {
      this.para(o.vai); o.movendo = true;
      const tira = () => { this.cena.remove(o.m, o.sombra); o.m.material[0].dispose(); o.sombra.material.dispose(); };
      if (atraso < 0 || CALMO3.matches) return tira();
      const m = o.m, y0 = m.position.y;
      (this.saindo ||= new Set()).add(o);
      o.vai = this.anima(240, e => { m.scale.setScalar(Math.max(0.001, 1 - e)); m.position.y = y0 + e * 0.18; }, { atraso, curva: ENTRA, fim: () => { this.saindo.delete(o); tira(); } });
    }
    // Mate: o rei tomba para fora do centro. Qualquer outra posição põe ele de pé.
    derruba(espera) {
      const p = this.jogo.board().flat().find(x => x && x.type === 'k' && x.color === this.jogo.turn()), o = p && this.pecas.get(p.square);
      if (!o) return;
      // Cai de lado para quem olha, numa casa vazia vizinha (de preferência para dentro do tabuleiro). Sem espaço, só se inclina.
      const m = o.m, [x, z] = this.xz(p.square), f = p.square.charCodeAt(0) - 97, r = +p.square[1], R = RAIO.k, dentro = x > 0 ? -1 : 1, frente = this.cor === 'w' ? 1 : -1;
      const livre = ([dx, dz]) => { const ff = f + dx, rr = r - dz; return ff >= 0 && ff < 8 && rr >= 1 && rr <= 8 && !this.jogo.get('abcdefgh'[ff] + rr); };
      const opcoes = [[dentro, 0], [-dentro, 0], [dentro, frente], [-dentro, frente], [0, frente], [dentro, -frente], [-dentro, -frente], [0, -frente]];
      const ok = opcoes.find(livre), [dx, dz] = ok || opcoes[0], d = new T.Vector3(dx, 0, dz).normalize();
      const eixo = new T.Vector3(d.z, 0, -d.x), giro0 = m.quaternion.clone(), base = m.position.clone(), piv = base.clone().addScaledVector(d, R);
      const q = new T.Quaternion(), fim = ok ? 1.44 : 0.36;
      this.tombado = { o, giro0, base };
      const passo = ang => { q.setFromAxisAngle(eixo, ang); m.position.copy(base).sub(piv).applyQuaternion(q).add(piv); m.quaternion.copy(q).multiply(giro0); };
      this.tombo = this.anima(CALMO3.matches ? 0 : 640, e => passo(fim * e), { atraso: espera + 200, curva: ENTRA, fim: () => {
        this.aoTombar?.();
        this.tombo = this.anima(260, (e, k) => passo(fim - Math.sin(Math.PI * k) * 0.09), { curva: LINEAR });
      } });
    }
    levanta() {
      this.para(this.tombo); this.tombo = null;
      const t = this.tombado;
      if (t) { t.o.m.quaternion.copy(t.giro0); t.o.m.position.copy(t.base); this.tombado = null; }
    }

    // ---------- destaques ----------
    pinta() {
      if (!this.jogo) return;
      const d = this.est.image.data, rei = this.jogo.inCheck() ? this.jogo.board().flat().find(p => p && p.type === 'k' && p.color === this.jogo.turn()).square : null;
      d.fill(0);
      const em = c => ((c[1] - 1) * 8 + c.charCodeAt(0) - 97) * 4;
      for (const c of this.ultimo || []) d[em(c)] = PREENCHE.ultimo;
      for (const [c, k] of Object.entries(this.marcas)) if (PREENCHE[k]) d[em(c)] = PREENCHE[k];
      if (this.sel) d[em(this.sel)] = PREENCHE.sel;
      if (this.sobre) d[em(this.sobre)] = PREENCHE.sobre;
      if (this.sel && this.mostraDicas) for (const m of this.legais) if (m.from === this.sel) d[em(m.to) + 1] = this.jogo.get(m.to) || m.flags.includes('e') ? 2 : 1;
      if (rei) d[em(rei) + 2] = 255;
      if (this.cursor && this.foco && this.raiz.matches(':focus-visible')) d[em(this.foco) + 3] = 255;
      this.est.needsUpdate = true; this.pede();
    }
    marcar(m) { this.marcas = m || {}; this.pinta(); }
    // setas: [{ de, para, cor, fina }]
    setas(v) {
      this.setasV = v || [];
      for (const s of [...this.grupoSetas.children]) { this.grupoSetas.remove(s); s.geometry.dispose(); s.material.dispose(); }
      for (const { de, para, cor, fina } of this.setasV) {
        const [a, b] = this.xz(de), [c, d] = this.xz(para), dx = c - a, dz = d - b, t = Math.hypot(dx, dz), ux = dx / t, uz = dz / t, g = fina ? 0.65 : 1;
        const L = 0.4 * g, l = 0.25 * g, w = 0.085 * g, x1 = a + ux * 0.3, z1 = b + uz * 0.3, px = c - ux * 0.08, pz = d - uz * 0.08, bx = px - ux * L, bz = pz - uz * L;
        const s = new T.Shape(), P = (x, z, k) => [x - uz * k, -(z + ux * k)];
        s.moveTo(...P(x1, z1, w)); s.lineTo(...P(bx, bz, w)); s.lineTo(...P(bx, bz, l)); s.lineTo(px, -pz); s.lineTo(...P(bx, bz, -l)); s.lineTo(...P(bx, bz, -w)); s.lineTo(...P(x1, z1, -w)); s.closePath();
        const geo = new T.ShapeGeometry(s); geo.rotateX(-Math.PI / 2);
        const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: cor, transparent: true, opacity: fina ? 0.55 : 0.82, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }));
        m.position.y = 0.006; m.renderOrder = 2; this.grupoSetas.add(m);
      }
      this.pede();
    }

    // ---------- mouse e toque ----------
    raio(e) { const r = this.tela.getBoundingClientRect(); this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); this.ray.setFromCamera(this.ndc, this.cam); return this.ray; }
    noChao(e, y = 0) { this.chao.constant = -y; return this.raio(e).ray.intersectPlane(this.chao, this.v) ? this.v.clone() : null; }
    casaDe(p) { if (!p) return null; const f = Math.floor(p.x + 4), r = 8 - Math.floor(p.z + 4); return f >= 0 && f < 8 && r >= 1 && r <= 8 ? 'abcdefgh'[f] + r : null; }
    // A peça sob o ponteiro. Testar triângulo por triângulo (milhares em cada peça) a cada movimento do mouse fazia o arraste engasgar.
    // Cada peça tem um contorno de fatias finas, como uma pilha de moedas que a veste por fora: o raio é testado nelas, numa conta curta.
    pecaEm(e) {
      const { origin: o0, direction: d } = this.raio(e).ray;
      let achou = null, dist = Infinity;
      for (const o of this.pecas.values()) {
        const m = o.m, f = FATIAS[o.p[1]], sx = Math.max(m.scale.x, m.scale.z), sy = m.scale.y, x = m.position.x, z = m.position.z, base = m.position.y + f.y0 * sy, alto = f.h * sy;
        const t0 = cruzaCilindro(o0, d, x, base, z, f.raio * sx, f.n * alto);
        if (t0 == null || t0 >= dist) continue;
        for (let i = 0; i < f.n; i++) {
          if (!f.r[i]) continue;
          const t = cruzaCilindro(o0, d, x, base + i * alto, z, f.r[i] * sx, alto);
          if (t != null && t < dist) { dist = t; achou = o; }
        }
      }
      return achou?.casa || null;
    }
    // A casa sob o ponteiro. Com uma peça escolhida, a casa de destino no chão tem preferência sobre a peça que estiver na frente.
    casaEm(e) {
      const chao = this.casaDe(this.noChao(e)), peca = this.pecaEm(e);
      if (this.sel && chao && this.legais.some(m => m.from === this.sel && m.to === chao) && !(peca && this.legais.some(m => m.from === peca) && peca !== this.sel && !this.legais.some(m => m.from === this.sel && m.to === peca))) return chao;
      return peca || chao;
    }
    pega(e) {
      if (!this.elPromo.hidden || this.arr || this.orb) return;
      if (e.pointerType === 'touch') { (this.dedos ||= new Map()).set(e.pointerId, [e.clientX, e.clientY]); if (this.dedos.size === 2) { this.largaArraste(); this.orb = { pinca: true, d0: this.distDedos(), z0: this.cam3.zoom }; return; } }
      const c = e.button === 0 ? this.casaEm(e) : null;
      if (c && this.legais.length) {
        if (this.sel && this.legais.some(m => m.from === this.sel && m.to === c)) return this.joga(this.sel, c);
        if (this.legais.some(m => m.from === c)) {
          e.preventDefault();
          const ja = this.sel === c, o = this.pecas.get(c);
          if (this.sel && this.sel !== c) this.ergue(this.pecas.get(this.sel), 0);
          this.sel = c; this.ergue(o, 0.07); this.pinta();
          this.arr = { de: c, o, x: e.clientX, y: e.clientY, id: e.pointerId, ja };
          this.tela.setPointerCapture?.(e.pointerId);
          return;
        }
      }
      if (this.sel && e.button === 0) { this.ergue(this.pecas.get(this.sel), 0); this.sel = null; this.pinta(); }
      // Fora das peças: arrastar gira a câmera.
      this.orb = { x: e.clientX, y: e.clientY, id: e.pointerId, theta: this.cam3.theta, phi: this.cam3.phi };
    }
    distDedos() { const [a, b] = [...this.dedos.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; }
    move(e) {
      if (this.dedos?.has(e.pointerId)) this.dedos.set(e.pointerId, [e.clientX, e.clientY]);
      const o = this.orb;
      if (o?.pinca) { this.cam3.zoom = Math.min(1.5, Math.max(0.55, o.z0 * (o.d0 / this.distDedos()))); this.enquadra(); return this.pede(); }
      if (o && e.pointerId === o.id) {
        const dx = e.clientX - o.x, dy = e.clientY - o.y;
        if (!o.andou && Math.hypot(dx, dy) < 5) return;
        if (!o.andou) { o.andou = true; this.para(this.camAnim); this.tela.classList.add('girando'); }
        this.cam3.theta = o.theta - dx * 0.0065; this.cam3.phi = Math.min(1.12, Math.max(0.0001, o.phi - dy * 0.0055));
        this.enquadra(); return this.pede();
      }
      const a = this.arr;
      if (!a) { if (e.target === this.tela && e.pointerType !== 'touch') this.paira(e); return; }
      if (e.pointerId !== a.id) return;
      if (!a.andou && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 5) return;
      if (!a.andou) { a.andou = true; this.para(a.o.vai); a.o.vai = null; this.tela.classList.add('levando'); }
      const p = this.noChao(e, 0.34);
      if (!p) return;
      p.x = Math.max(-4.4, Math.min(4.4, p.x)); p.z = Math.max(-4.4, Math.min(4.4, p.z));
      a.o.m.position.set(p.x, 0.34, p.z);
      const c = this.casaDe(p), alvo = c && this.legais.some(m => m.from === a.de && m.to === c) ? c : null;
      if (alvo !== this.sobre) { this.sobre = alvo; this.pinta(); }
      this.pede();
    }
    // Passar o mouse sobre uma peça que pode andar: ela sobe um pouquinho e o cursor vira mão.
    paira(e, silencio) {
      let c = null, cursor = '';
      if (e && this.legais.length) {
        const k = this.casaEm(e);
        if (k && this.sel && this.legais.some(m => m.from === this.sel && m.to === k)) cursor = 'pointer';
        else if (k && this.legais.some(m => m.from === k)) { c = k; cursor = 'grab'; }
      }
      this.tela.style.cursor = cursor;
      if (c === this.pairando) return;
      const velho = this.pecas.get(this.pairando);
      if (velho && this.pairando !== this.sel && !silencio) this.ergue(velho, 0);
      this.pairando = c;
      if (c && c !== this.sel) this.ergue(this.pecas.get(c), 0.035);
    }
    ergue(o, y) {
      if (!o || o.movendo || (this.arr?.o === o && this.arr.andou)) return;
      const m = o.m, y0 = m.position.y;
      if (Math.abs(y0 - y) < 1e-3) return;
      this.para(o.vai);
      o.vai = this.anima(140, e => { m.position.y = y0 + (y - y0) * e; }, { curva: SAI, fim: () => (o.vai = null) });
    }
    solta(e, cancela) {
      this.dedos?.delete(e.pointerId);
      const o = this.orb;
      if (o && (o.pinca ? (this.dedos?.size || 0) < 2 : e.pointerId === o.id)) { this.orb = null; this.tela.classList.remove('girando'); return; }
      const a = this.arr;
      if (!a || e.pointerId !== a.id) return;
      const c = cancela ? null : this.casaDe(a.andou ? this.noChao(e, 0.34) : null);
      if (a.andou && c && this.legais.some(m => m.from === a.de && m.to === c)) {
        this.largaArraste(true); this.solto = c;
        this.poe(a.o, c, { dur: 110 });
        return this.joga(a.de, c);
      }
      this.largaArraste();
      if (!a.andou && a.ja) { this.ergue(a.o, 0); this.sel = null; this.pinta(); }
    }
    largaArraste(fica) {
      const a = this.arr;
      if (!a) return;
      this.arr = null; this.tela.classList.remove('levando');
      if (this.sobre) { this.sobre = null; this.pinta(); }
      if (!fica && a.andou) { const [x, z] = this.xz(a.de), m = a.o.m, p0 = m.position.clone(), alto = this.sel === a.de ? 0.07 : 0; a.o.vai = this.anima(240, e => m.position.set(p0.x + (x - p0.x) * e, p0.y + (alto - p0.y) * e, p0.z + (z - p0.z) * e), { curva: SAI, fim: () => (a.o.vai = null) }); }
    }
    async joga(de, para) {
      const ops = this.legais.filter(m => m.from === de && m.to === para);
      let promo = '';
      if (ops[0].promotion) {
        promo = await this.pedePromo(para, ops[0].color);
        if (!promo) { this.solto = null; this.poe(this.pecas.get(de), de, { dur: 240 }); this.sel = null; return this.pinta(); }
      }
      this.sel = null; this.paira(null, true);
      this.aoJogar(de + para + promo);
    }
    pedePromo(casa, cor) {
      const p = this.elPromo, [x, z] = this.xz(casa), q = new T.Vector3(x, 0, z).project(this.cam), cima = new T.Vector3(x, 0, z - (this.cor === 'w' ? 1 : -1)).project(this.cam);
      const px = ((q.x + 1) / 2) * this.w, py = ((1 - q.y) / 2) * this.h, passo = Math.max(44, Math.abs(((cima.y - q.y) / 2) * this.h) * 1.15);
      p.innerHTML = ['q', 'n', 'r', 'b'].map(t => `<button type="button" data-t="${t}" aria-label="Promover a ${Analise.NOME[t]}">${peca(cor + t)}</button>`).join('');
      p.style.width = passo + 'px'; p.style.left = px - passo / 2 + 'px';
      const desce = py < this.h / 2;
      p.style.top = desce ? py - passo / 2 + 'px' : 'auto'; p.style.bottom = desce ? 'auto' : this.h - py - passo / 2 + 'px';
      p.hidden = false; p.firstChild.focus();
      return new Promise(ok => {
        this.okPromo = ok;
        p.onclick = e => { const b = e.target.closest('button'); if (b) { p.hidden = true; this.okPromo = null; removeEventListener('pointerdown', this.foraPromo); ok(b.dataset.t); } };
        setTimeout(() => { this.foraPromo = e => { if (!p.contains(e.target)) this.fechaPromo(); }; addEventListener('pointerdown', this.foraPromo); });
      });
    }
    fechaPromo() { removeEventListener('pointerdown', this.foraPromo); this.elPromo.hidden = true; const ok = this.okPromo; this.okPromo = null; ok?.(''); }
    roda(e) {
      e.preventDefault();
      this.cam3.zoom = Math.min(1.5, Math.max(0.55, this.cam3.zoom * Math.exp(e.deltaY * 0.0011)));
      this.para(this.camAnim); this.enquadra(); this.pede();
    }

    // ---------- teclado: setas andam pelas casas, Enter escolhe ----------
    tecla(e) {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      this.foco ||= this.cor === 'w' ? 'e2' : 'e7';
      const c = this.foco;
      if (d) {
        e.preventDefault(); e.stopPropagation();
        const s = this.cor === 'w' ? 1 : -1, f = Math.min(7, Math.max(0, c.charCodeAt(0) - 97 + d[0] * s)), r = Math.min(8, Math.max(1, +c[1] + d[1] * s));
        this.foco = 'abcdefgh'[f] + r; this.cursor = true; this.pinta(); this.anuncia(this.foco);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (this.sel && this.legais.some(m => m.from === this.sel && m.to === c)) return this.joga(this.sel, c);
        if (this.sel) this.ergue(this.pecas.get(this.sel), 0);
        this.sel = this.sel !== c && this.legais.some(m => m.from === c) ? c : null;
        if (this.sel) { this.ergue(this.pecas.get(c), 0.07); this.fala.textContent = `${Analise.NOME[this.jogo.get(c).type]} escolhido. Agora a casa de destino.`; }
        this.pinta();
      } else if (e.key === 'Escape' && this.sel) { this.ergue(this.pecas.get(this.sel), 0); this.sel = null; this.pinta(); }
    }
    anuncia(c) { const p = this.jogo?.get(c); this.fala.textContent = c + (p ? `, ${Analise.NOME[p.type]} ${p.color === 'w' ? 'claro' : 'escuro'}` : ', vazia'); }

    // ---------- troca entre 3D e plano ----------
    estado() { return { cor: this.cor, fen: this.fen, quem: this.quem, ultimo: this.ultimo, marcas: this.marcas, setas: this.setasV }; }
    restaura(s) { this.girar(s.cor, { anima: false }); this.mostrar(s.fen, { quem: s.quem, ultimo: s.ultimo, anima: false }); this.marcar(s.marcas); this.setas(s.setas); }
    destruir() {
      this.morto = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.fechaPromo();
      for (const [a, ev, f, op] of this.ouvintes) a.removeEventListener(ev, f, op);
      this.cena.traverse(o => { if (o.isMesh) { (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m !== this.feltro && m.dispose()); if (o.geometry && o.geometry !== this.manchaGeo && !Object.values(GEO).includes(o.geometry)) o.geometry.dispose(); } });
      this.feltro.dispose(); this.manchaTex.dispose(); this.rot.dispose(); this.est.dispose(); this.ambiente?.dispose(); this.manchaGeo.dispose(); this.r.dispose();
      this.raiz.classList.remove('t3d'); this.raiz.removeAttribute('role'); this.raiz.removeAttribute('tabindex'); this.raiz.removeAttribute('aria-label'); this.raiz.style.cssText = '';
      this.raiz.replaceChildren();
    }
  }
  return Tabuleiro3D;
})();
