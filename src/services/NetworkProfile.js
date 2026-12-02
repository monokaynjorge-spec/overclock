const PROFILE_KEY = 'rebundacia_network_profile_v1';
const LAN_IP = /^172\.22\.50\.(?:[1-9]|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])$/;
const LOOPBACK_IP = /^(?:127\.0\.0\.1|::1)$/;
const configuredServer = String(import.meta.env.VITE_SERVER_URL || '').trim().replace(/\/+$/, '');
const localHost = typeof window !== 'undefined' && /^(?:localhost|127\.0\.0\.1|::1|172\.22\.50\.\d+)$/.test(window.location.hostname);
const localServer = localHost && window.location.port !== '3001'
  ? `${window.location.protocol}//${window.location.hostname}:3001`
  : '';
const SERVER_BASE = configuredServer || localServer;
const apiUrl = (path) => `${SERVER_BASE}${path}`;

const readLocal = () => { try { return JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}'); } catch { return {}; } };
const writeLocal = (value) => { try { localStorage.setItem(PROFILE_KEY, JSON.stringify(value)); } catch {} };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const formatTime = (seconds) => `${String(Math.floor(Math.max(0, Number(seconds) || 0) / 60)).padStart(2, '0')}:${String(Math.floor(Math.max(0, Number(seconds) || 0) % 60)).padStart(2, '0')}`;
const characterName = (value) => String(value ?? '').toUpperCase() === 'O DIRETOR' ? 'ALEJANDRO' : String(value ?? '').toUpperCase();

export const NetworkProfile = {
  ip: '', nickname: '', lan: false, host: false, online: false, ranking: [],
  async refresh() {
    try {
      const response = await fetch(apiUrl('/api/profile'), { cache: 'no-store' });
      const value = await response.json();
      this.ip = value.ip || ''; this.host = LOOPBACK_IP.test(this.ip); this.lan = Boolean(value.lan || LAN_IP.test(this.ip)); this.online = true;
      this.nickname = value.nickname || readLocal().nickname || '';
      if (this.nickname) writeLocal({ nickname: this.nickname });
      await this.loadRanking(); return value;
    } catch {
      const local = readLocal(); this.nickname = local.nickname || ''; this.ip = 'backend indisponível'; this.online = false; this.host = false; this.lan = false; return null;
    }
  },
  async register(nickname) {
    const nick = String(nickname || '').trim().replace(/\s+/g, ' ');
    if (!/^[\p{L}\p{N}_ -]{2,18}$/u.test(nick)) return { ok: false, message: 'Use de 2 a 18 caracteres: letras, números, espaço, hífen ou sublinhado.' };
    try {
      const response = await fetch(apiUrl('/api/profile'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: nick }) });
      const value = await response.json(); if (!response.ok) return { ok: false, message: value.message || 'Não foi possível cadastrar o nickname.' };
      this.nickname = value.nickname; this.ip = value.ip; this.host = LOOPBACK_IP.test(this.ip); this.lan = Boolean(value.lan || LAN_IP.test(this.ip)); this.online = true; writeLocal({ nickname: this.nickname }); return value;
    } catch {
      this.nickname = nick; writeLocal({ nickname: nick });
      return { ok: false, local: true, nickname: nick, ip: this.ip || 'local', message: 'Nickname salvo neste navegador, mas o backend está indisponível e não pode publicar no ranking.' };
    }
  },
  async loadRanking() {
    try { const response = await fetch(apiUrl('/api/ranking'), { cache: 'no-store' }); const value = await response.json(); this.ranking = value.ranking || []; return this.ranking; } catch { this.ranking = []; return this.ranking; }
  },
  async submitScore(result) {
    // O menu abre sem bloquear a tela enquanto o perfil é carregado; se a run
    // terminar muito rápido, aguarda essa busca para não descartar o resultado.
    if (!this.online || !this.nickname) await this.refresh();
    if (!this.online || (!this.lan && !this.host) || !this.nickname) return { ok: false, skipped: true };
    const score = Math.max(0, Math.floor(Number(result.score) || 0));
    try {
      const response = await fetch(apiUrl('/api/score'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...result, score, nickname: this.nickname }) });
      const value = await response.json(); if (value.ranking) this.ranking = value.ranking; return { ...value, ok: response.ok && value.ok };
    } catch { return { ok: false, skipped: true }; }
  },
  rankingHtml() {
    if (!this.ranking.length) return '<p class="ranking-empty">Nenhuma pontuação online registrada ainda.</p>';
    return `<div class="ranking-table"><div class="ranking-row ranking-head"><span>#</span><span>Nickname</span><span>IP</span><span>Pontos</span><span>Personagem</span><span>Cenário</span><span>Tempo (última run)</span><span>Wave</span></div>${this.ranking.slice(0, 10).map((r, i) => { const run = r.lastRun || r; return `<div class="ranking-row"><span>${i + 1}</span><strong>${esc(r.nickname)}</strong><span>${esc(r.ip)}</span><b>${Number(r.score || 0).toLocaleString('pt-BR')}</b><span class="character-name">${esc(characterName(r.character || run.character))}</span><span>${esc(run.scenario || '—')}</span><span>${formatTime(run.time)}</span><span>Wave ${Math.max(1, Math.floor(Number(run.wave) || 1))}</span></div>`; }).join('')}</div>`;
  },
};
