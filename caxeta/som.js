// Sons da mesa, feitos na hora (sem arquivo de áudio): carta deslizando no feltro, carta
// pousando, o baralho sendo embaralhado, fichas e as notas dos avisos.
const Som = {
  ligado: true,
  liga() {
    if (!this.ligado) return null;
    try {
      if (!this.c) {
        const c = (this.c = new AudioContext()), comp = c.createDynamicsCompressor();
        comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 3; comp.attack.value = 0.002; comp.release.value = 0.12;
        this.bus = c.createGain(); this.bus.gain.value = 0.8; this.bus.connect(comp).connect(c.destination);
        // ruído guardado: a base do som do papel
        const n = Math.round(c.sampleRate * 0.4), b = (this.ruido = c.createBuffer(1, n, c.sampleRate)), d = b.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        // uma sala pequena
        const m = Math.round(c.sampleRate * 0.35), ir = c.createBuffer(2, m, c.sampleRate);
        for (let k = 0; k < 2; k++) { const e = ir.getChannelData(k); for (let i = 0; i < m; i++) e[i] = (Math.random() * 2 - 1) * (1 - i / m) ** 3.6 * 0.5; }
        const sala = c.createConvolver(), envio = c.createGain();
        sala.buffer = ir; envio.gain.value = 0.1;
        this.bus.connect(envio).connect(sala).connect(comp);
      }
      if (this.c.state === 'suspended') this.c.resume();
      return this.c;
    } catch { return null; }
  },
  // ruído filtrado com envelope: papel raspando ou batendo
  papel(t, { dur = 0.08, f1 = 2400, f2 = 3600, q = 0.8, vol = 0.3, ataque = 0.004, tipo = 'bandpass' } = {}) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.ruido; s.playbackRate.value = 0.9 + Math.random() * 0.2;
    f.type = tipo; f.Q.value = q;
    f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f).connect(g).connect(this.bus);
    s.start(t, Math.random() * 0.2); s.stop(t + dur + 0.02);
  },
  nota(t, f, dur, vol = 0.1, tipo = 'sine') {
    const c = this.c, o = c.createOscillator(), g = c.createGain(), o2 = c.createOscillator(), g2 = c.createGain();
    o.type = tipo; o.frequency.value = f; o2.frequency.value = f * 3.01;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    g2.gain.setValueAtTime(vol * 0.12, t); g2.gain.exponentialRampToValueAtTime(0.0005, t + dur * 0.3);
    o.connect(g).connect(this.bus); o2.connect(g2).connect(this.bus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.02); o2.stop(t + dur + 0.02);
  },
  agora(atraso = 0) { return this.c.currentTime + atraso; },

  // carta saindo do monte e deslizando
  desliza(atraso = 0) { if (this.liga()) this.papel(this.agora(atraso), { dur: 0.11, f1: 1700, f2: 4200, q: 0.7, vol: 0.16, ataque: 0.02 }); },
  // carta pousando no feltro
  pousa(atraso = 0, forca = 1) {
    if (!this.liga()) return;
    const t = this.agora(atraso);
    this.papel(t, { dur: 0.05, f1: 3200, f2: 1800, q: 0.6, vol: 0.28 * forca });
    this.papel(t, { dur: 0.06, f1: 500, f2: 260, q: 0.5, vol: 0.22 * forca, tipo: 'lowpass' });
  },
  // carta virando (a vira, o descarte de um bot)
  vira(atraso = 0) {
    if (!this.liga()) return;
    const t = this.agora(atraso);
    this.papel(t, { dur: 0.04, f1: 4200, f2: 2600, vol: 0.18 });
    this.papel(t + 0.07, { dur: 0.05, f1: 3000, f2: 1500, vol: 0.22 });
  },
  // o embaralhar: o folhear das duas metades e o baralho se juntando
  embaralha() {
    if (!this.liga()) return;
    const t0 = this.agora(0.02);
    for (let i = 0; i < 26; i++) {
      const t = t0 + 0.6 * (i / 26) ** 0.85;
      this.papel(t, { dur: 0.018, f1: 3600 + Math.random() * 1200, f2: 2600, q: 1.4, vol: 0.09 + Math.random() * 0.05, ataque: 0.001 });
    }
    this.papel(t0 + 0.66, { dur: 0.16, f1: 1400, f2: 3800, q: 0.6, vol: 0.14, ataque: 0.03 });
    this.pousa(0.84, 0.8);
  },
  // ficha (tento) caindo
  ficha(atraso = 0) {
    if (!this.liga()) return;
    const t = this.agora(atraso);
    this.nota(t, 2100 + Math.random() * 200, 0.09, 0.05);
    this.nota(t + 0.035, 2600, 0.12, 0.035);
    this.papel(t, { dur: 0.03, f1: 5000, f2: 3000, vol: 0.12 });
  },
  vez() { if (this.liga()) { const t = this.agora(); this.nota(t, 659.3, 0.45, 0.06); this.nota(t + 0.1, 880, 0.6, 0.055); } },
  tique() { if (this.liga()) this.papel(this.agora(), { dur: 0.015, f1: 5200, f2: 4000, q: 2, vol: 0.12, ataque: 0.001 }); },
  bate() {
    if (!this.liga()) return;
    const t = this.agora();
    this.pousa(0, 1.3); this.pousa(0.06, 0.9); this.pousa(0.12, 0.7);
    [[523.3, 0.18], [659.3, 0.28], [784, 0.38], [1046.5, 0.5], [1318.5, 0.62]].forEach(([f, d]) => this.nota(t + d, f, 1.3, 0.07));
  },
  perdeu() {
    if (!this.liga()) return;
    const t = this.agora();
    this.pousa(0, 1.2);
    [[392, 0.15], [329.6, 0.32], [261.6, 0.5]].forEach(([f, d]) => this.nota(t + d, f, 0.8, 0.06, 'triangle'));
  },
  erro() { if (this.liga()) { const t = this.agora(); this.nota(t, 196, 0.35, 0.08, 'triangle'); this.nota(t + 0.12, 164.8, 0.45, 0.07, 'triangle'); } },
  premio(atraso = 0) { if (this.liga()) { const t = this.agora(atraso); this.nota(t, 1046.5, 0.5, 0.05); this.nota(t + 0.07, 1568, 0.7, 0.045); } },
  vitoria() { if (this.liga()) { const t = this.agora(); [[523.3, 0], [659.3, 0.12], [784, 0.24], [1046.5, 0.36], [784, 0.52], [1046.5, 0.62], [1318.5, 0.76]].forEach(([f, d]) => this.nota(t + d, f, 1.4, 0.07)); } },
};
