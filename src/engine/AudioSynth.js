const PENTA = [0, 2, 4, 7, 9];

/** Áudio 100% sintetizado (Web Audio API). Só inicia após um gesto do usuário. */
export class AudioSynth {
  constructor() {
    this.ctx = null; this.master = null; this.musicBus = null; this.noiseBuf = null;
    this.volume = 0.5; this.sfxVolume = 0.5; this.musicVolume = 0.55; this.muted = false;
    this.last = {}; this.chain = 0; this.chainAt = 0;
  }
  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    const comp = this.ctx.createDynamicsCompressor();
    this.musicBus = this.ctx.createGain();
    this.master.connect(comp); this.musicBus.connect(comp); comp.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._apply();
  }
  resume() { this.init(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  _apply() {
    if (this.master) this.master.gain.value = this.muted ? 0 : this.sfxVolume * 0.6;
    if (this.musicBus) this.musicBus.gain.value = this.muted ? 0 : this.musicVolume * 0.6;
  }
  setVolume(v) { this.setSfxVolume(v); }
  setSfxVolume(v) { this.sfxVolume = Math.min(1, Math.max(0, Number(v) || 0)); this.volume = this.sfxVolume; this._apply(); }
  setMusicVolume(v) { this.musicVolume = Math.min(1, Math.max(0, Number(v) || 0)); this._apply(); }
  setMuted(m) { this.muted = !!m; this._apply(); }
  toggleMute() { this.setMuted(!this.muted); return this.muted; }
  _ok(name, gap) {
    const now = performance.now();
    if (now - (this.last[name] || 0) < gap) return false;
    this.last[name] = now; return true;
  }
  tone(freq, { dur = 0.12, type = 'square', vol = 0.2, slide = 1, attack = 0.002, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.03);
  }
  noise({ dur = 0.2, vol = 0.2, freq = 1200, type = 'lowpass', slide = 1, q = 1 } = {}) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t);
    if (slide !== 1) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.03);
  }
  shoot() { if (this._ok('shoot', 45)) this.tone(820 + Math.random() * 120, { dur: 0.07, vol: 0.05, slide: 0.5 }); }
  akShoot() {
    if (!this._ok('akShoot', 58)) return;
    this.noise({ dur: 0.055, vol: 0.12, freq: 1800, type: 'bandpass', slide: 0.42, q: 1.2 });
    this.tone(118, { dur: 0.075, type: 'square', vol: 0.075, slide: 0.62 });
  }
  c4Beep() {
    if (!this._ok('c4Beep', 180)) return;
    this.tone(740, { dur: 0.08, type: 'square', vol: 0.07, slide: 0.78 });
  }
  c4Explosion() {
    if (!this._ok('c4Explosion', 120)) return;
    this.noise({ dur: 0.62, vol: 0.24, freq: 1200, type: 'lowpass', slide: 0.16, q: 1.3 });
    this.tone(58, { dur: 0.52, type: 'sawtooth', vol: 0.22, slide: 0.34 });
  }
  hit() { if (this._ok('hit', 35)) this.tone(190, { dur: 0.05, type: 'sawtooth', vol: 0.05, slide: 0.6 }); }
  kill() {
    if (!this._ok('kill', 40)) return;
    this.noise({ dur: 0.12, vol: 0.07, freq: 2200 });
    this.tone(130, { dur: 0.1, type: 'triangle', vol: 0.09, slide: 0.4 });
  }
  busStart() {
    if (!this._ok('busStart', 100)) return;
    this.noise({ dur: 0.5, vol: 0.09, freq: 180, type: 'lowpass', slide: 2.2, q: 1.5 });
    this.tone(82, { dur: 0.62, type: 'sawtooth', vol: 0.1, slide: 2.1 });
    this.tone(164, { dur: 0.34, type: 'square', vol: 0.035, slide: 1.4, delay: 0.08 });
  }
  busImpact() {
    if (!this._ok('busImpact', 90)) return;
    this.noise({ dur: 0.16, vol: 0.12, freq: 420, type: 'lowpass', slide: 2.8, q: 1.2 });
    this.tone(118, { dur: 0.18, type: 'square', vol: 0.11, slide: 0.48 });
  }
  waveStart() {
    if (!this._ok('waveStart', 180)) return;
    this.tone(440, { dur: 0.12, type: 'square', vol: 0.07, delay: 0.26 });
    this.tone(660, { dur: 0.16, type: 'square', vol: 0.08, delay: 0.38 });
  }
  waveClear() {
    if (!this._ok('waveClear', 180)) return;
    this.tone(523, { dur: 0.13, type: 'triangle', vol: 0.08 });
    this.tone(784, { dur: 0.2, type: 'triangle', vol: 0.09, delay: 0.12 });
  }
  bossArrival() {
    if (!this._ok('bossArrival', 240)) return;
    this.noise({ dur: 0.62, vol: 0.14, freq: 180, type: 'lowpass', slide: 2.8, q: 1.7 });
    this.tone(110, { dur: 0.72, type: 'sawtooth', vol: 0.12, slide: 0.56 });
    this.tone(220, { dur: 0.42, type: 'square', vol: 0.08, slide: 0.7, delay: 0.16 });
  }
  bossTelegraph() {
    if (!this._ok('bossTelegraph', 520)) return;
    this.tone(660, { dur: 0.11, type: 'square', vol: 0.075, slide: 0.72 });
    this.tone(880, { dur: 0.13, type: 'square', vol: 0.055, slide: 0.8, delay: 0.12 });
  }
  dash() {
    this.noise({ dur: 0.2, vol: 0.12, freq: 600, type: 'bandpass', slide: 5, q: 2 });
    this.tone(300, { dur: 0.16, type: 'sawtooth', vol: 0.07, slide: 3 });
  }
  overclock() {
    this.tone(220, { dur: 0.38, type: 'sawtooth', vol: 0.13, slide: 4 });
    this.tone(660, { dur: 0.3, type: 'square', vol: 0.07, slide: 2, delay: 0.05 });
    this.noise({ dur: 0.3, vol: 0.1, freq: 3000, type: 'highpass', slide: 0.3 });
  }
  /** Escala pentatônica crescente: cada gema coletada em sequência sobe uma nota. */
  xp() {
    const now = performance.now();
    if (now - this.chainAt > 900) this.chain = 0;
    this.chainAt = now;
    const n = Math.min(this.chain, 14);
    const semi = PENTA[n % 5] + 12 * Math.floor(n / 5);
    this.chain++;
    if (this._ok('xp', 25)) this.tone(392 * Math.pow(2, semi / 12), { dur: 0.14, type: 'triangle', vol: 0.09 });
  }
  hurt() {
    this.noise({ dur: 0.25, vol: 0.18, freq: 500 });
    this.tone(95, { dur: 0.26, type: 'sawtooth', vol: 0.16, slide: 0.5 });
  }
  levelUp() { [0, 4, 7, 12].forEach((s, i) => this.tone(330 * Math.pow(2, s / 12), { dur: 0.18, type: 'square', vol: 0.08, delay: i * 0.07 })); }
  click() { this.tone(520, { dur: 0.06, vol: 0.07 }); }
  explosion() { this.noise({ dur: 0.5, vol: 0.25, freq: 1500, slide: 0.15 }); this.tone(70, { dur: 0.45, type: 'sawtooth', vol: 0.2, slide: 0.4 }); }
  gameOver() {
    this.explosion();
    [0, -3, -7, -12].forEach((s, i) => this.tone(440 * Math.pow(2, s / 12), { dur: 0.4, type: 'sawtooth', vol: 0.1, delay: 0.15 + i * 0.18 }));
  }
}
