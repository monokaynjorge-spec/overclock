import { DEFAULT_UNLOCKED_ITEMS, PROFILE_DEFAULTS } from '../data/customItems.js';

const TOKEN_KEY = 'rebundacia_auth_token_v1';
const SESSION_ID_KEY = 'rebundacia_live_session_v1';
const PENDING_COIN_CLAIM_KEY = 'rebundacia_pending_coin_claim_v1';
const PENDING_PLAYTIME_CLAIMS_KEY = 'rebundacia_pending_playtime_claims_v1';
const configuredServer = String(import.meta.env.VITE_SERVER_URL || '').trim().replace(/\/+$/, '');
const localHost = typeof window !== 'undefined' && /^(?:localhost|127\.0\.0\.1|::1|172\.22\.50\.\d+)$/.test(window.location.hostname);
const localServer = localHost && window.location.port !== '3001' ? `${window.location.protocol}//${window.location.hostname}:3001` : '';
const SERVER_BASE = configuredServer || localServer;
const apiUrl = (path) => `${SERVER_BASE}${path}`;
const readToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const writeToken = (value) => { try { if (value) localStorage.setItem(TOKEN_KEY, value); else localStorage.removeItem(TOKEN_KEY); } catch {} };
const liveSessionId = () => {
  try {
    let value = localStorage.getItem(SESSION_ID_KEY);
    if (!value) { value = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`; localStorage.setItem(SESSION_ID_KEY, value); }
    return value;
  } catch { return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`; }
};
const readPendingCoinClaim = () => { try { const raw = localStorage.getItem(PENDING_COIN_CLAIM_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; } };
const writePendingCoinClaim = (value) => { try { if (value) localStorage.setItem(PENDING_COIN_CLAIM_KEY, JSON.stringify(value)); else localStorage.removeItem(PENDING_COIN_CLAIM_KEY); } catch {} };
const readPendingPlaytimeClaims = () => {
  try {
    const raw = localStorage.getItem(PENDING_PLAYTIME_CLAIMS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((claim) => claim && claim.playerId && claim.runToken) : [];
  } catch { return []; }
};
const writePendingPlaytimeClaims = (claims) => {
  try {
    if (claims?.length) localStorage.setItem(PENDING_PLAYTIME_CLAIMS_KEY, JSON.stringify(claims.slice(-50)));
    else localStorage.removeItem(PENDING_PLAYTIME_CLAIMS_KEY);
  } catch {}
};
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const formatTime = (seconds) => `${String(Math.floor(Math.max(0, Number(seconds) || 0) / 60)).padStart(2, '0')}:${String(Math.floor(Math.max(0, Number(seconds) || 0) % 60)).padStart(2, '0')}`;
const characterName = (value) => String(value ?? '').toUpperCase() === 'O DIRETOR' ? 'ALEJANDRO' : String(value ?? '').toUpperCase();
/** Tempo acumulado no formato "3h 42min" / "42min 07s". */
export function formatPlaytime(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600), minutes = Math.floor((total % 3600) / 60), secs = total % 60;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}min`;
  if (minutes > 0) return `${minutes}min ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

function normalizePlayer(player = {}) {
  return {
    ...player,
    coins: Math.max(0, Math.floor(Number(player.coins) || 0)),
    totalPlaytimeSeconds: Math.max(0, Math.floor(Number(player.totalPlaytimeSeconds) || 0)),
    unlocked_items: Array.isArray(player.unlocked_items) ? player.unlocked_items : [...DEFAULT_UNLOCKED_ITEMS],
    profiles: player.profiles && typeof player.profiles === 'object' ? player.profiles : { ...PROFILE_DEFAULTS },
  };
}

async function parseResponse(response) {
  let value = {};
  try { value = await response.json(); } catch {}
  return { response, value };
}

export const NetworkProfile = {
  token: '', player: null, online: false, ranking: [], playtimeRanking: [], runToken: '',
  get username() { return this.player?.username || ''; },
  get authenticated() { return Boolean(this.token && this.player); },
  get isBetaTester() { return Boolean(this.player?.isBetaTester); },
  get coins() { return this.player?.coins || 0; },
  get totalPlaytimeSeconds() { return Math.max(0, Math.floor(Number(this.player?.totalPlaytimeSeconds) || 0)); },
  get unlockedItems() { return this.player?.unlocked_items || [...DEFAULT_UNLOCKED_ITEMS]; },
  get profile1() { return this.player?.profiles?.profile1 || { ...PROFILE_DEFAULTS.profile1 }; },
  authHeaders() { return this.token ? { Authorization: `Bearer ${this.token}` } : {}; },
  _setPlayer(player) {
    const next = normalizePlayer(player);
    if (this.player?.id === next.id) next.totalPlaytimeSeconds = Math.max(this.totalPlaytimeSeconds, next.totalPlaytimeSeconds);
    this.player = next; this.online = true; return this.player;
  },
  async refreshPlayer() {
    if (!this.token) return false;
    try {
      const response = await fetch(apiUrl('/api/auth/me'), { headers: this.authHeaders(), cache: 'no-store' });
      const { value } = await parseResponse(response);
      if (!response.ok || !value.player) throw new Error('session_invalid');
      this._setPlayer(value.player);
      return true;
    } catch { return false; }
  },
  async restoreSession() {
    this.token = readToken();
    if (!this.token) return false;
    if (!(await this.refreshPlayer())) { this.logout(); return false; }
    await this.flushPendingPlaytimeClaims();
    await this.flushPendingCoinClaim();
    await this.loadRanking();
    await this.loadPlaytimeRanking();
    return true;
  },
  async authenticate(mode, username, password) {
    const cleanUsername = String(username || '').trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(cleanUsername)) return { ok: false, message: 'O username precisa ter de 3 a 16 caracteres: letras, números ou _.' };
    if (String(password || '').length < 8) return { ok: false, message: 'A senha precisa ter pelo menos 8 caracteres.' };
    try {
      const response = await fetch(apiUrl(`/api/auth/${mode}`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: cleanUsername, password }) });
      const { value } = await parseResponse(response);
      if (!response.ok) return { ok: false, message: value.message || 'Não foi possível autenticar.' };
      this.token = value.token; this._setPlayer(value.player); writeToken(this.token); await this.flushPendingPlaytimeClaims(); await this.flushPendingCoinClaim(); await this.loadRanking(); await this.loadPlaytimeRanking(); return { ...value, player: this.player };
    } catch { return { ok: false, message: 'Servidor indisponível. Tente novamente em instantes.' }; }
  },
  logout() { this.token = ''; this.player = null; this.online = false; this.ranking = []; this.playtimeRanking = []; this.runToken = ''; writeToken(''); },
  async loadRanking() {
    try { const response = await fetch(apiUrl('/api/ranking'), { cache: 'no-store' }); const { value } = await parseResponse(response); this.ranking = value.ranking || []; return this.ranking; }
    catch { this.ranking = []; return this.ranking; }
  },
  async loadPlaytimeRanking() {
    try { const response = await fetch(apiUrl('/api/ranking/playtime'), { cache: 'no-store' }); const { value } = await parseResponse(response); this.playtimeRanking = value.playtime || []; return this.playtimeRanking; }
    catch { this.playtimeRanking = []; return this.playtimeRanking; }
  },
  async startRun() {
    if (!this.authenticated && !(await this.restoreSession())) return { ok: false, skipped: true };
    await this.flushPendingPlaytimeClaims();
    await this.flushPendingCoinClaim();
    await this.refreshPlayer();
    this.runToken = '';
    try {
      const response = await fetch(apiUrl('/api/economy/start-run'), { method: 'POST', headers: { ...this.authHeaders() } });
      const { value } = await parseResponse(response);
      if (value.player) this._setPlayer(value.player);
      if (!response.ok || !value.runToken) return { ok: false, rejected: response.status === 401 || response.status === 403, message: value.message || 'Moedas da run não sincronizadas.' };
      if (!value.coinRunEnabled) { this.runToken = ''; return { ok: false, skipped: true, coinRunEnabled: false, startedAt: value.startedAt }; }
      this.runToken = value.runToken;
      return { ok: true, coinRunEnabled: true, startedAt: value.startedAt };
    } catch { return { ok: false, skipped: true }; }
  },
  async sendHeartbeat(snapshot = {}) {
    if (!this.authenticated) return { ok: false, skipped: true };
    try {
      const response = await fetch(apiUrl('/api/session/heartbeat'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...this.authHeaders() },
        body: JSON.stringify({ ...snapshot, sessionId: liveSessionId() }),
      });
      const { value } = await parseResponse(response);
      return { ...value, ok: response.ok && value.ok };
    } catch { return { ok: false, skipped: true }; }
  },
  async adminRequest(path, method = 'GET', payload = undefined) {
    if (this.player?.role !== 'admin' || !this.authenticated) return { ok: false, message: 'Apenas Admin pode acessar este painel.' };
    try {
      const response = await fetch(apiUrl(path), {
        method, headers: { ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }), ...this.authHeaders() },
        ...(payload === undefined ? {} : { body: JSON.stringify(payload) }), cache: 'no-store',
      });
      const { value } = await parseResponse(response);
      return { ...value, ok: response.ok && value.ok, message: value.message || (response.ok ? '' : 'A ação administrativa falhou.') };
    } catch { return { ok: false, message: 'Não foi possível conectar ao servidor.' }; }
  },
  async adminOverview() {
    const paths = ['/api/admin/online', '/api/admin/players', '/api/admin/rankings', '/api/admin/playtime'];
    const values = await Promise.all(paths.map((path) => this.adminRequest(path)));
    const failure = values.find((value) => !value.ok);
    return failure ? { ok: false, message: failure.message } : {
      ok: true, online: values[0].online || [], players: values[1].players || [], rankings: values[2].rankings || [], playtime: values[3].playtime || [],
    };
  },
  async adminOnline() { return this.adminRequest('/api/admin/online'); },
  async adminUpdatePlayer(id, payload) { return this.adminRequest(`/api/admin/players/${encodeURIComponent(id)}`, 'PATCH', payload); },
  async adminCoins(id, operation, amount) { return this.adminRequest(`/api/admin/players/${encodeURIComponent(id)}/coins`, 'POST', { operation, amount }); },
  async adminUpdateRanking(id, payload) { return this.adminRequest(`/api/admin/rankings/${encodeURIComponent(id)}`, 'PATCH', payload); },
  async adminDeleteRanking(id) { return this.adminRequest(`/api/admin/rankings/${encodeURIComponent(id)}`, 'DELETE'); },
  async adminUpdatePlaytime(id, payload) { return this.adminRequest(`/api/admin/playtime/${encodeURIComponent(id)}`, 'PATCH', payload); },
  async adminDeletePlaytime(id) { return this.adminRequest(`/api/admin/playtime/${encodeURIComponent(id)}`, 'DELETE'); },
  async adminWipeRankings() { return this.adminRequest('/api/admin/rankings/wipe', 'POST', {}); },
  async claimRunCoins({ coins, elapsedSeconds, kills }) {
    if (!this.authenticated || !this.runToken) return { ok: false, skipped: true, applied: 0 };
    const claim = { playerId: this.player?.id || '', runToken: this.runToken, coins: Math.max(0, Math.floor(Number(coins) || 0)), elapsedSeconds: Math.max(0, Math.floor(Number(elapsedSeconds) || 0)), kills: Math.max(0, Math.floor(Number(kills) || 0)) };
    writePendingCoinClaim(claim);
    try {
      const response = await fetch(apiUrl('/api/economy/claim-coins'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...this.authHeaders() },
        body: JSON.stringify(claim),
      });
      const { value } = await parseResponse(response);
      if (!response.ok) return { ok: false, retryable: response.status >= 500, message: value.message || 'As moedas desta run não foram aceitas.' };
      if (value.player) this._setPlayer(value.player);
      writePendingCoinClaim(null);
      this.runToken = '';
      return { ...value, ok: true };
    } catch { return { ok: false, skipped: true }; }
  },
  async flushPendingCoinClaim() {
    const pending = readPendingCoinClaim();
    if (!pending || !this.authenticated || pending.playerId !== this.player?.id) return { ok: true, skipped: true };
    const previousRunToken = this.runToken;
    this.runToken = pending.runToken;
    const result = await this.claimRunCoins(pending);
    if (!result.ok && result.retryable === false) writePendingCoinClaim(pending);
    this.runToken = previousRunToken;
    return result;
  },
  async _submitPlaytimeClaim(claim) {
    if (!this.authenticated || claim.playerId !== this.player?.id) return { ok: false, skipped: true };
    try {
      const response = await fetch(apiUrl('/api/playtime/claim'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...this.authHeaders() },
        body: JSON.stringify({ runToken: claim.runToken, elapsedSeconds: claim.elapsedSeconds }),
      });
      const { value } = await parseResponse(response);
      if (!response.ok) return { ok: false, retryable: response.status >= 500, message: value.message || 'O tempo desta run não foi sincronizado.' };
      if (value.player) this._setPlayer(value.player);
      writePendingPlaytimeClaims(readPendingPlaytimeClaims().filter((pending) => pending.runToken !== claim.runToken));
      return { ...value, ok: true };
    } catch { return { ok: false, skipped: true }; }
  },
  async claimRunPlaytime({ elapsedSeconds }) {
    if (!this.authenticated || !this.runToken) return { ok: false, skipped: true };
    const claim = {
      playerId: this.player?.id || '', runToken: this.runToken,
      elapsedSeconds: Math.min(21600, Math.max(0, Math.floor(Number(elapsedSeconds) || 0))),
    };
    const pending = readPendingPlaytimeClaims().filter((item) => item.runToken !== claim.runToken);
    pending.push(claim); writePendingPlaytimeClaims(pending);
    return this._submitPlaytimeClaim(claim);
  },
  async flushPendingPlaytimeClaims() {
    if (!this.authenticated) return { ok: true, skipped: true };
    for (const claim of readPendingPlaytimeClaims()) {
      if (claim.playerId === this.player?.id) await this._submitPlaytimeClaim(claim);
    }
    return { ok: true };
  },
  async buyItem(itemId) {
    if (!this.authenticated) return { ok: false, message: 'Faça login para comprar na loja.' };
    try {
      const response = await fetch(apiUrl('/api/store/buy'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...this.authHeaders() }, body: JSON.stringify({ itemId }),
      });
      const { value } = await parseResponse(response);
      if (value.player) this._setPlayer(value.player);
      return { ...value, ok: response.ok && value.ok };
    } catch { return { ok: false, message: 'Loja indisponível no momento.' }; }
  },
  async saveProfile(config, slot = 'profile1') {
    if (!this.authenticated || !this.isBetaTester) return { ok: false, message: 'O Profile 1 está disponível apenas no modo BETA.' };
    try {
      const response = await fetch(apiUrl('/api/player/profile'), {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...this.authHeaders() }, body: JSON.stringify({ slot, config }),
      });
      const { value } = await parseResponse(response);
      if (value.player) this._setPlayer(value.player);
      return { ...value, ok: response.ok && value.ok };
    } catch { return { ok: false, message: 'Não foi possível salvar o visual.' }; }
  },
  async submitScore(result) {
    if (!this.authenticated) await this.restoreSession();
    if (!this.authenticated) return { ok: false, skipped: true, message: 'Faça login para publicar no ranking.' };
    const score = Math.max(0, Math.floor(Number(result.score) || 0));
    const timeSeconds = Math.max(0, Math.floor(Number(result.timeSeconds ?? result.time) || 0));
    try {
      const response = await fetch(apiUrl('/api/score'), { method: 'POST', headers: { 'Content-Type': 'application/json', ...this.authHeaders() }, body: JSON.stringify({ ...result, score, timeSeconds }) });
      const { value } = await parseResponse(response); if (value.ranking) this.ranking = value.ranking; return { ...value, ok: response.ok && value.ok };
    } catch { return { ok: false, skipped: true }; }
  },
  rankingHtml() {
    if (!this.ranking.length) return '<p class="ranking-empty">Nenhuma pontuação online registrada ainda.</p>';
    return `<div class="ranking-table"><div class="ranking-row ranking-head"><span>#</span><span>Jogador</span><span>Pontos</span><span>Personagem</span><span>Cenário</span><span>Tempo</span><span>Wave</span></div>${this.ranking.slice(0, 10).map((r, i) => { const run = r.lastRun || r; const time = run.time ?? run.time_seconds; return `<div class="ranking-row"><span>${i + 1}</span><strong>${esc(r.nickname || r.player_name)}</strong><b>${Number(r.score || 0).toLocaleString('pt-BR')}</b><span class="character-name">${esc(characterName(r.character || run.character))}</span><span>${esc(run.scenario || '—')}</span><span>${formatTime(time)}</span><span>Wave ${Math.max(1, Math.floor(Number(run.wave) || 1))}</span></div>`; }).join('')}</div>`;
  },
  playtimeRankingHtml() {
    if (!this.playtimeRanking.length) return '<p class="ranking-empty">Nenhum tempo jogado registrado ainda.</p>';
    return `<div class="ranking-table playtime"><div class="ranking-row ranking-head playtime"><span>#</span><span>Jogador</span><span>Tempo total jogado</span></div>${this.playtimeRanking.slice(0, 10).map((r, i) => `<div class="ranking-row playtime"><span>${i + 1}</span><strong>${esc(r.username)}</strong><b>${formatPlaytime(r.totalPlaytimeSeconds)}</b></div>`).join('')}</div>`;
  },
};
