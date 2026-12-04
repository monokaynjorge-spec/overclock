const TOKEN_KEY = 'rebundacia_auth_token_v1';
const configuredServer = String(import.meta.env.VITE_SERVER_URL || '').trim().replace(/\/+$/, '');
const localHost = typeof window !== 'undefined' && /^(?:localhost|127\.0\.0\.1|::1|172\.22\.50\.\d+)$/.test(window.location.hostname);
const localServer = localHost && window.location.port !== '3001' ? `${window.location.protocol}//${window.location.hostname}:3001` : '';
const SERVER_BASE = configuredServer || localServer;
const apiUrl = (path) => `${SERVER_BASE}${path}`;
const readToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const writeToken = (value) => { try { if (value) localStorage.setItem(TOKEN_KEY, value); else localStorage.removeItem(TOKEN_KEY); } catch {} };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const formatTime = (seconds) => `${String(Math.floor(Math.max(0, Number(seconds) || 0) / 60)).padStart(2, '0')}:${String(Math.floor(Math.max(0, Number(seconds) || 0) % 60)).padStart(2, '0')}`;
const characterName = (value) => String(value ?? '').toUpperCase() === 'O DIRETOR' ? 'ALEJANDRO' : String(value ?? '').toUpperCase();

export const NetworkProfile = {
  token: '', player: null, online: false, ranking: [],
  get username() { return this.player?.username || ''; },
  get authenticated() { return Boolean(this.token && this.player); },
  authHeaders() { return this.token ? { Authorization: `Bearer ${this.token}` } : {}; },
  async restoreSession() {
    this.token = readToken();
    if (!this.token) return false;
    try {
      const response = await fetch(apiUrl('/api/auth/me'), { headers: this.authHeaders(), cache: 'no-store' });
      const value = await response.json();
      if (!response.ok || !value.player) throw new Error('session_invalid');
      this.player = value.player; this.online = true; await this.loadRanking(); return true;
    } catch { this.logout(); return false; }
  },
  async authenticate(mode, username, password) {
    const cleanUsername = String(username || '').trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(cleanUsername)) return { ok: false, message: 'O username precisa ter de 3 a 16 caracteres: letras, números ou _.' };
    if (String(password || '').length < 8) return { ok: false, message: 'A senha precisa ter pelo menos 8 caracteres.' };
    try {
      const response = await fetch(apiUrl(`/api/auth/${mode}`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: cleanUsername, password }) });
      const value = await response.json();
      if (!response.ok) return { ok: false, message: value.message || 'Não foi possível autenticar.' };
      this.token = value.token; this.player = value.player; this.online = true; writeToken(this.token); await this.loadRanking(); return value;
    } catch { return { ok: false, message: 'Servidor indisponível. Tente novamente em instantes.' }; }
  },
  logout() { this.token = ''; this.player = null; this.online = false; this.ranking = []; writeToken(''); },
  async loadRanking() {
    try { const response = await fetch(apiUrl('/api/ranking'), { cache: 'no-store' }); const value = await response.json(); this.ranking = value.ranking || []; return this.ranking; } catch { this.ranking = []; return this.ranking; }
  },
  async submitScore(result) {
    if (!this.authenticated) await this.restoreSession();
    if (!this.authenticated) return { ok: false, skipped: true, message: 'Faça login para publicar no ranking.' };
    const score = Math.max(0, Math.floor(Number(result.score) || 0));
    try {
      const response = await fetch(apiUrl('/api/score'), { method: 'POST', headers: { 'Content-Type': 'application/json', ...this.authHeaders() }, body: JSON.stringify({ ...result, score }) });
      const value = await response.json(); if (value.ranking) this.ranking = value.ranking; return { ...value, ok: response.ok && value.ok };
    } catch { return { ok: false, skipped: true }; }
  },
  rankingHtml() {
    if (!this.ranking.length) return '<p class="ranking-empty">Nenhuma pontuação online registrada ainda.</p>';
    return `<div class="ranking-table"><div class="ranking-row ranking-head"><span>#</span><span>Jogador</span><span>Pontos</span><span>Personagem</span><span>Cenário</span><span>Tempo</span><span>Wave</span></div>${this.ranking.slice(0, 10).map((r, i) => { const run = r.lastRun || r; return `<div class="ranking-row"><span>${i + 1}</span><strong>${esc(r.nickname || r.player_name)}</strong><b>${Number(r.score || 0).toLocaleString('pt-BR')}</b><span class="character-name">${esc(characterName(r.character || run.character))}</span><span>${esc(run.scenario || '—')}</span><span>${formatTime(run.time)}</span><span>Wave ${Math.max(1, Math.floor(Number(run.wave) || 1))}</span></div>`; }).join('')}</div>`;
  },
};
