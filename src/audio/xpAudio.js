const XP_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 28, 31, 36];
const MIN_INTERVAL_MS = 35;
const CHAIN_WINDOW_MS = 450;

/** Sintetizador 8-bit isolado para a coleta rápida de orbes de XP. */
export const xpAudio = {
  ctx: null,
  output: null,
  compressor: null,
  chain: 0,
  lastCollectAt: 0,
  lastPlayedAt: 0,

  _init() {
    if (this.ctx || typeof window === 'undefined') return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.ctx = new AudioContext();
    this.output = this.ctx.createGain();
    this.output.gain.value = 0.13;
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -18;
    this.compressor.knee.value = 8;
    this.compressor.ratio.value = 12;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.12;
    this.output.connect(this.compressor).connect(this.ctx.destination);
  },

  resume() {
    this._init();
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  },

  playCollect() {
    this._init();
    if (!this.ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastCollectAt > CHAIN_WINDOW_MS) this.chain = 0;
    this.lastCollectAt = nowMs;
    if (nowMs - this.lastPlayedAt < MIN_INTERVAL_MS) return;
    this.lastPlayedAt = nowMs;
    const semitones = XP_SCALE[Math.min(this.chain, XP_SCALE.length - 1)];
    this.chain = Math.min(this.chain + 1, XP_SCALE.length - 1);
    const now = this.ctx.currentTime;
    const oscillator = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(392 * Math.pow(2, semitones / 12), now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
    oscillator.connect(gain).connect(this.output);
    oscillator.start(now);
    oscillator.stop(now + 0.12);
  },
};
