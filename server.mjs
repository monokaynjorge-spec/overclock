import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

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
async function authenticatedPlayer(req) {
  const payload = parseToken(bearer(req));
  if (!payload?.sub) return null;
  const { data, error } = await supabase.from('players').select('id, username').eq('id', payload.sub).maybeSingle();
  if (error || !data || usernameLower(data.username) !== usernameLower(payload.username)) return null;
  return data;
}
const cleanCharacter = (value) => { const name = String(value ?? '').trim().toUpperCase(); return name === 'O DIRETOR' ? 'ALEJANDRO' : name.slice(0, 32); };
const isBetterScore = (score, wave, current) => score > Number(current?.score || 0) || (score === Number(current?.score || 0) && wave > Number(current?.wave || 0));

function route(pathname, method) {
  if (pathname === '/api/auth/register' && method === 'POST') return 'auth-register';
  if (pathname === '/api/auth/login' && method === 'POST') return 'auth-login';
  if (pathname === '/api/auth/me' && method === 'GET') return 'auth-me';
  if (pathname === '/api/ranking' && method === 'GET') return 'ranking-get';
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
  const lastRun = { wave, score, character, time: 0, level: 1, kills: 0, scenario: '' };
  return { id: row.id, player_id: row.player_id, nickname: row.player_name, player_name: row.player_name, ip: '', score, wave, character, patch: row.patch, createdAt, lastRun };
}
async function rankingRows() {
  const { data, error } = await supabase.from('rankings')
    .select('id, player_id, player_name, character, wave, score, patch, created_at')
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
      const { data, error } = await supabase.from('players').insert(player).select('id, username').single();
      if (error) return errorResponse(res, error.code === '23505' ? 409 : 500, error.code === '23505' ? 'username_em_uso' : 'register_failed', error.code === '23505' ? 'Esse nick já está em uso.' : 'Não foi possível criar a conta.');
      return json(res, 201, { ok: true, token: createToken(data), player: data });
    }
    if (kind === 'auth-login') {
      const payload = await body(req); const username = String(payload.username || '').trim(); const password = payload.password;
      if (!validUsername(username) || typeof password !== 'string') return errorResponse(res, 401, 'credenciais_invalidas', 'Usuário ou senha inválidos.');
      const { data, error } = await supabase.from('players').select('id, username, password_hash').eq('username_lower', usernameLower(username)).maybeSingle();
      if (error || !data || !verifyPassword(password, data.password_hash)) return errorResponse(res, 401, 'credenciais_invalidas', 'Usuário ou senha inválidos.');
      const player = { id: data.id, username: data.username };
      return json(res, 200, { ok: true, token: createToken(player), player });
    }
    if (kind === 'auth-me') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Sessão inválida ou expirada.');
      return json(res, 200, { ok: true, player });
    }
    if (kind === 'ranking-get') return json(res, 200, { ok: true, patch: PATCH_VERSION, ranking: await rankingRows() });
    if (kind === 'score-post') {
      const player = await authenticatedPlayer(req);
      if (!player) return errorResponse(res, 401, 'nao_autenticado', 'Faça login para enviar sua pontuação.');
      const payload = await body(req);
      const score = Math.max(0, Math.floor(Number(payload.score) || 0));
      const wave = Math.max(1, Math.floor(Number(payload.wave) || 1));
      const character = cleanCharacter(payload.character);
      const { data: existing, error: lookupError } = await supabase.from('rankings').select('id, player_id, player_name, character, wave, score, patch, created_at').eq('patch', PATCH_VERSION).eq('player_id', player.id).order('score', { ascending: false }).order('wave', { ascending: false }).limit(1).maybeSingle();
      if (lookupError) throw lookupError;
      if (!existing) {
        const { data: inserted, error } = await supabase.from('rankings').insert({ player_id: player.id, player_name: player.username, character, wave, score, patch: PATCH_VERSION }).select('id, player_id, player_name, character, wave, score, patch, created_at').single();
        if (error) throw error;
        return json(res, 201, { ok: true, improved: true, entry: presentRow(inserted), patch: PATCH_VERSION, ranking: await rankingRows() });
      }
      if (!isBetterScore(score, wave, existing)) return json(res, 200, { ok: true, preserved: true, entry: presentRow(existing), patch: PATCH_VERSION, ranking: await rankingRows() });
      const { data: updated, error: updateError } = await supabase.from('rankings').update({ score, wave, character, player_name: player.username, created_at: new Date().toISOString() }).eq('id', existing.id).select('id, player_id, player_name, character, wave, score, patch, created_at').single();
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
