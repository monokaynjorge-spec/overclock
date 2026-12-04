import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import { ALL_CUSTOM_ITEM_IDS, BODY_TYPES, DEFAULT_UNLOCKED_ITEMS, PRIMARY_WEAPON_IDS, PROFILE_DEFAULTS, STORE_ITEM_BY_ID } from './src/data/customItems.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || '0.0.0.0';
const CLIENT_URL = process.env.CLIENT_URL || '*';
const SUPABASE_URL = String(process.env.SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const PATCH_VERSION = String(process.env.PATCH || '0.1.1').trim();
const MAX_RANKING = 100;
const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const PASSWORD_MIN = 8;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios no backend.');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const jsonHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': CLIENT_URL,
  'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
};
const json = (res, status, body) => { res.writeHead(status, jsonHeaders); res.end(JSON.stringify(body)); };
const errorResponse = (res, status, error, message) => json(res, status, { ok: false, error, message });

const usernameLower = (value) => String(value ?? '').trim().toLowerCase();
const validUsername = (value) => USERNAME_RE.test(String(value ?? '').trim());
const validPassword = (value) => typeof value === 'string' && value.length >= PASSWORD_MIN;
const normalizedIp = (value) => {
  let candidate = String(value ?? '').trim().replace(/^"|"$/g, '');
  if (candidate.toLowerCase().startsWith('::ffff:')) candidate = candidate.slice(7);
  return isIP(candidate) ? candidate : null;
};
function clientIp(req) {
  for (const candidate of String(req.headers['x-forwarded-for'] || '').split(',')) {
    const ip = normalizedIp(candidate);
    if (ip) return ip;
  }
  return normalizedIp(req.headers['x-real-ip']) || normalizedIp(req.socket?.remoteAddress);
}
const hashPassword = (password) => {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
};
const verifyPassword = (password, stored) => {
  try {
    const [salt, expectedHex] = String(stored).split(':');
    const actual = scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return expected.length === actual.length && timingSafeEqual(actual, expected);
  } catch { return false; }
};
const secret = () => SUPABASE_SERVICE_ROLE_KEY;
const sign = (value) => createHmac('sha256', secret()).update(value).digest('base64url');
const createToken = (player) => {
  const payload = Buffer.from(JSON.stringify({ sub: player.id, username: player.username, exp: Date.now() + 1000 * 60 * 60 * 24 * 30 })).toString('base64url');
  return `${payload}.${sign(payload)}`;
};
const createRunToken = (player) => {
  const startedAt = Date.now();
  const value = { sub: player.id, runId: randomBytes(18).toString('base64url'), startedAt, exp: startedAt + 1000 * 60 * 60 * 6 };
  const payload = Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${payload}.${sign(payload)}`;
};
const parseToken = (token) => {
  try {
    const [payload, signature] = String(token || '').split('.');
    if (!payload || !signature) return null;
    const expected = Buffer.from(sign(payload));
    const actual = Buffer.from(signature);
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return value.exp > Date.now() ? value : null;
  } catch { return null; }
};
const bearer = (req) => String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i)?.[1] || '';
const PLAYER_FIELDS = 'id, username, role, is_blocked, coins, unlocked_items, profiles, total_playtime_seconds';
function presentPlayer(row) {
  const isBetaTester = usernameLower(row.username) === 'jorgekayaki';
  const unlocked = Array.isArray(row.unlocked_items) ? row.unlocked_items : [...DEFAULT_UNLOCKED_ITEMS];
  return {
    id: row.id,
    username: row.username,
    role: ['player', 'moderator', 'admin'].includes(row.role) ? row.role : 'player',
    isBetaTester,
    // Saldo real de qualquer jogador autenticado; contas comuns não são mais zeradas.
    coins: row.coins == null ? (isBetaTester ? 500 : 0) : Math.max(0, Math.floor(Number(row.coins) || 0)),
    // Inventário real de todos: a Grocery Store é aberta para qualquer conta autenticada.
    unlocked_items: [...new Set([...unlocked, ...DEFAULT_UNLOCKED_ITEMS])],
    profiles: row.profiles && typeof row.profiles === 'object' && !Array.isArray(row.profiles)
      ? row.profiles : structuredClone(PROFILE_DEFAULTS),
    totalPlaytimeSeconds: Math.max(0, Math.floor(Number(row.total_playtime_seconds) || 0)),
  };
}
async function playerFromRow(row) {
  const isBetaTester = usernameLower(row?.username) === 'jorgekayaki';
  if (isBetaTester && row.coins == null) {
    const { error } = await supabase.from('players').update({ coins: 500 }).eq('id', row.id);
    if (error) throw error;
    row = { ...row, coins: 500 };
  }
  return presentPlayer(row);
}
async function authenticatedPlayer(req) {
  const payload = parseToken(bearer(req));
  if (!payload?.sub) return null;
  const { data, error } = await supabase.from('players').select(PLAYER_FIELDS).eq('id', payload.sub).maybeSingle();
  if (error || !data || data.is_blocked || usernameLower(data.username) !== usernameLower(payload.username)) return null;
  return playerFromRow(data);
}
const cleanCharacter = (value) => { const name = String(value ?? '').trim().toUpperCase(); return name === 'O DIRETOR' ? 'ALEJANDRO' : name.slice(0, 32); };
const cleanScenario = (value) => String(value ?? '').trim().slice(0, 64);
const cleanRunTime = (value) => Math.max(0, Math.min(21600, Math.floor(Number(value) || 0)));
const isBetterScore = (score, wave, current) => score > Number(current?.score || 0) || (score === Number(current?.score || 0) && wave > Number(current?.wave || 0));

function route(pathname, method) {
  if (pathname === '/api/session/heartbeat' && method === 'POST') return 'session-heartbeat';
  if (pathname === '/api/admin/online' && method === 'GET') return 'admin-online';
  if (pathname === '/api/admin/players' && method === 'GET') return 'admin-players';
  if (/^\/api\/admin\/players\/[0-9a-f-]+\/coins$/i.test(pathname) && method === 'POST') return 'admin-player-coins';
  if (/^\/api\/admin\/players\/[0-9a-f-]+$/i.test(pathname) && method === 'PATCH') return 'admin-player-update';
  if (pathname === '/api/admin/rankings' && method === 'GET') return 'admin-rankings';
  if (pathname === '/api/admin/rankings/wipe' && method === 'POST') return 'admin-ranking-wipe';
  if (/^\/api\/admin\/rankings\/[0-9a-f-]+$/i.test(pathname) && method === 'PATCH') return 'admin-ranking-update';
  if (/^\/api\/admin\/rankings\/[0-9a-f-]+$/i.test(pathname) && method === 'DELETE') return 'admin-ranking-delete';
  if (pathname === '/api/admin/playtime' && method === 'GET') return 'admin-playtime';
  if (/^\/api\/admin\/playtime\/[0-9a-f-]+$/i.test(pathname) && method === 'PATCH') return 'admin-playtime-update';
  if (/^\/api\/admin\/playtime\/[0-9a-f-]+$/i.test(pathname) && method === 'DELETE') return 'admin-playtime-delete';
  if (pathname === '/api/auth/register' && method === 'POST') return 'auth-register';
  if (pathname === '/api/auth/login' && method === 'POST') return 'auth-login';
  if (pathname === '/api/auth/me' && method === 'GET') return 'auth-me';
  if (pathname === '/api/economy/start-run' && method === 'POST') return 'economy-start';
  if (pathname === '/api/economy/claim-coins' && method === 'POST') return 'economy-claim';
  if (pathname === '/api/playtime/claim' && method === 'POST') return 'playtime-claim';
  if (pathname === '/api/store/buy' && method === 'POST') return 'store-buy';
  if (pathname === '/api/player/profile' && method === 'POST') return 'player-profile';
  if (pathname === '/api/ranking' && method === 'GET') return 'ranking-get';
  if (pathname === '/api/ranking/playtime' && method === 'GET') return 'ranking-playtime';
  if (pathname === '/api/score' && method === 'POST') return 'score-post';
  return null;
}
async function body(req) {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 20_000) throw new Error('payload_too_large'); }
  return JSON.parse(raw || '{}');
}
function presentRow(row) {
  const score = Math.max(0, Math.floor(Number(row.score) || 0));
  const wave = Math.max(1, Math.floor(Number(row.wave) || 1));
  const character = cleanCharacter(row.character);
  const createdAt = row.created_at || new Date().toISOString();
  const lastRun = { wave, score, character, time: cleanRunTime(row.time_seconds), level: Math.max(1, Math.floor(Number(row.level) || 1)), kills: Math.max(0, Math.floor(Number(row.kills) || 0)), scenario: cleanScenario(row.scenario) };
  return { id: row.id, player_id: row.player_id, nickname: row.player_name, player_name: row.player_name, score, wave, character, patch: row.patch, createdAt, lastRun };
}
async function rankingRows() {
  const { data: blocked, error: blockedError } = await supabase.from('players').select('id').eq('is_blocked', true).limit(5000);
  if (blockedError) throw blockedError;
  const blockedIds = new Set((blocked || []).map((row) => row.id));
  const { data, error } = await supabase.from('rankings')
    .select('id, player_id, player_name, character, wave, score, time_seconds, level, kills, scenario, patch, created_at')
    .eq('patch', PATCH_VERSION).order('score', { ascending: false }).order('wave', { ascending: false }).order('created_at', { ascending: true }).limit(1000);
  if (error) throw error;
  return (data || []).filter((row) => !blockedIds.has(row.player_id)).slice(0, MAX_RANKING).map(presentRow);
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204, jsonHeaders); return res.end(); }
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const kind = route(url.pathname, req.method);

    let adminSession = null;
    if (url.pathname.startsWith('/api/admin/')) {
      adminSession = await authenticatedPlayer(req);
      if (!adminSession) return errorResponse(res, 401, 'nao_autenticado', 'Sessão inválida ou bloqueada.');
      if (adminSession.role !== 'admin') return errorResponse(res, 403, 'admin_restrito', 'Esta ação exige o cargo admin.');
    }

    if (kind === 'auth-register') {
      const payload = await body(req); const username = String(payload.username || '').trim(); const password = payload.password;
      if (!validUsername(username)) return errorResponse(res, 422, 'username_invalido', 'O username precisa ter de 3 a 16 caracteres: letras, números ou _.');
      if (usernameLower(username) === 'admin') return errorResponse(res, 403, 'username_reservado', 'Esse username é reservado.');
      if (!validPassword(password)) return errorResponse(res, 422, 'senha_curta', 'A senha precisa ter pelo menos 8 caracteres.');
      const ip = clientIp(req);
      const player = { username, username_lower: usernameLower(username), password_hash: hashPassword(password), signup_ip: ip, last_ip: ip, last_login_at: new Date().toISOString() };
      const { data, error } = await supabase.from('players').insert(player).select(PLAYER_FIELDS).single();
      if (error) return errorResponse(res, error.code === '23505' ? 409 : 500, error.code === '23505' ? 'username_em_uso' : 'register_failed', error.code === '23505' ? 'Esse nick já está em uso.' : 'Não foi possível criar a conta.');
      const safePlayer = await playerFromRow(data);
      return json(res, 201, { ok: true, token: createToken(safePlayer), player: safePlayer });
    }
    if (kind === 'auth-login') {
      const payload = await body(req); const username = String(payload.username || '').trim(); const password = payload.password;
      if (!validUsername(username) || typeof password !== 'string') return errorResponse(res, 401, 'credenciais_invalidas', 'Usuário ou senha inválidos.');
      const { data, error } = await supabase.from('players').select(`${PLAYER_FIELDS}, password_hash`).eq('username_lower', usernameLower(username)).maybeSingle();
      if (error || !data || !verifyPassword(password, data.password_hash)) return errorResponse(res, 401, 'credenciais_invalidas', 'Usuário ou senha inválidos.');
      if (data.is_blocked) return errorResponse(res, 403, 'conta_bloqueada', 'Esta conta está bloqueada.');
      const { data: loggedIn, error: loginError } = await supabase.from('players').update({ last_ip: clientIp(req), last_login_at: new Date().toISOString() }).eq('id', data.id).select(PLAYER_FIELDS).single();
      if (loginError) throw loginError;
      const player = await playerFromRow(loggedIn);
      return json(res, 200, { ok: true, token: createToken(player), player });
    }
    if (kind === 'auth-me') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Sessão inválida ou expirada.');
      return json(res, 200, { ok: true, player });
    }
    if (kind === 'session-heartbeat') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Sessão inválida ou bloqueada.');
      const payload = await body(req);
      const sessionId = String(payload.sessionId || '');
      if (!/^[A-Za-z0-9_-]{8,80}$/.test(sessionId)) return errorResponse(res, 422, 'session_id_invalido', 'Identificador de sessão inválido.');
      const states = new Set(['MENU', 'PLAYING', 'PAUSED', 'LEVEL_UP', 'GAME_OVER']);
      const row = {
        player_id: player.id, session_id: sessionId, player_name: player.username, client_ip: clientIp(req),
        game_state: states.has(payload.state) ? payload.state : 'MENU', scenario: cleanScenario(payload.scenario),
        wave: Math.max(1, Math.min(100000, Math.floor(Number(payload.wave) || 1))),
        level: Math.max(1, Math.min(10000, Math.floor(Number(payload.level) || 1))),
        kills: Math.max(0, Math.min(500000, Math.floor(Number(payload.kills) || 0))),
        score: Math.max(0, Math.min(2000000000, Math.floor(Number(payload.score) || 0))),
        elapsed_seconds: cleanRunTime(payload.elapsedSeconds), last_seen_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('admin_live_sessions').upsert(row, { onConflict: 'player_id,session_id' });
      if (error) throw error;
      return json(res, 200, { ok: true });
    }
    if (kind === 'admin-online') {
      const cutoff = new Date(Date.now() - 60_000).toISOString();
      const { data, error } = await supabase.from('admin_live_sessions')
        .select('player_id, session_id, player_name, client_ip, game_state, scenario, wave, level, kills, score, elapsed_seconds, last_seen_at')
        .gte('last_seen_at', cutoff).order('last_seen_at', { ascending: false }).limit(200);
      if (error) throw error;
      return json(res, 200, { ok: true, online: data || [] });
    }
    if (kind === 'admin-players') {
      const { data, error } = await supabase.from('players')
        .select('id, username, role, is_blocked, coins, total_playtime_seconds, playtime_ranking_hidden, signup_ip, last_ip, last_login_at, created_at')
        .order('created_at', { ascending: false }).limit(500);
      if (error) throw error;
      return json(res, 200, { ok: true, players: data || [] });
    }
    if (kind === 'admin-player-update') {
      const playerId = url.pathname.split('/').at(-1); const payload = await body(req); const changes = {};
      if (typeof payload.isBlocked === 'boolean') changes.is_blocked = payload.isBlocked;
      if (payload.role !== undefined) {
        if (!['player', 'moderator', 'admin'].includes(payload.role)) return errorResponse(res, 422, 'role_invalido', 'Cargo inválido.');
        changes.role = payload.role;
      }
      if (!Object.keys(changes).length) return errorResponse(res, 422, 'alteracao_vazia', 'Nenhuma alteração válida foi informada.');
      const { data: target, error: targetError } = await supabase.from('players').select('id, role, is_blocked').eq('id', playerId).maybeSingle();
      if (targetError) throw targetError;
      if (!target) return errorResponse(res, 404, 'player_not_found', 'Conta não encontrada.');
      if (target.id === adminSession.id && ((changes.is_blocked === true) || (changes.role && changes.role !== 'admin'))) return errorResponse(res, 409, 'admin_self_lockout', 'Não é permitido bloquear ou rebaixar a própria conta admin.');
      const removesAdmin = target.role === 'admin' && ((changes.is_blocked === true) || (changes.role && changes.role !== 'admin'));
      if (removesAdmin) {
        const { count, error: countError } = await supabase.from('players').select('id', { count: 'exact', head: true }).eq('role', 'admin').eq('is_blocked', false);
        if (countError) throw countError;
        if ((count || 0) <= 1) return errorResponse(res, 409, 'ultimo_admin', 'A alteração deixaria o sistema sem uma conta admin ativa.');
      }
      const { data, error } = await supabase.from('players').update(changes).eq('id', playerId).select('id, username, role, is_blocked').single();
      if (error) throw error;
      return json(res, 200, { ok: true, player: data });
    }
    if (kind === 'admin-player-coins') {
      const playerId = url.pathname.split('/').at(-2); const payload = await body(req);
      const amount = Number(payload.amount);
      if (!Number.isSafeInteger(amount) || Math.abs(amount) > 1000000 || !['add', 'set'].includes(payload.operation)) return errorResponse(res, 422, 'coins_invalidas', 'Informe um valor inteiro válido de coins.');
      if (payload.operation === 'set' && amount < 0) return errorResponse(res, 422, 'coins_invalidas', 'O saldo não pode ser negativo.');
      const { data: target, error: targetError } = await supabase.from('players').select('id, coins').eq('id', playerId).maybeSingle();
      if (targetError) throw targetError;
      if (!target) return errorResponse(res, 404, 'player_not_found', 'Conta não encontrada.');
      const coins = payload.operation === 'set' ? amount : Math.max(0, Math.floor(Number(target.coins) || 0) + amount);
      const { data, error } = await supabase.from('players').update({ coins }).eq('id', playerId).select('id, username, coins').single();
      if (error) throw error;
      return json(res, 200, { ok: true, player: data });
    }
    if (kind === 'admin-rankings') {
      const { data, error } = await supabase.from('rankings').select('id, player_id, player_name, character, wave, score, time_seconds, level, kills, scenario, patch, created_at')
        .order('score', { ascending: false }).order('created_at', { ascending: true }).limit(500);
      if (error) throw error;
      return json(res, 200, { ok: true, rankings: data || [] });
    }
    if (kind === 'admin-ranking-update') {
      const id = url.pathname.split('/').at(-1); const payload = await body(req); const changes = {};
      for (const [key, limit, min] of [['score', 2000000000, 0], ['wave', 100000, 1], ['timeSeconds', 21600, 0], ['level', 10000, 1], ['kills', 500000, 0]]) {
        if (payload[key] === undefined) continue;
        const value = Number(payload[key]); if (!Number.isSafeInteger(value) || value < min || value > limit) return errorResponse(res, 422, 'ranking_invalido', 'O valor do ranking está fora do limite.');
        changes[{ score: 'score', wave: 'wave', timeSeconds: 'time_seconds', level: 'level', kills: 'kills' }[key]] = value;
      }
      if (payload.playerName !== undefined) changes.player_name = String(payload.playerName).trim().slice(0, 64) || 'Jogador';
      if (payload.character !== undefined) changes.character = cleanCharacter(payload.character);
      if (payload.scenario !== undefined) changes.scenario = cleanScenario(payload.scenario);
      if (!Object.keys(changes).length) return errorResponse(res, 422, 'alteracao_vazia', 'Nenhuma alteração válida foi informada.');
      const { data, error } = await supabase.from('rankings').update(changes).eq('id', id).select('id, player_id, player_name, character, wave, score, time_seconds, level, kills, scenario, patch, created_at').maybeSingle();
      if (error) throw error;
      if (!data) return errorResponse(res, 404, 'ranking_not_found', 'Linha de ranking não encontrada.');
      return json(res, 200, { ok: true, ranking: data });
    }
    if (kind === 'admin-ranking-delete') {
      const id = url.pathname.split('/').at(-1);
      const { data, error } = await supabase.from('rankings').delete().eq('id', id).select('id').maybeSingle();
      if (error) throw error;
      if (!data) return errorResponse(res, 404, 'ranking_not_found', 'Linha de ranking não encontrada.');
      return json(res, 200, { ok: true });
    }
    if (kind === 'admin-playtime') {
      const { data, error } = await supabase.from('players').select('id, username, total_playtime_seconds, playtime_ranking_hidden')
        .order('total_playtime_seconds', { ascending: false }).order('username', { ascending: true }).limit(500);
      if (error) throw error;
      return json(res, 200, { ok: true, playtime: data || [] });
    }
    if (kind === 'admin-playtime-update' || kind === 'admin-playtime-delete') {
      const playerId = url.pathname.split('/').at(-1); let changes;
      if (kind === 'admin-playtime-delete') changes = { total_playtime_seconds: 0, playtime_ranking_hidden: true };
      else {
        const payload = await body(req); const seconds = Number(payload.totalPlaytimeSeconds);
        if (!Number.isSafeInteger(seconds) || seconds < 0 || seconds > 2147483647) return errorResponse(res, 422, 'playtime_invalido', 'O tempo total precisa ser um inteiro não negativo.');
        changes = { total_playtime_seconds: seconds };
        if (typeof payload.hidden === 'boolean') changes.playtime_ranking_hidden = payload.hidden;
      }
      const { data, error } = await supabase.from('players').update(changes).eq('id', playerId).select('id, username, total_playtime_seconds, playtime_ranking_hidden').maybeSingle();
      if (error) throw error;
      if (!data) return errorResponse(res, 404, 'player_not_found', 'Jogador não encontrado.');
      return json(res, 200, { ok: true, player: data });
    }
    if (kind === 'admin-ranking-wipe') {
      const { data, error } = await supabase.rpc('admin_wipe_rankings');
      if (error) throw error;
      return json(res, 200, { ok: true, result: data });
    }
    if (kind === 'economy-start') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Faça login para iniciar uma run sincronizada.');
      const token = createRunToken(player);
      return json(res, 200, { ok: true, coinRunEnabled: true, runToken: token, startedAt: Date.now(), player });
    }
    if (kind === 'playtime-claim') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Faça login para registrar o tempo jogado.');
      const payload = await body(req);
      const run = parseToken(payload.runToken);
      if (!run || run.sub !== player.id || typeof run.runId !== 'string' || !Number.isFinite(run.startedAt)) {
        return errorResponse(res, 401, 'run_token_invalido', 'A autorização desta run é inválida ou expirou.');
      }
      const elapsedSeconds = Math.floor(Number(payload.elapsedSeconds));
      const realElapsed = Math.max(0, Math.floor((Date.now() - run.startedAt) / 1000));
      if (!Number.isSafeInteger(elapsedSeconds) || elapsedSeconds < 0 || elapsedSeconds > 21600 || elapsedSeconds > realElapsed + 5) {
        return errorResponse(res, 422, 'playtime_invalido', 'O tempo informado excede a duração validada desta run.');
      }
      const { data: claim, error } = await supabase.rpc('claim_run_playtime', {
        p_player_id: player.id, p_run_id: run.runId, p_elapsed_seconds: elapsedSeconds,
      });
      if (error) {
        if (String(error.message || '').includes('invalid_playtime_payload')) {
          return errorResponse(res, 422, 'playtime_invalido', 'O tempo informado não passou pela validação.');
        }
        if (String(error.message || '').includes('player_mismatch')) {
          return errorResponse(res, 403, 'player_mismatch', 'Esta run não pertence à conta autenticada.');
        }
        throw error;
      }
      const { data: refreshed, error: refreshError } = await supabase.from('players').select(PLAYER_FIELDS).eq('id', player.id).single();
      if (refreshError) throw refreshError;
      return json(res, 200, { ok: true, idempotent: Boolean(claim?.idempotent), player: await playerFromRow(refreshed) });
    }
    if (kind === 'economy-claim') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Faça login para reivindicar moedas.');
      const payload = await body(req);
      const run = parseToken(payload.runToken);
      if (!run || run.sub !== player.id || !run.runId || !Number.isFinite(run.startedAt)) {
        return errorResponse(res, 401, 'run_token_invalido', 'A autorização desta run é inválida ou expirou.');
      }
      const elapsedSeconds = Math.floor(Number(payload.elapsedSeconds));
      const kills = Math.floor(Number(payload.kills));
      const coins = Math.floor(Number(payload.coins));
      const realElapsed = Math.max(0, Math.floor((Date.now() - run.startedAt) / 1000));
      if (!Number.isSafeInteger(elapsedSeconds) || elapsedSeconds < 0 || elapsedSeconds > realElapsed + 5
          || !Number.isSafeInteger(kills) || kills < 0 || kills > Math.floor(realElapsed * 10 + 20)
          || !Number.isSafeInteger(coins) || coins < 0 || coins > 250) {
        return errorResponse(res, 422, 'claim_invalido', 'Os dados de moedas desta run não passaram pela validação.');
      }
      const { data: claim, error } = await supabase.rpc('claim_run_coins', {
        p_player_id: player.id, p_run_id: run.runId, p_claimed_coins: coins,
        p_elapsed_seconds: elapsedSeconds, p_kills: kills,
      });
      if (error) {
        if (String(error.message || '').includes('claim_exceeds_run_limit')) {
          return errorResponse(res, 422, 'claim_excede_limite', 'A quantidade reivindicada excede o limite desta run.');
        }
        if (String(error.message || '').includes('invalid_claim_payload')) {
          return errorResponse(res, 422, 'claim_invalido', 'Os dados de moedas desta run não passaram pela validação.');
        }
        throw error;
      }
      const { data: refreshed, error: refreshError } = await supabase.from('players').select(PLAYER_FIELDS).eq('id', player.id).single();
      if (refreshError) throw refreshError;
      return json(res, 200, { ok: true, applied: Math.max(0, Number(claim?.applied) || 0), idempotent: Boolean(claim?.idempotent), player: await playerFromRow(refreshed) });
    }
    if (kind === 'store-buy') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Faça login para comprar itens.');
      const payload = await body(req);
      const itemId = String(payload.itemId || '');
      const item = STORE_ITEM_BY_ID[itemId];
      if (!item) return errorResponse(res, 422, 'item_invalido', 'Esse item não existe no catálogo.');
      const { data: purchase, error } = await supabase.rpc('buy_store_item', {
        p_player_id: player.id, p_item_id: item.id, p_price: item.price,
      });
      if (error) throw error;
      const { data: refreshed, error: refreshError } = await supabase.from('players').select(PLAYER_FIELDS).eq('id', player.id).single();
      if (refreshError) throw refreshError;
      const safePlayer = await playerFromRow(refreshed);
      if (purchase?.status === 'insufficient_coins') {
        return json(res, 409, { ok: false, error: 'saldo_insuficiente', message: 'Saldo insuficiente para comprar esse item.', player: safePlayer });
      }
      return json(res, 200, { ok: true, status: purchase?.status || 'purchased', player: safePlayer });
    }
    if (kind === 'player-profile') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Faça login para salvar o visual.');
      if (!player.isBetaTester) return errorResponse(res, 403, 'beta_restrito', 'O Profile 1 está disponível apenas para a conta beta autorizada.');
      const payload = await body(req);
      const config = payload.config && typeof payload.config === 'object' ? payload.config : {};
      if (payload.slot !== 'profile1' || !BODY_TYPES.includes(String(config.bodyType || ''))) {
        return errorResponse(res, 422, 'profile_invalido', 'O slot ou biotipo do perfil não é válido.');
      }
      const selected = {
        bodyType: String(config.bodyType), outfitId: String(config.outfitId || ''),
        hairId: String(config.hairId || ''), weaponId: String(config.weaponId || 'insulina'),
      };
      const categories = { outfitId: 'outfits', hairId: 'hair', weaponId: 'primary_weapons' };
      const owned = new Set(player.unlocked_items);
      for (const [field, category] of Object.entries(categories)) {
        const item = STORE_ITEM_BY_ID[selected[field]];
        if (!item || item.category !== category || !owned.has(selected[field])) {
          return errorResponse(res, 422, 'item_nao_desbloqueado', 'Todos os itens escolhidos precisam estar desbloqueados na conta.');
        }
        if (category === 'primary_weapons' && !PRIMARY_WEAPON_IDS.includes(selected[field])) return errorResponse(res, 422, 'arma_invalida', 'A arma escolhida não pertence ao catálogo principal.');
        if (category !== 'primary_weapons' && !item.assets?.[selected.bodyType]) return errorResponse(res, 422, 'sprite_incompativel', 'O sprite escolhido não existe para este biotipo.');
      }
      const profiles = { ...(player.profiles || PROFILE_DEFAULTS), profile1: selected };
      const { data: updated, error } = await supabase.from('players').update({ profiles }).eq('id', player.id).select(PLAYER_FIELDS).single();
      if (error) throw error;
      return json(res, 200, { ok: true, player: await playerFromRow(updated) });
    }
    if (kind === 'ranking-get') return json(res, 200, { ok: true, patch: PATCH_VERSION, ranking: await rankingRows() });
    if (kind === 'ranking-playtime') {
      const { data, error } = await supabase.from('players')
        .select('id, username, total_playtime_seconds')
        .eq('is_blocked', false).eq('playtime_ranking_hidden', false)
        .order('total_playtime_seconds', { ascending: false }).order('username', { ascending: true }).limit(50);
      if (error) throw error;
      return json(res, 200, {
        ok: true,
        playtime: (data || []).map((row) => ({ id: row.id, username: row.username, totalPlaytimeSeconds: Math.max(0, Math.floor(Number(row.total_playtime_seconds) || 0)) })),
      });
    }
    if (kind === 'score-post') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Faça login para enviar sua pontuação.');
      const payload = await body(req);
      const score = Math.max(0, Math.floor(Number(payload.score) || 0));
      const wave = Math.max(1, Math.floor(Number(payload.wave) || 1));
      const character = cleanCharacter(payload.character);
      const timeSeconds = cleanRunTime(payload.timeSeconds ?? payload.time);
      const level = Math.max(1, Math.min(10000, Math.floor(Number(payload.level) || 1)));
      const kills = Math.max(0, Math.min(500000, Math.floor(Number(payload.kills) || 0)));
      const scenario = cleanScenario(payload.scenario);
      const { data: existing, error: lookupError } = await supabase.from('rankings').select('id, player_id, player_name, character, wave, score, time_seconds, level, kills, scenario, patch, created_at').eq('patch', PATCH_VERSION).eq('player_id', player.id).order('score', { ascending: false }).order('wave', { ascending: false }).limit(1).maybeSingle();
      if (lookupError) throw lookupError;
      if (!existing) {
        const { data: inserted, error } = await supabase.from('rankings').insert({ player_id: player.id, player_name: player.username, character, wave, score, time_seconds: timeSeconds, level, kills, scenario, patch: PATCH_VERSION }).select('id, player_id, player_name, character, wave, score, time_seconds, level, kills, scenario, patch, created_at').single();
        if (error) throw error;
        return json(res, 201, { ok: true, improved: true, entry: presentRow(inserted), patch: PATCH_VERSION, ranking: await rankingRows() });
      }
      if (!isBetterScore(score, wave, existing)) return json(res, 200, { ok: true, preserved: true, entry: presentRow(existing), patch: PATCH_VERSION, ranking: await rankingRows() });
      const { data: updated, error: updateError } = await supabase.from('rankings').update({ score, wave, character, time_seconds: timeSeconds, level, kills, scenario, player_name: player.username, created_at: new Date().toISOString() }).eq('id', existing.id).select('id, player_id, player_name, character, wave, score, time_seconds, level, kills, scenario, patch, created_at').single();
      if (updateError) throw updateError;
      return json(res, 200, { ok: true, improved: true, entry: presentRow(updated), patch: PATCH_VERSION, ranking: await rankingRows() });
    }
    if (url.pathname === '/healthz') return json(res, 200, { ok: true, patch: PATCH_VERSION });
    if (url.pathname.startsWith('/api/')) return errorResponse(res, 404, 'not_found', 'Rota não encontrada.');
    const requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const distRoot = path.resolve(path.join(ROOT, 'dist')); const file = path.resolve(path.join(distRoot, requested.slice(1)));
    if (!file.startsWith(distRoot)) return json(res, 403, { error: 'forbidden' });
    const content = await fs.readFile(file); const ext = path.extname(file); const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
    res.writeHead(200, { 'Content-Type': `${types[ext] || 'application/octet-stream'}; charset=utf-8` }); res.end(content);
  } catch (error) {
    console.error(error); json(res, error.message === 'payload_too_large' ? 413 : 500, { ok: false, error: 'server_error' });
  }
});
server.listen(PORT, HOST, () => console.log(`A REBUNDANCIA online em http://${HOST}:${PORT} · patch ${PATCH_VERSION}`));
