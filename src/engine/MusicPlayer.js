const PLAYLIST_URL = '/music/playlist.json';
const CROSSFADE_SECONDS = 1.25;
const SCHEDULE_AHEAD_SECONDS = 75;
const MUSIC_GAIN = 0.24;

const clampIndex = (index, length) => length ? Math.max(0, Math.min(length - 1, Number(index) || 0)) : 0;

/** Player de trilhas via Web Audio: agenda buffers com sobreposição e envelopes curtos. */
export class MusicPlayer {
  constructor(audio, save) {
    this.audio = audio;
    this.save = save;
    this.tracks = [];
    this.buffers = new Map();
    this.sources = new Set();
    this.currentIndex = 0;
    this.nextIndex = 0;
    this.mode = 'single';
    this.playing = false;
    this.status = 'Carregando faixas…';
    this.generation = 0;
    this.nextStart = 0;
    this.nextFadeIn = 0.4;
    this.scheduler = null;
    this.scheduling = false;
    this.uiTimers = new Set();
    this.onChange = null;
    this.loadPromise = null;
    this.restoreSettings();
    this.load();
  }

  restoreSettings() {
    const settings = this.save.data.settings;
    this.currentIndex = Math.max(0, Number(settings.musicTrack) || 0);
    this.mode = settings.musicMode === 'sequence' ? 'sequence' : 'single';
  }

  async load() {
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = (async () => {
      try {
        const response = await fetch(PLAYLIST_URL, { cache: 'no-cache' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        this.tracks = Array.isArray(data.tracks) ? data.tracks.filter((track) => track && typeof track.src === 'string') : [];
        this.currentIndex = clampIndex(this.currentIndex, this.tracks.length);
        this.nextIndex = this.currentIndex;
        if (this.tracks.length) {
          this.status = `${this.tracks.length} faixas disponíveis`;
          this.save.data.settings.musicTrack = this.currentIndex;
          this.save.save();
        } else this.status = 'Nenhuma faixa encontrada';
      } catch (error) {
        this.tracks = [];
        this.status = 'Não foi possível carregar a playlist';
        console.warn('Falha ao carregar playlist de música:', error);
      }
      this.notify();
      return this.tracks;
    })();
    return this.loadPromise;
  }

  notify() { this.onChange?.(this); }

  get selectedTrack() { return this.tracks[this.currentIndex] || null; }
  get modeLabel() { return this.mode === 'sequence' ? 'Em sequência (Ordem)' : 'Repetir faixa atual (Loop único)'; }

  async _getBuffer(index, ctx) {
    if (this.buffers.has(index)) return this.buffers.get(index);
    const track = this.tracks[index];
    if (!track) throw new Error('Faixa inválida');
    const response = await fetch(track.src);
    if (!response.ok) throw new Error(`Falha ao carregar ${track.title || track.src}: HTTP ${response.status}`);
    const encoded = await response.arrayBuffer();
    const buffer = await ctx.decodeAudioData(encoded);
    this.buffers.set(index, buffer);
    // Mantém no cache somente a faixa atual e a próxima; as fontes já agendadas retêm seus buffers.
    const keep = new Set([this.currentIndex, index, this.nextIndex]);
    for (const key of this.buffers.keys()) if (!keep.has(key)) this.buffers.delete(key);
    while (this.buffers.size > 3) this.buffers.delete(this.buffers.keys().next().value);
    return buffer;
  }

  async play() {
    this.audio.resume();
    await this.load();
    if (!this.tracks.length) { this.status = 'Playlist vazia'; this.notify(); return false; }
    if (this.playing) return true;
    const ctx = this.audio.ctx;
    if (!ctx || !this.audio.master) { this.status = 'Web Audio indisponível neste navegador'; this.notify(); return false; }
    if (ctx.state === 'suspended') await ctx.resume();
    this.generation++;
    this.playing = true;
    this.save.data.settings.musicEnabled = true;
    this.save.data.settings.musicTrack = this.currentIndex;
    this.save.save();
    this.nextIndex = this.currentIndex;
    this.nextStart = ctx.currentTime + 0.12;
    this.nextFadeIn = 0.45;
    this.status = `Preparando: ${this.selectedTrack?.title || 'música'}`;
    this.scheduler = window.setInterval(() => this._scheduleAhead(), 800);
    this.notify();
    await this._scheduleAhead();
    return true;
  }

  async _scheduleAhead() {
    if (!this.playing || this.scheduling) return;
    const ctx = this.audio.ctx;
    if (!ctx || !this.audio.master) return;
    this.scheduling = true;
    const generation = this.generation;
    try {
      while (this.playing && generation === this.generation && this.nextStart < ctx.currentTime + SCHEDULE_AHEAD_SECONDS) {
        const index = this.nextIndex;
        const buffer = await this._getBuffer(index, ctx);
        if (!this.playing || generation !== this.generation) break;
        const startAt = Math.max(this.nextStart, ctx.currentTime + 0.04);
        const overlap = Math.min(CROSSFADE_SECONDS, Math.max(0.2, buffer.duration * 0.08));
        const fadeIn = Math.min(this.nextFadeIn, Math.max(0.18, buffer.duration * 0.12));
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        source.connect(gain);
        gain.connect(this.audio.musicBus || this.audio.master);
        const endAt = startAt + buffer.duration;
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.linearRampToValueAtTime(MUSIC_GAIN, startAt + fadeIn);
        const fadeOutAt = Math.max(startAt + fadeIn, endAt - overlap);
        gain.gain.setValueAtTime(MUSIC_GAIN, fadeOutAt);
        gain.gain.linearRampToValueAtTime(0.0001, endAt);
        const record = { source, gain };
        this.sources.add(record);
        source.onended = () => this.sources.delete(record);
        source.start(startAt);
        source.stop(endAt + 0.03);

        const nextStart = endAt - overlap;
        const nextIndex = this.mode === 'single' ? index : (index + 1) % this.tracks.length;
        this._queueCurrentTrack(index, startAt, generation);
        this.nextStart = nextStart;
        this.nextIndex = nextIndex;
        this.nextFadeIn = overlap;
      }
    } catch (error) {
      if (generation === this.generation) {
        this.status = 'Falha na reprodução da faixa';
        console.error('Falha ao reproduzir música:', error);
        this.stop({ persist: true });
        this.notify();
      }
    } finally {
      this.scheduling = false;
    }
  }

  _queueCurrentTrack(index, startAt, generation) {
    const ctx = this.audio.ctx;
    const delay = Math.max(0, (startAt - ctx.currentTime) * 1000);
    const timer = window.setTimeout(() => {
      this.uiTimers.delete(timer);
      if (!this.playing || generation !== this.generation) return;
      this.currentIndex = index;
      this.save.data.settings.musicTrack = index;
      this.save.save();
      this.status = `Tocando: ${this.tracks[index]?.title || 'faixa'}`;
      this.notify();
    }, delay);
    this.uiTimers.add(timer);
  }

  _haltSources() {
    this.generation++;
    this.playing = false;
    if (this.scheduler !== null) window.clearInterval(this.scheduler);
    this.scheduler = null;
    for (const timer of this.uiTimers) window.clearTimeout(timer);
    this.uiTimers.clear();
    const ctx = this.audio.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const { source, gain } of this.sources) {
      try {
        if (typeof gain.gain.cancelAndHoldAtTime === 'function') gain.gain.cancelAndHoldAtTime(now);
        else { gain.gain.cancelScheduledValues(now); gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now); }
        gain.gain.linearRampToValueAtTime(0.0001, now + 0.16);
        source.stop(now + 0.18);
      } catch { /* fonte já encerrada */ }
    }
    this.sources.clear();
  }

  pause() {
    this._haltSources();
    this.save.data.settings.musicEnabled = false;
    this.save.save();
    this.status = 'Música pausada';
    this.notify();
  }

  stop({ persist = false } = {}) {
    this._haltSources();
    if (persist) this.save.data.settings.musicEnabled = false;
  }

  async _restart() {
    const enabled = this.save.data.settings.musicEnabled !== false;
    this._haltSources();
    if (enabled) await this.play();
  }

  async selectTrack(index) {
    if (!this.tracks.length) await this.load();
    const next = clampIndex(index, this.tracks.length);
    if (next === this.currentIndex) return;
    this.currentIndex = next;
    this.nextIndex = next;
    this.save.data.settings.musicTrack = next;
    this.save.save();
    this.status = `Selecionada: ${this.selectedTrack?.title || 'faixa'}`;
    this.notify();
    if (this.playing) await this._restart();
  }

  async stepTrack(direction) {
    if (!this.tracks.length) await this.load();
    if (!this.tracks.length) return;
    await this.selectTrack((this.currentIndex + direction + this.tracks.length) % this.tracks.length);
  }

  async setMode(mode) {
    const next = mode === 'sequence' ? 'sequence' : 'single';
    if (next === this.mode) return;
    this.mode = next;
    this.save.data.settings.musicMode = next;
    this.save.save();
    this.status = this.modeLabel;
    this.notify();
    if (this.playing) await this._restart();
  }

  async toggle() { return this.playing ? (this.pause(), false) : this.play(); }

  async startForGameplay() {
    if (this.save.data.settings.musicEnabled === false) return false;
    return this.play();
  }
}
