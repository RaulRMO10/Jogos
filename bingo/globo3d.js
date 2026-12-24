// O globo do Bingo em 3D (com o three.js do xadrez): uma esfera de acrílico com aros de latão girando num eixo,
// e as bolas de verdade dentro. A física é simples e honesta: gravidade, batidas entre as bolas, a parede que leva
// as bolas para cima quando o globo gira, e cada bola rolando conforme anda (o número gira junto). Quando o globo
// para, a portinha fica embaixo: a bola que estiver mais perto cai por ela, desce rolando pela bica de acrílico e
// para na bandeja com o número virado para quem olha. É essa bola que vale: o globo diz qual número saiu.
// Sem WebGL (ou sem o three.js), criar() devolve null e a mesa fica com o globo desenhado em 2D.
'use strict';
window.Globo3D = (() => {
  const T = window.THREE;
  if (!T) return { criar: () => null };

  // Medidas de um globo de verdade: raio 1 = uns 25 cm, então a gravidade vale 9,8 / 0,25 ≈ 39.
  const R = 1, RI = 0.962, RB = 0.105, GRAV = 39, SUB = 4;
  const BASE_Y = -1.56;
  const PORTA = new T.Vector3(0, -RI + RB, 0);
  const BANDEJA = new T.Vector3(0, BASE_Y + 0.016 + RB, 0.98);
  const CIMA = new T.Vector3(0, 1, 0);

  // ---------- as bolas: a cor, e o número impresso em dois círculos brancos (frente e verso) ----------
  // A textura é um mapa-múndi da bola. Cada pixel sabe onde fica na bola; os círculos e o número são projetados
  // nela sem deformar (o número fica certinho em qualquer giro).
  const TW = 256, TH = 128, RAIO_TAMPA = (37 * Math.PI) / 180, RAIO_ANEL = (40 * Math.PI) / 180, BORRA = (1.5 * Math.PI) / 180;
  let mapa = null;
  function montarMapa() {
    const n = TW * TH, ang = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n), tg = Math.tan(RAIO_TAMPA + BORRA);
    for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
      const k = j * TW + i, ph = ((i + 0.5) / TW) * Math.PI * 2, th = ((j + 0.5) / TH) * Math.PI;
      const x = -Math.cos(ph) * Math.sin(th), y = Math.cos(th), z = Math.sin(ph) * Math.sin(th);
      const zz = Math.abs(z), xx = z >= 0 ? x : -x; // o verso é visto do outro lado: a direita dele é a esquerda daqui
      ang[k] = Math.acos(Math.min(1, zz));
      if (zz > 0.4) { tx[k] = 0.5 + xx / zz / (2 * tg); ty[k] = 0.5 - y / zz / (2 * tg); }
    }
    mapa = { ang, tx, ty };
  }
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  // Embaralhar de verdade (Fisher-Yates com o sorteio do navegador): ordenar com um sinal aleatório deixa
  // os números vizinhos perto uns dos outros, e as bolas da mesma cor entravam juntas no globo.
  const sorte = n => { const u = new Uint32Array(1); crypto.getRandomValues(u); return u[0] % n; };
  const embaralhar = a => { for (let i = a.length - 1; i > 0; i--) { const j = sorte(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const passa = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // O desenho plano do número: um só, lido direto da memória (willReadFrequently), que ler da placa de vídeo é lento.
  const S = 112;
  let plano = null;
  function pintarTextura(n, cor, letra) {
    if (!mapa) montarMapa();
    if (!plano) { const dc = document.createElement('canvas'); dc.width = dc.height = S; plano = dc.getContext('2d', { willReadFrequently: true }); }
    const d = plano;
    d.fillStyle = '#fbf8f1'; d.fillRect(0, 0, S, S);
    d.textAlign = 'center'; d.textBaseline = 'middle';
    if (letra) {
      d.fillStyle = cor; d.font = `700 ${S * 0.2}px Fredoka, sans-serif`; d.fillText(letra, S / 2, S * 0.27);
      d.fillStyle = '#241a2e'; d.font = `700 ${S * 0.4}px Fredoka, sans-serif`; d.fillText(n, S / 2, S * 0.6);
    } else { d.fillStyle = '#241a2e'; d.font = `700 ${S * (n > 9 ? 0.46 : 0.52)}px Fredoka, sans-serif`; d.fillText(n, S / 2, S * 0.54); }
    const txt = d.getImageData(0, 0, S, S).data;
    const c = document.createElement('canvas');
    c.width = TW; c.height = TH;
    const g = c.getContext('2d'), img = g.createImageData(TW, TH), px = img.data;
    const [cr, cg, cb] = rgb(cor), { ang, tx, ty } = mapa;
    for (let k = 0, o = 0; k < TW * TH; k++, o += 4) {
      const a = ang[k];
      let r = cr, gg = cg, b = cb;
      if (a < RAIO_ANEL + BORRA) {
        const anel = 1 - passa(RAIO_ANEL - BORRA, RAIO_ANEL + BORRA, a) * 1;
        r *= 1 - 0.3 * anel; gg *= 1 - 0.3 * anel; b *= 1 - 0.3 * anel;
        const branco = 1 - passa(RAIO_TAMPA - BORRA, RAIO_TAMPA + BORRA, a);
        if (branco > 0) {
          // o número, lido do desenho plano com mistura dos quatro vizinhos
          const fx = Math.max(0, Math.min(S - 1.001, tx[k] * S - 0.5)), fy = Math.max(0, Math.min(S - 1.001, ty[k] * S - 0.5));
          const x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0, i00 = (y0 * S + x0) * 4, i10 = i00 + 4, i01 = i00 + S * 4, i11 = i01 + 4;
          const l = ch => (txt[i00 + ch] * (1 - ax) + txt[i10 + ch] * ax) * (1 - ay) + (txt[i01 + ch] * (1 - ax) + txt[i11 + ch] * ax) * ay;
          r += (l(0) - r) * branco; gg += (l(1) - gg) * branco; b += (l(2) - b) * branco;
        }
      }
      px[o] = r; px[o + 1] = gg; px[o + 2] = b; px[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  // O veio da madeira da base: faixas onduladas, mais claras e mais escuras, ao longo do comprimento.
  function veio() {
    const W = 512, H = 256, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#4a170a'; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 70; k++) {
      const y0 = Math.random() * H, a = 2 + Math.random() * 7, f = 0.004 + Math.random() * 0.01, ph = Math.random() * 6.3;
      g.strokeStyle = Math.random() < 0.5 ? `rgba(20, 5, 2, ${0.18 + Math.random() * 0.25})` : `rgba(150, 70, 35, ${0.08 + Math.random() * 0.14})`;
      g.lineWidth = 0.6 + Math.random() * 2.4;
      g.beginPath();
      for (let x = 0; x <= W; x += 8) { const y = y0 + Math.sin(x * f + ph) * a + Math.sin(x * f * 3.1 + ph * 2) * a * 0.25; x ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  function criar(cv, { cor, letra, todos = () => [], calmo = () => false, visivel = () => true, compacto = false }) {
    let r;
    try {
      r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch { return null; }
    if (!r.getContext()) return null;
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.setClearColor(0x000000, 0);
    r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.08;
    r.shadowMap.enabled = !compacto; r.shadowMap.type = T.PCFShadowMap;
    cv.addEventListener('webglcontextlost', e => e.preventDefault());

    const cena = new T.Scene();
    const pm = new T.PMREMGenerator(r);
    cena.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture; pm.dispose();
    cena.environmentIntensity = 0.7;
    const cam = new T.PerspectiveCamera(compacto ? 30 : 33, compacto ? 1 : 18 / 17, 0.5, 40);
    if (compacto) { cam.position.set(0.55, 0.7, 4.3); cam.lookAt(0, -0.06, 0); } else { cam.position.set(0.8, 0.55, 5.75); cam.lookAt(0.1, -0.42, 0.3); }
    const sol = new T.DirectionalLight('#fff0dc', 2.4);
    sol.position.set(-2.6, 6.2, 4.2); sol.target.position.set(0, -0.9, 0.2);
    sol.castShadow = true;
    Object.assign(sol.shadow.camera, { left: -2.3, right: 2.3, top: 2.3, bottom: -2.3, near: 2, far: 14 });
    sol.shadow.mapSize.set(1024, 1024); sol.shadow.radius = 4; sol.shadow.bias = -0.0005; sol.shadow.normalBias = 0.02;
    const contra = new T.DirectionalLight('#c9b6ff', 1.1); contra.position.set(3.5, 2.5, -4);
    cena.add(sol, sol.target, contra, new T.HemisphereLight('#fff4e4', '#2a1640', 0.45));

    // ---------- os materiais ----------
    const latao = new T.MeshStandardMaterial({ color: '#d9a945', metalness: 1, roughness: 0.26 });
    const lataoEscuro = new T.MeshStandardMaterial({ color: '#a8782a', metalness: 1, roughness: 0.38 });
    const madeira = new T.MeshPhysicalMaterial({ map: compacto ? null : veio(), roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 0.4 });
    const feltro = new T.MeshStandardMaterial({ color: '#5b1230', roughness: 0.95 });
    const vermelho = new T.MeshPhysicalMaterial({ color: '#d8343c', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
    // O acrílico só soma reflexos (cor preta, mistura aditiva): fica transparente e brilha onde a luz bate.
    const vidro = lado => new T.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: lado, envMapIntensity: 1.8, clearcoat: 1, clearcoatRoughness: 0.02 });
    // Um véu bem leve por dentro dá corpo ao acrílico (as bolas de trás ficam um tico mais fundas).
    const veu = new T.MeshBasicMaterial({ color: '#2a1550', transparent: true, opacity: 0.16, depthWrite: false, side: T.BackSide });

    // ---------- o globo ----------
    const esfera = new T.SphereGeometry(R, 72, 48);
    const fundoVidro = new T.Mesh(esfera, vidro(T.BackSide)); fundoVidro.renderOrder = 2;
    const veuVidro = new T.Mesh(esfera, veu); veuVidro.renderOrder = 1; veuVidro.scale.setScalar(0.995);
    const frenteVidro = new T.Mesh(esfera, vidro(T.FrontSide)); frenteVidro.renderOrder = 4;
    cena.add(fundoVidro, veuVidro, frenteVidro);
    // O tambor que gira (em volta do eixo x): os aros, os cubos dos lados, a portinha e a manivela.
    const tambor = new T.Group();
    cena.add(tambor);
    const aro = new T.TorusGeometry(R + 0.012, 0.017, 10, 140);
    for (let k = 0; k < 3; k++) { const m = new T.Mesh(aro, latao); m.rotation.x = (k * Math.PI) / 3; m.castShadow = true; tambor.add(m); }
    for (const s of [-1, 1]) {
      const cubo = new T.Mesh(new T.CylinderGeometry(0.17, 0.19, 0.06, 40), latao);
      cubo.rotation.z = Math.PI / 2; cubo.position.x = s * (R - 0.005); cubo.castShadow = true; tambor.add(cubo);
      const miolo = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 0.1, 24), lataoEscuro);
      miolo.rotation.z = Math.PI / 2; miolo.position.x = s * (R + 0.03); tambor.add(miolo);
    }
    // A saída fica parada embaixo, numa luva de latão onde o acrílico encaixa na bica.
    const portinha = new T.Mesh(new T.TorusGeometry(RB * 1.38, 0.026, 10, 40), latao);
    portinha.rotation.x = Math.PI / 2; portinha.position.y = -R * 0.99; cena.add(portinha);
    const tranca = new T.Mesh(new T.TorusGeometry(0.16, 0.014, 8, 40), latao); // a porta de pôr as bolas, em cima
    tranca.rotation.x = Math.PI / 2; tranca.position.y = R * 0.987; tranca.scale.set(1, 0.6, 1); tambor.add(tranca);
    const manivela = new T.Group();
    manivela.position.x = 1.33;
    const roda = new T.Mesh(new T.TorusGeometry(0.2, 0.022, 10, 48), latao); roda.rotation.y = Math.PI / 2;
    const braco = new T.Mesh(new T.BoxGeometry(0.05, 0.42, 0.05), latao); braco.position.y = 0.2;
    const pega = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 0.2, 16), lataoEscuro); pega.rotation.z = Math.PI / 2; pega.position.set(0.1, 0.4, 0);
    const bolota = new T.Mesh(new T.SphereGeometry(0.06, 20, 14), vermelho); bolota.position.set(0.21, 0.4, 0);
    manivela.add(roda, braco, pega, bolota);
    manivela.traverse(o => { o.castShadow = true; });
    manivela.visible = !compacto;
    tambor.add(manivela);
    // O eixo e o pé (parados).
    // O pé, a base, a bica e a bandeja (no globinho do celular, só o globo aparece).
    const suporte = new T.Group();
    suporte.visible = !compacto;
    cena.add(suporte);
    // O eixo só aparece por fora: do cubo de cada lado até o pé (e, à direita, até a manivela).
    for (const [de, ate] of [[-1.24, -1.0], [1.0, 1.36]]) {
      const eixo = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, ate - de, 16), lataoEscuro);
      eixo.rotation.z = Math.PI / 2; eixo.position.x = (de + ate) / 2; eixo.castShadow = true; suporte.add(eixo);
    }
    const perna = (de, ate) => {
      const d = new T.Vector3().subVectors(ate, de), m = new T.Mesh(new T.CylinderGeometry(0.036, 0.046, d.length(), 16), latao);
      m.position.copy(de).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(CIMA, d.normalize()); m.castShadow = true; return m;
    };
    for (const s of [-1, 1]) {
      const topo = new T.Vector3(s * 1.17, 0, 0);
      suporte.add(perna(topo, new T.Vector3(s * 1.32, BASE_Y, 0.52)), perna(topo, new T.Vector3(s * 1.32, BASE_Y, -0.48)));
      const mancal = new T.Mesh(new T.SphereGeometry(0.075, 24, 16), latao); mancal.position.copy(topo); mancal.castShadow = true; suporte.add(mancal);
    }
    // A base de madeira envernizada, com um friso de latão.
    const base = new T.Mesh(new T.RoundedBoxGeometry(3.0, 0.17, 1.9, 4, 0.06), madeira);
    base.position.set(0.08, BASE_Y - 0.085, 0.3); base.receiveShadow = true; base.castShadow = true; suporte.add(base);
    const friso = new T.Mesh(new T.BoxGeometry(2.88, 0.022, 0.012), latao); friso.position.set(0.08, BASE_Y - 0.085, 1.255); suporte.add(friso);
    // A bica de acrílico: sai da portinha e desce até a bandeja.
    const curva = new T.CatmullRomCurve3([
      new T.Vector3(0, -0.92, 0), new T.Vector3(0, -1.06, 0.0), new T.Vector3(0, -1.2, 0.12),
      new T.Vector3(0, -1.31, 0.36), new T.Vector3(0, -1.37, 0.6), new T.Vector3(0, -1.385, 0.72),
    ]);
    const L = curva.getLength();
    const tuboGeo = new T.TubeGeometry(curva, 60, RB * 1.24, 20, false);
    const tubo = new T.Mesh(tuboGeo, vidro(T.DoubleSide)); tubo.renderOrder = 3; suporte.add(tubo);
    const veuTubo = new T.Mesh(tuboGeo, new T.MeshBasicMaterial({ color: '#2a1550', transparent: true, opacity: 0.1, depthWrite: false, side: T.DoubleSide }));
    veuTubo.renderOrder = 1; suporte.add(veuTubo);
    for (const t of [0.12]) {
      const c = new T.Mesh(new T.TorusGeometry(RB * 1.3, 0.02, 10, 36), latao), p = curva.getPointAt(t), d = curva.getTangentAt(t);
      c.position.copy(p); c.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), d); c.castShadow = true; suporte.add(c);
    }
    // A bandeja: um prato raso de latão forrado de feltro.
    const prato = new T.Mesh(new T.LatheGeometry([[0, 0], [0.22, 0], [0.27, 0.03], [0.3, 0.075], [0.31, 0.085], [0.3, 0.09]].map(([x, y]) => new T.Vector2(x, y)), 48), latao);
    prato.material = latao.clone(); prato.material.side = T.DoubleSide;
    prato.position.set(BANDEJA.x, BASE_Y, BANDEJA.z); prato.castShadow = true; prato.receiveShadow = true; suporte.add(prato);
    const forro = new T.Mesh(new T.CircleGeometry(0.235, 40), feltro); forro.rotation.x = -Math.PI / 2; forro.position.set(BANDEJA.x, BASE_Y + 0.006, BANDEJA.z); forro.receiveShadow = true; suporte.add(forro);
    // A sombra macia embaixo de tudo (a página não recebe sombra de verdade).
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const sg = sc.getContext('2d'), gr = sg.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
    const sombra = new T.Mesh(new T.PlaneGeometry(4.3, 2.8), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false }));
    sombra.rotation.x = -Math.PI / 2; sombra.position.set(0.08, BASE_Y - 0.175, 0.3); suporte.add(sombra);

    // ---------- as bolas ----------
    const bolaGeo = new T.SphereGeometry(RB, 30, 20);
    const texturas = new Map();
    let fonteOk = !document.fonts;
    document.fonts?.load('700 60px Fredoka').then(() => { fonteOk = true; refazerTexturas(); }, () => { fonteOk = true; });
    function textura(n) {
      const c = cor(n), l = letra(n) || '', k = `${n}|${c}|${l}`;
      let t = texturas.get(k);
      if (!t) {
        t = new T.CanvasTexture(pintarTextura(n, c, l));
        t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.fonteOk = fonteOk;
        texturas.set(k, t);
      }
      return t;
    }
    function refazerTexturas() {
      for (const [k, t] of texturas) if (!t.fonteOk) { texturas.delete(k); t.dispose(); }
      for (const b of bolas) if (!b.m.material.map.fonteOk) { b.m.material.map = textura(b.n); b.m.material.needsUpdate = true; }
      acordar(300);
    }
    const bolas = []; // { n, m, p, v, w }
    function materialBola(map) { return new T.MeshPhysicalMaterial({ map, roughness: 0.3, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.05, envMapIntensity: 0.8 }); }
    function novaBola(n, p) {
      const m = new T.Mesh(bolaGeo, materialBola(textura(n)));
      m.castShadow = true;
      m.quaternion.setFromEuler(new T.Euler(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3));
      m.position.copy(p); cena.add(m);
      return { n, m, p: m.position, v: new T.Vector3((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4), w: new T.Vector3() };
    }
    function tirar(b) { cena.remove(b.m); b.m.material.dispose(); }
    // Lugares livres numa grade dentro do globo, os mais altos primeiro: as bolas novas entram por cima e caem.
    function lugaresLivres(q) {
      const passo = RB * 2.18, lim = RI - RB - 0.01, livres = [];
      for (let x = -lim; x <= lim; x += passo) for (let y = -lim; y <= lim; y += passo) for (let z = -lim; z <= lim; z += passo) {
        const p = new T.Vector3(x + (Math.random() - 0.5) * 0.02, y, z + (Math.random() - 0.5) * 0.02);
        if (p.length() > lim || bolas.some(b => b.p.distanceTo(p) < RB * 2.1)) continue;
        livres.push([y, p]);
      }
      // Os lugares de cima, em ordem embaralhada: cada bola nova cai de um ponto qualquer do alto.
      return embaralhar(livres.sort((a, b) => b[0] - a[0]).slice(0, Math.max(q, Math.min(livres.length, q * 2))).map(([, p]) => p)).slice(0, q);
    }

    // ---------- a física ----------
    let ang = 0, vel = 0, modo = 'parado', alvo = 0, desacel = 0, maxV = 0;
    const aoParar = [];
    // O giro: a manivela dá o tranco, o tambor roda e freia, parando depois de duas voltas inteiras.
    // Na velocidade de cima as bolas chegam quase ao alto do globo e despencam (mais rápido, grudariam na parede).
    const VMAX = 6.8, ACEL = 13, FREIO = 10, VOLTAS = 2;
    function duracao(v0 = 0) {
      const th = VOLTAS * Math.PI * 2, aa = (VMAX * VMAX - v0 * v0) / (2 * ACEL), af = (VMAX * VMAX) / (2 * FREIO);
      return ((VMAX - v0) / ACEL + VMAX / FREIO + Math.max(0, th - aa - af) / VMAX) * 1000;
    }
    const tmp = new T.Vector3(), nrm = new T.Vector3(), vp = new T.Vector3(), u = new T.Vector3(), alvoW = new T.Vector3(), qd = new T.Quaternion();
    function tamborPasso(dt, agora) {
      if (modo === 'gira') {
        vel = Math.min(VMAX, vel + ACEL * dt);
        const falta = alvo - ang;
        if (falta <= (vel * vel) / (2 * FREIO) + vel * dt) { desacel = (vel * vel) / (2 * Math.max(0.01, falta)); modo = 'freia'; }
      } else if (modo === 'freia') {
        vel = Math.max(0, vel - desacel * dt);
        if (vel === 0 || ang + vel * dt >= alvo) { ang = alvo % (Math.PI * 2); vel = 0; modo = 'parado'; aoParar.splice(0).forEach(f => f()); }
      }
      ang += vel * dt;
      tambor.rotation.x = ang;
    }
    function fisica(dt) {
      const h = dt / SUB, lim = RI - RB, d2 = RB * 2;
      maxV = 0;
      for (let s = 0; s < SUB; s++) {
        for (const b of bolas) {
          b.v.y -= GRAV * h;
          b.v.multiplyScalar(0.9995);
          b.p.addScaledVector(b.v, h);
          const d = b.p.length();
          if (d > lim) {
            nrm.copy(b.p).divideScalar(d);
            b.p.copy(nrm).multiplyScalar(lim);
            // a parede anda junto com o tambor: v = ω × p (ω no eixo x)
            vp.set(0, -vel * b.p.z, vel * b.p.y);
            const vn = b.v.dot(nrm);
            if (vn > 0) b.v.addScaledVector(nrm, -1.4 * vn);
            u.subVectors(b.v, vp); const un = u.dot(nrm); u.addScaledVector(nrm, -un);
            b.v.addScaledVector(u, -0.32);
            // rolando na parede: o giro da bola acompanha o quanto ela escorrega em relação à parede
            alvoW.subVectors(b.v, vp).cross(nrm).divideScalar(RB);
            b.w.lerp(alvoW, 0.3);
          }
        }
        for (let i = 0; i < bolas.length; i++) {
          const a = bolas[i];
          for (let j = i + 1; j < bolas.length; j++) {
            const b = bolas[j];
            const dx = b.p.x - a.p.x, dy = b.p.y - a.p.y, dz = b.p.z - a.p.z, dd = dx * dx + dy * dy + dz * dz;
            if (dd >= d2 * d2 || dd === 0) continue;
            const d = Math.sqrt(dd), nx = dx / d, ny = dy / d, nz = dz / d, c = (d2 - d) / 2;
            a.p.x -= nx * c; a.p.y -= ny * c; a.p.z -= nz * c; b.p.x += nx * c; b.p.y += ny * c; b.p.z += nz * c;
            const vr = (b.v.x - a.v.x) * nx + (b.v.y - a.v.y) * ny + (b.v.z - a.v.z) * nz;
            if (vr < 0) {
              const k = vr * 0.75;
              a.v.x += k * nx; a.v.y += k * ny; a.v.z += k * nz; b.v.x -= k * nx; b.v.y -= k * ny; b.v.z -= k * nz;
            }
          }
        }
      }
      for (const b of bolas) {
        const sp = b.v.length(); if (sp > maxV) maxV = sp;
        b.w.multiplyScalar(0.985);
        girarBola(b.m, b.w, dt);
      }
    }
    function girarBola(m, w, dt) {
      const a = w.length() * dt;
      if (a < 1e-5) return;
      qd.setFromAxisAngle(tmp.copy(w).divideScalar(w.length()), a);
      m.quaternion.premultiply(qd);
    }

    // ---------- a bola sorteada ----------
    let saindo = null;
    const olha = new T.Object3D();
    function saida(dt) {
      const s = saindo, b = s.b;
      s.t += dt;
      if (s.fase === 'entra') {
        const k = Math.min(1, s.t / 0.22), e = k * k * (3 - 2 * k);
        b.p.lerpVectors(s.p0, curva.getPointAt(0), e);
        if (k === 1) { s.fase = 'tubo'; s.s = 0; s.v = 0.9; }
      } else if (s.fase === 'tubo') {
        const tg = curva.getTangentAt(Math.min(1, s.s / L));
        s.v = Math.max(0.7, s.v + GRAV * 0.62 * -tg.y * dt - s.v * 0.4 * dt);
        s.s += s.v * dt;
        b.p.copy(curva.getPointAt(Math.min(1, s.s / L)));
        b.w.crossVectors(CIMA, tmp.copy(tg).multiplyScalar(s.v)).divideScalar(RB);
        if (s.s >= L) { s.fase = 'voa'; s.vel = tg.clone().multiplyScalar(s.v); }
      } else if (s.fase === 'voa') {
        s.vel.y -= GRAV * dt;
        // o prato é côncavo: a bola vai para o meio dele
        s.vel.x += (BANDEJA.x - b.p.x) * 18 * dt; s.vel.z += (BANDEJA.z - b.p.z) * 18 * dt;
        s.vel.x *= 1 - 2.5 * dt; s.vel.z *= 1 - 2.5 * dt;
        b.p.addScaledVector(s.vel, dt);
        b.w.crossVectors(CIMA, tmp.set(s.vel.x, 0, s.vel.z)).divideScalar(RB);
        if (b.p.y <= BANDEJA.y) {
          b.p.y = BANDEJA.y;
          if (s.vel.y < -0.9 && s.quiques < 3) { s.aoBater?.(Math.min(1, -s.vel.y / 5)); s.vel.y *= -0.36; s.quiques++; }
          else { s.fase = 'assenta'; s.t = 0; s.p0 = b.p.clone(); s.q0 = b.m.quaternion.clone(); }
        }
      } else if (s.fase === 'assenta') {
        const k = Math.min(1, s.t / 0.42), e = 1 - (1 - k) ** 3;
        b.p.lerpVectors(s.p0, BANDEJA, e);
        olha.position.copy(BANDEJA); olha.lookAt(cam.position);
        b.m.quaternion.slerpQuaternions(s.q0, olha.quaternion, e);
        b.w.set(0, 0, 0);
        if (k === 1) { s.fase = 'pousou'; s.t = 0; }
      } else if (s.fase === 'pousou' && s.t > 0.1) s.fim();
      if (s.fase !== 'assenta' && s.fase !== 'pousou') girarBola(b.m, b.w, dt);
    }
    function naTela(p) {
      const v = tmp.copy(p).project(cam), q = cv.getBoundingClientRect();
      return { x: q.left + ((v.x + 1) / 2) * q.width, y: q.top + ((1 - v.y) / 2) * q.height };
    }

    // ---------- o quadro ----------
    let rodando = false, ativoAte = 0, quieto = 0, antes = 0;
    const desenhar = () => r.render(cena, cam);
    function acordar(ms = 3000) {
      ativoAte = Math.max(ativoAte, performance.now() + ms);
      quieto = 0;
      if (!rodando) { rodando = true; antes = performance.now(); requestAnimationFrame(quadro); }
    }
    let fila = [], montou = false;
    function entrar() {
      const q = Math.min(fila.length, 3), lugares = lugaresLivres(q);
      for (let i = 0; i < q && lugares[i]; i++) {
        const b = novaBola(fila.shift(), lugares[i]);
        if (!b.m.material.map.enviada) { r.initTexture(b.m.material.map); b.m.material.map.enviada = true; }
        b.v.y = -1.5; bolas.push(b);
      }
      if (q && !lugares.length) fila.length = 0; // não cabe mais nenhuma (não deve acontecer)
    }
    function quadro(agora) {
      if (!visivel() || !cv.clientWidth) { rodando = false; return; }
      // Enquanto a placa de vídeo monta os desenhos, espera (desenhar antes travaria a página esperando por ela).
      if (!montou) { antes = agora; requestAnimationFrame(quadro); return; }
      const dt = Math.min(1 / 30, Math.max(0, (agora - antes) / 1000));
      antes = agora;
      if (fila.length) { entrar(); ativoAte = Math.max(ativoAte, agora + 2500); }
      tamborPasso(dt, agora);
      fisica(dt);
      if (saindo) saida(dt);
      desenhar();
      quieto = modo === 'parado' && maxV < 0.08 ? quieto + dt : 0;
      const ocupado = modo !== 'parado' || fila.length || (saindo && saindo.fase !== 'pousou');
      if (!ocupado && agora > ativoAte && (quieto > 0.6 || agora > ativoAte + 5000)) { rodando = false; return; }
      requestAnimationFrame(quadro);
    }
    const medir = () => {
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      r.setSize(w, h, false);
      cam.aspect = w / h; cam.updateProjectionMatrix();
      desenhar();
      acordar(400);
    };
    new ResizeObserver(medir).observe(cv);
    // Antes da rodada, com a tela parada: a placa de vídeo monta os desenhos (com uma bola de molde, que fica guardada
    // para eles não serem jogados fora) e as bolas são pintadas e enviadas aos poucos. Feito na hora, travava o começo.
    const molde = new T.Mesh(bolaGeo, materialBola(new T.CanvasTexture(document.createElement('canvas'))));
    molde.castShadow = true; molde.position.set(0, -0.5, 0); cena.add(molde);
    const montado = (r.compileAsync ? r.compileAsync(cena, cam) : Promise.resolve(r.compile(cena, cam))).catch(() => {});
    montado.then(() => { r.render(cena, cam); cena.remove(molde); montou = true; }); // uma volta com sombra, fora da vista (a mesa ainda está escondida)
    const ocioso = window.requestIdleCallback || (f => setTimeout(() => f({ timeRemaining: () => 6 }), 80));
    let preparando = false;
    function preparar() {
      if (preparando) return;
      preparando = true;
      const passo = prazo => {
        if (!fonteOk) { setTimeout(() => ocioso(passo, { timeout: 1500 }), 200); return; }
        let feitas = 0;
        for (const n of todos()) {
          const t = textura(n);
          if (t.enviada) continue;
          r.initTexture(t); t.enviada = true; feitas++;
          if (feitas >= 5 || prazo.timeRemaining() < 4) break;
        }
        if (feitas) ocioso(passo, { timeout: 1500 }); else preparando = false;
      };
      ocioso(passo, { timeout: 1500 });
    }
    montado.then(preparar);

    return {
      tres: true,
      preparar,
      // Enche o globo com estas bolas (as que faltam entram por cima e caem; as que já saíram são tiradas).
      encher(lista) {
        if (!Array.isArray(lista)) lista = Array.from({ length: lista }, (_, i) => i + 1);
        const quer = new Set(lista), antes = bolas.length + fila.length;
        let mudou = false;
        for (let i = bolas.length - 1; i >= 0; i--) if (!quer.has(bolas[i].n)) { tirar(bolas[i]); bolas.splice(i, 1); mudou = true; }
        for (const b of bolas) { const t = textura(b.n); if (b.m.material.map !== t) { b.m.material.map = t; b.m.material.needsUpdate = true; mudou = true; } }
        // As que faltam entram por cima, algumas a cada quadro (pintar e enviar todas de uma vez travava o começo).
        // Rodada nova (muitas bolas voltando de uma vez): o globo é esvaziado e todas entram de novo, numa ordem
        // embaralhada, como quem despeja o saco de bolas; assim nenhuma cor fica junta no começo.
        const tem = new Set([...bolas.map(b => b.n), ...fila]), voltam = lista.filter(n => !tem.has(n));
        if (voltam.length > 8 && bolas.length) { for (const b of bolas) tirar(b); bolas.length = 0; fila = embaralhar([...lista]); mudou = true; }
        else fila = embaralhar(fila.filter(n => quer.has(n)).concat(voltam));
        if (mudou || bolas.length + fila.length !== antes) acordar(4000);
      },
      // Freia já (no celular, quando a bola chega da mesa).
      parar() { if (modo !== 'parado') { alvo = ang + (vel * vel) / (2 * FREIO); desacel = FREIO; modo = 'freia'; } },
      // Quanto dura o giro de duas voltas, parado até parar (a mesa espera por ele e acerta o ritmo).
      duracaoGiro: duracao(),
      // Duas voltas a partir de onde está. Devolve quanto tempo vai levar.
      girar() {
        if (calmo()) return 0;
        const d = duracao(modo === 'parado' ? 0 : vel);
        alvo = ang + VOLTAS * Math.PI * 2; modo = 'gira';
        acordar(d + 3000);
        return d;
      },
      // Quando o globo para, a bola mais perto da portinha sai. Resolve com o número dela e onde parou na página.
      soltar(sugerido, aoBater) {
        return new Promise(pronto => {
          const vai = () => {
            if (saindo) { tirar(saindo.b); saindo = null; }
            let k = -1, perto = Infinity;
            bolas.forEach((b, i) => { const d = b.p.distanceTo(PORTA); if (d < perto) { perto = d; k = i; } });
            if (k < 0) { fila = fila.filter(x => x !== sugerido); pronto(null); return; }
            const b = bolas.splice(k, 1)[0];
            const fim = () => {
              if (s.feito) return;
              s.feito = true; s.fase = 'pousou';
              b.p.copy(BANDEJA); olha.position.copy(BANDEJA); olha.lookAt(cam.position); b.m.quaternion.copy(olha.quaternion);
              desenhar();
              const c = naTela(BANDEJA), dir = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), e = naTela(tmp.copy(BANDEJA).addScaledVector(dir, RB));
              pronto({ n: b.n, x: c.x, y: c.y, d: 2 * Math.hypot(e.x - c.x, e.y - c.y) });
            };
            const s = saindo = { b, fase: 'entra', t: 0, p0: b.p.clone(), quiques: 0, aoBater, fim };
            if (calmo() || document.hidden) fim();
            else { acordar(); setTimeout(fim, 3200); }
          };
          if (modo === 'parado') vai();
          else { aoParar.push(vai); setTimeout(() => { if (modo !== 'parado') { modo = 'parado'; vel = 0; ang = 0; tambor.rotation.x = 0; aoParar.splice(0).forEach(f => f()); } }, 3000); }
        });
      },
      // A bola sai da bandeja (vai para o placar).
      levar() { if (saindo) { tirar(saindo.b); saindo = null; desenhar(); acordar(800); } },
    };
  }
  return { criar };
})();
