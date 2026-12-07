const KEY = 'rebundacia_save_v1';

const defaults = () => ({
  version: 1,
  settings: { volume: 0.5, sfxVolume: 0.5, musicVolume: 0.55, muted: false, deviceMode: 'auto', controlMode: 'keyboard', musicTrack: 0, musicMode: 'single', musicEnabled: true },
  stats: { runs: 0, bestTime: 0, bestLevel: 0, bestKills: 0, totalKills: 0 },
  bits: 0,
});

function merge(base, over) {
  for (const k of Object.keys(over || {})) {
    if (over[k] && typeof over[k] === 'object' && !Array.isArray(over[k]) && base[k] && typeof base[k] === 'object') merge(base[k], over[k]);
    else base[k] = over[k];
  }
  return base;
}

export const SaveSystem = {
  data: defaults(),
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      this.data = raw ? merge(defaults(), JSON.parse(raw)) : defaults();
      if (this.data.settings.sfxVolume == null) this.data.settings.sfxVolume = this.data.settings.volume ?? 0.5;
      if (this.data.settings.musicVolume == null) this.data.settings.musicVolume = 0.55;
      if (!raw || !['auto', 'desktop', 'mobile'].includes(this.data.settings.deviceMode)) {
        this.data.settings.deviceMode = 'auto';
        this.save();
      }
    } catch { this.data = defaults(); }
    return this.data;
  },
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* quota/privado */ } },
  reset() { this.data = defaults(); this.save(); },
  exportJSON() { return JSON.stringify(this.data); },
  importJSON(str) {
    try {
      const o = JSON.parse(str);
      if (!o || typeof o !== 'object') return false;
      this.data = merge(defaults(), o); this.save(); return true;
    } catch { return false; }
  },
};
