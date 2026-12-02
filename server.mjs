import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || '0.0.0.0';
const CLIENT_URL = process.env.CLIENT_URL || '*';
const SUPABASE_URL = String(process.env.SUPABASE_URL || '').trim();
const SUPABASE_SERVICE_ROLE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const PATCH_VERSION = String(process.env.PATCH || '0.1.1').trim();
const MAX_RANKING = 100;
const IP_RE = /^172\.22\.50\.(?:[1-9]|[1-9]\d|1\d\d|2[0-4]\d|25[0-4])$/;
const LOOPBACK_RE = /^(?:127\.0\.0\.1|::1)$/;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios no backend.');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const profiles = new Map();

const json = (res, status, body) => {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': CLIENT_URL,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  });
  res.end(text);
};
const normalizeIp = (value = '') => {
  let ip = String(value).split(',')[0].trim();
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  if (ip === '::1') return '127.0.0.1';
  return ip;
};
// O servidor é servido diretamente na LAN; use o peer TCP real em vez de cabeçalhos controlados pelo cliente.
const clientIp = (req) => normalizeIp(req.socket.remoteAddress || '');
const isLanIp = (ip) => IP_RE.test(ip);
const isAllowedIp = (ip) => isLanIp(ip) || LOOPBACK_RE.test(ip);
const cleanNick = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');
const normalizePlayerName = (value) => String(value ?? '').trim().toLowerCase();
const isBetterScore = (score, wave, current) => score > Number(current?.score || 0) || (score === Number(current?.score || 0) && wave > Number(current?.wave || 0));
const cleanCharacter = (value) => { const name = cleanNick(value).toUpperCase(); return name === 'O DIRETOR' ? 'ALEJANDRO' : name; };
const validNick = (nick) => nick.length >= 2 && nick.length <= 18 && /^[\p{L}\p{N}_ -]+$/u.test(nick);

function route(pathname, method) {
  if (pathname === '/api/profile' && method === 'GET') return 'profile-get';
  if (pathname === '/api/profile' && method === 'POST') return 'profile-post';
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
  const character = cleanCharacter(row.character).slice(0, 32);
  const createdAt = row.created_at || new Date().toISOString();
  const lastRun = { wave, score, character, time: 0, level: 1, kills: 0, scenario: '' };
  return { id: row.id, nickname: row.player_name, player_name: row.player_name, ip: '', score, wave, character, patch: row.patch, createdAt, lastRun };
}
async function rankingRows() {
  const { data, error } = await supabase
    .from('rankings')
    .select('id, player_name, character, wave, score, patch, created_at')
    .eq('patch', PATCH_VERSION)
    .order('score', { ascending: false })
    .order('wave', { ascending: false })
    .order('created_at', { ascending: true })
    .limit(MAX_RANKING);
  if (error) throw error;
  return (data || []).map(presentRow);
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': CLIENT_URL,
        'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      });
      return res.end();
    }
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const kind = route(url.pathname, req.method);
    const ip = clientIp(req);
    if (kind === 'profile-get') return json(res, 200, { ok: true, ip, lan: isLanIp(ip), allowed: isAllowedIp(ip), nickname: profiles.get(ip)?.nickname || '' });
    if (kind === 'profile-post') {
      if (!isAllowedIp(ip)) return json(res, 400, { ok: false, error: 'ip_fora_da_rede', ip, message: 'O cadastro exige um IP 172.22.50.x ou o host local 127.0.0.1.' });
      const nick = cleanNick((await body(req)).nickname);
      if (!validNick(nick)) return json(res, 422, { ok: false, error: 'nickname_invalido', message: 'Use de 2 a 18 caracteres: letras, números, espaço, hífen ou sublinhado.' });
      profiles.set(ip, { nickname: nick, updatedAt: new Date().toISOString() });
      return json(res, 200, { ok: true, ip, nickname: nick });
    }
    if (kind === 'ranking-get') return json(res, 200, { ok: true, ip, lan: isLanIp(ip), allowed: isAllowedIp(ip), patch: PATCH_VERSION, ranking: await rankingRows() });
    if (kind === 'score-post') {
      if (!isAllowedIp(ip)) return json(res, 400, { ok: false, error: 'ip_fora_da_rede', ip, message: 'A pontuação exige um IP 172.22.50.x ou o host local 127.0.0.1.' });
      const payload = await body(req);
      const cleanName = String(profiles.get(ip)?.nickname || payload.nickname || '').trim();
      if (!validNick(cleanName)) return json(res, 422, { ok: false, error: 'nickname_necessario', message: 'Cadastre um nickname válido antes de enviar a pontuação.' });
      const score = Math.max(0, Math.floor(Number(payload.score) || 0));
      const wave = Math.max(1, Math.floor(Number(payload.wave) || 1));
      const character = cleanCharacter(payload.character).slice(0, 32);
      const { data: patchRows, error: lookupError } = await supabase
        .from('rankings')
        .select('id, player_name, character, wave, score, patch, created_at')
        .eq('patch', PATCH_VERSION);
      if (lookupError) throw lookupError;
      const matchingRows = (patchRows || [])
        .filter((row) => normalizePlayerName(row.player_name) === normalizePlayerName(cleanName))
        .sort((a, b) => Number(b.score || 0) - Number(a.score || 0) || Number(b.wave || 0) - Number(a.wave || 0) || String(a.created_at || '').localeCompare(String(b.created_at || '')));
      const existing = matchingRows[0];
      if (!existing) {
        const { data: inserted, error } = await supabase.from('rankings').insert({
          player_name: cleanName,
          character,
          wave,
          score,
          patch: PATCH_VERSION,
        }).select('id, player_name, character, wave, score, patch, created_at').single();
        if (error) throw error;
        return json(res, 201, { ok: true, improved: true, entry: presentRow(inserted), patch: PATCH_VERSION, ranking: await rankingRows() });
      }
      if (!isBetterScore(score, wave, existing)) {
        return json(res, 200, { ok: true, preserved: true, entry: presentRow(existing), patch: PATCH_VERSION, ranking: await rankingRows() });
      }
      const { data: updated, error: updateError } = await supabase.from('rankings').update({
        score,
        wave,
        character,
        player_name: cleanName,
        created_at: new Date().toISOString(),
      }).eq('id', existing.id).select('id, player_name, character, wave, score, patch, created_at').single();
      if (updateError) throw updateError;
      return json(res, 200, { ok: true, improved: true, entry: presentRow(updated), patch: PATCH_VERSION, ranking: await rankingRows() });
    }
    if (url.pathname === '/healthz') return json(res, 200, { ok: true, patch: PATCH_VERSION });
    if (url.pathname.startsWith('/api/')) return json(res, 404, { ok: false, error: 'not_found' });
    const requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const distRoot = path.resolve(path.join(ROOT, 'dist'));
    const file = path.resolve(path.join(distRoot, requested.slice(1)));
    if (!file.startsWith(distRoot)) return json(res, 403, { error: 'forbidden' });
    const content = await fs.readFile(file);
    const ext = path.extname(file); const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
    res.writeHead(200, { 'Content-Type': `${types[ext] || 'application/octet-stream'}; charset=utf-8` }); res.end(content);
  } catch (error) {
    console.error(error);
    json(res, error.message === 'payload_too_large' ? 413 : 500, { ok: false, error: 'server_error' });
  }
});
server.listen(PORT, HOST, () => console.log(`A REBUNDACIA online em http://${HOST}:${PORT} · patch ${PATCH_VERSION}`));
