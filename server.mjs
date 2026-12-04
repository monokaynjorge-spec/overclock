import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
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
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
  Vary: 'Origin',
};
const json = (res, status, body) => { res.writeHead(status, jsonHeaders); res.end(JSON.stringify(body)); };
const errorResponse = (res, status, error, message) => json(res, status, { ok: false, error, message });

const usernameLower = (value) => String(value ?? '').trim().toLowerCase();
const validUsername = (value) => USERNAME_RE.test(String(value ?? '').trim());
const validPassword = (value) => typeof value === 'string' && value.length >= PASSWORD_MIN;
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
const PLAYER_FIELDS = 'id, username, coins, unlocked_items, profiles, total_playtime_seconds';
function presentPlayer(row) {
  const isBetaTester = usernameLower(row.username) === 'jorgekayaki';
  const unlocked = Array.isArray(row.unlocked_items) ? row.unlocked_items : [...DEFAULT_UNLOCKED_ITEMS];
  return {
    id: row.id,
    username: row.username,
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
  if (error || !data || usernameLower(data.username) !== usernameLower(payload.username)) return null;
  return playerFromRow(data);
}
const cleanCharacter = (value) => { const name = String(value ?? '').trim().toUpperCase(); return name === 'O DIRETOR' ? 'ALEJANDRO' : name.slice(0, 32); };
const cleanScenario = (value) => String(value ?? '').trim().slice(0, 64);
const cleanRunTime = (value) => Math.max(0, Math.min(21600, Math.floor(Number(value) || 0)));
const isBetterScore = (score, wave, current) => score > Number(current?.score || 0) || (score === Number(current?.score || 0) && wave > Number(current?.wave || 0));

function route(pathname, method) {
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
  return { id: row.id, player_id: row.player_id, nickname: row.player_name, player_name: row.player_name, ip: '', score, wave, character, patch: row.patch, createdAt, lastRun };
}
async function rankingRows() {
  const { data, error } = await supabase.from('rankings')
    .select('id, player_id, player_name, character, wave, score, time_seconds, level, kills, scenario, patch, created_at')
    .eq('patch', PATCH_VERSION).order('score', { ascending: false }).order('wave', { ascending: false }).order('created_at', { ascending: true }).limit(MAX_RANKING);
  if (error) throw error;
  return (data || []).map(presentRow);
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204, jsonHeaders); return res.end(); }
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const kind = route(url.pathname, req.method);

    if (kind === 'auth-register') {
      const payload = await body(req); const username = String(payload.username || '').trim(); const password = payload.password;
      if (!validUsername(username)) return errorResponse(res, 422, 'username_invalido', 'O username precisa ter de 3 a 16 caracteres: letras, números ou _.');
      if (!validPassword(password)) return errorResponse(res, 422, 'senha_curta', 'A senha precisa ter pelo menos 8 caracteres.');
      const player = { username, username_lower: usernameLower(username), password_hash: hashPassword(password) };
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
      const player = await playerFromRow(data);
      return json(res, 200, { ok: true, token: createToken(player), player });
    }
    if (kind === 'auth-me') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Sessão inválida ou expirada.');
      return json(res, 200, { ok: true, player });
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
