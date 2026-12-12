import { GameLoop } from './engine/GameLoop.js';
import { Input } from './engine/Input.js';
import { Camera } from './engine/Camera.js';
import { SpatialGrid } from './engine/SpatialGrid.js';
import { ParticleSystem } from './engine/ParticleSystem.js';
import { ReactiveGrid } from './engine/ReactiveGrid.js';
import { OfficeMap } from './engine/OfficeMap.js';
import { AudioSynth } from './engine/AudioSynth.js';
import { xpAudio } from './audio/xpAudio.js';
import { MusicPlayer } from './engine/MusicPlayer.js';
import { SaveSystem } from './engine/SaveSystem.js';
import { Player, xpNeeded } from './entities/Player.js';
import { Enemy } from './entities/Enemy.js';
import { ProjectilePool } from './entities/Projectile.js';
import { PickupPool, restoreHealth } from './entities/Pickup.js';
import { CORES } from './data/cores.js';
import { weaponForProfile } from './data/customItems.js';
import { WEAPONS, MAX_WEAPON_LEVEL, canAddWeapon, getWeaponStats } from './data/weapons.js';
import { PASSIVES } from './data/passives.js';
import { ENEMIES, spawnWeights, scaling, waveQuota, maxAliveForWave, spawnIntervalForWave, isBossWave, bossDefinition } from './data/enemies.js';
import { HUD } from './ui/HUD.js';
import { LevelUpModal } from './ui/LevelUpModal.js';
import { MenuScreens } from './ui/MenuScreens.js';
import { MobileControls } from './ui/MobileControls.js';
import { NetworkProfile } from './services/NetworkProfile.js';
import { composeProfileSprite, normalizeProfileConfig } from './services/ProfileComposer.js';

const STATE = { MENU: 'MENU', PLAYING: 'PLAYING', PAUSED: 'PAUSED', LEVEL_UP: 'LEVEL_UP', GAME_OVER: 'GAME_OVER' };
const ARENA = { w: 3200, h: 3200 };
const TAU = Math.PI * 2;
let state = STATE.MENU;

// ---------- sistemas ----------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const c4Sprite = new Image(); c4Sprite.src = '/assets/weapons/c4-shauy-pixel.png';
const thermalPuddleSprite = new Image(); thermalPuddleSprite.src = '/assets/weapons/pasta-termica-pixel.png';
const input = new Input(window, canvas, () => state === STATE.PLAYING);
const camera = new Camera();
camera.setBounds(-120, -120, ARENA.w + 120, ARENA.h + 120);
const audio = new AudioSynth();
const save = SaveSystem; save.load();
input.setControlMode(save.data.settings.controlMode);
audio.setSfxVolume(save.data.settings.sfxVolume ?? save.data.settings.volume ?? 0.5);
audio.setMusicVolume(save.data.settings.musicVolume ?? 0.55); audio.setMuted(save.data.settings.muted);
const music = new MusicPlayer(audio, save);

const world = {
  arena: ARENA, time: 0, tick: 0, kills: 0, pending: 0, spawnT: 1, hurtT: 0, pulseT: 0, directorWave: null, dragQueenMode: false, c4Charges: [], c4Explosions: [],
  wave: 1, waveSpawned: 0, waveQuota: waveQuota(1), waveKills: 0, runComplete: false, runFinalized: false, runCoins: 0, startingRun: false, lastRunSelection: null, unlockedPart: 1, bossesSpawned: new Set(), bossesDefeated: new Set(), activeBossLevel: null, healDrops: 0, maxHealDrops: 3,
  score: 0, scoreTimeSecond: 0, hpBarLastHp: null, hpBarFlash: 0,
  enemies: [], enemyPool: [], player: null, damageByWeapon: {}, fatalErrors: [], routerPulses: [], thermalPuddles: [], chainArcs: [], enemyProjectiles: [],
  camera, audio, save,
  spatial: new SpatialGrid(96),
  particles: new ParticleSystem(),
  bgGrid: new ReactiveGrid(ARENA.w, ARENA.h, 64),
  projectiles: new ProjectilePool(600),
  pickups: new PickupPool(800),
  office: new OfficeMap(ARENA.w, ARENA.h),
  loop: null,
};

function addScore(points) {
  world.score = Math.max(0, Math.floor(Number(world.score) || 0) + Math.max(0, Math.floor(Number(points) || 0)));
}

function averagePlayerLevel() {
  const players = Array.isArray(world.players) && world.players.length ? world.players : [world.player];
  const levels = players.filter(Boolean).map((player) => Math.max(1, Number(player.level) || 1));
  return levels.length ? levels.reduce((sum, level) => sum + level, 0) / levels.length : 1;
}

const hud = new HUD(() => toggleMute());
const screensRoot = document.getElementById('screens');
const screens = new MenuScreens(screensRoot, audio, save, CORES, input, music, () => resize());
const levelModal = new LevelUpModal(screensRoot);
const mobileControls = new MobileControls(input, () => ({ active: state === STATE.PLAYING && isMobileMode(), player: world.player }));
hud.setMuted(audio.muted);

function toggleMute() {
  audio.toggleMute(); save.data.settings.muted = audio.muted; save.save();
  hud.setMuted(audio.muted); screens.syncAudio();
}

// ---------- caches de desenho (sem alocação por frame) ----------
const glowCache = new Map();
const GLOW_SIZE = 64;
const boltSpriteCache = new Map();
function colorWithAlpha(color, alpha) {
  const value = String(color || '#ffffff');
  if (value[0] === '#' && (value.length === 7 || value.length === 4)) {
    const hex = value.length === 4 ? value[1] + value[1] + value[2] + value[2] + value[3] + value[3] : value.slice(1);
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }
  return `rgba(255,255,255,${alpha})`;
}
/** Glow de projéteis em canvas offscreen: substitui shadowBlur no caminho quente. */
function glowFor(color) {
  let glow = glowCache.get(color);
  if (glow) return glow;
  glow = document.createElement('canvas'); glow.width = GLOW_SIZE; glow.height = GLOW_SIZE;
  const g = glow.getContext('2d'), half = GLOW_SIZE / 2;
  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, colorWithAlpha(color, 0.85)); grad.addColorStop(0.32, colorWithAlpha(color, 0.5)); grad.addColorStop(1, colorWithAlpha(color, 0));
  g.fillStyle = grad; g.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  if (glowCache.size > 12) glowCache.delete(glowCache.keys().next().value);
  glowCache.set(color, glow);
  return glow;
}
/** Bolt em losango, pré-renderizado para manter contorno/realce nítidos no loop quente. */
function boltSprite(color) {
  let sprite = boltSpriteCache.get(color);
  if (sprite) return sprite;
  sprite = document.createElement('canvas'); sprite.width = 32; sprite.height = 32;
  const c = sprite.getContext('2d'); c.imageSmoothingEnabled = false; c.lineJoin = 'miter';
  c.fillStyle = '#03121e'; c.beginPath(); c.moveTo(16, 1); c.lineTo(31, 16); c.lineTo(16, 31); c.lineTo(1, 16); c.closePath(); c.fill();
  c.fillStyle = color === '#66d9ff' ? '#08bfff' : color; c.beginPath(); c.moveTo(16, 4); c.lineTo(28, 16); c.lineTo(16, 28); c.lineTo(4, 16); c.closePath(); c.fill();
  c.fillStyle = '#8cf3ff'; c.beginPath(); c.moveTo(16, 8); c.lineTo(23, 15); c.lineTo(16, 22); c.lineTo(9, 15); c.closePath(); c.fill();
  c.fillStyle = '#f2ffff'; c.fillRect(14, 12, 4, 5); c.fillRect(13, 18, 3, 2);
  boltSpriteCache.set(color, sprite);
  return sprite;
}
const vignetteCache = new Map();
/** Compacta arrays no lugar, sem criar um novo array a cada subpasso. */
function compact(list, keep) {
  let write = 0;
  for (let i = 0; i < list.length; i++) { const item = list[i]; if (keep(item)) list[write++] = item; }
  list.length = write;
  return list;
}

// ---------- canvas ----------
let dpr = 1;
function isMobileMode() { return document.documentElement.classList.contains('mobile-mode'); }
function updateMobileClass() {
  const touch = window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
  const preference = save.data.settings.deviceMode === 'desktop' || save.data.settings.deviceMode === 'mobile' ? save.data.settings.deviceMode : 'auto';
  const compactTouchViewport = touch && Math.min(window.innerWidth, window.innerHeight) <= 900;
  const mobile = preference === 'mobile' || (preference === 'auto' && (window.innerWidth <= 720 || compactTouchViewport));
  document.documentElement.classList.toggle('mobile-mode', mobile);
  document.documentElement.classList.toggle('touch-device', Boolean(mobile && touch));
}
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  canvas.width = Math.floor(w * dpr); canvas.height = Math.floor(h * dpr);
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  // Redimensionar o canvas zera o estado do contexto: reaplicamos o filtro pixelado.
  ctx.imageSmoothingEnabled = false;
  vignetteCache.clear();
  updateMobileClass();
  camera.resize(w, h, isMobileMode() ? 0.62 : 1);
}
window.addEventListener('resize', resize);
resize();

// ---------- ciclo da run ----------
async function startRun(requestedSelection = null) {
  if (world.startingRun) return;
  world.startingRun = true;
  const isSelection = requestedSelection?.customProfile === true || typeof requestedSelection?.id === 'string';
  if (isSelection) world.lastRunSelection = requestedSelection;
  const selection = isSelection ? requestedSelection : world.lastRunSelection;
  const useProfile = selection?.customProfile === true;
  const selectedCore = useProfile ? selection.core : selection;
  let core = selectedCore || CORES.diabetico || Object.values(CORES)[0];
  let composedSprite = null;
  if (useProfile) {
    const config = normalizeProfileConfig(NetworkProfile.profile1);
    try { composedSprite = await composeProfileSprite(config); }
    catch (error) { console.error('Profile 1 sprite composition failed:', error); hud.toast('Profile 1 indisponível; usando o visual padrão.'); }
    const weaponId = weaponForProfile(config.weaponId);
    core = { ...core, name: 'Profile 1', startWeapon: weaponId, weaponName: WEAPONS[weaponId]?.name || core.weaponName };
  }
  try {
    const runAuth = await NetworkProfile.startRun();
    if (runAuth.rejected) {
      NetworkProfile.logout();
      screens.showAuth();
      hud.toast(runAuth.message || 'Esta conta não pode iniciar uma run.');
      return;
    }
    world.coinRunEnabled = runAuth.ok;
    document.getElementById('coin-counter')?.classList.toggle('hidden', !world.coinRunEnabled);
    const accountBadge = document.getElementById('account-badge');
    if (accountBadge) accountBadge.innerHTML = `👤 ${NetworkProfile.username}${NetworkProfile.isBetaTester ? ' · BETA' : ''}`;
    for (const e of world.enemies) world.enemyPool.push(e);
    world.enemies.length = 0;
    input.setControlMode(save.data.settings.controlMode);
    world.time = 0; world.tick = 0; world.kills = 0; world.pending = 0; world.spawnT = 1; world.runCoins = 0;
    world.score = 0; world.scoreTimeSecond = 0; world.hpBarLastHp = null; world.hpBarFlash = 0;
    world.wave = 1; world.waveSpawned = 0; world.waveQuota = waveQuota(1); world.waveKills = 0; world.runComplete = false; world.unlockedPart = 1;
    world.runFinalized = false; world.lastRunResult = null; world.office.setWave(1);
    world.bossesSpawned.clear(); world.bossesDefeated.clear(); world.activeBossLevel = null; world.healDrops = 0;
    world.hurtT = 0; world.pulseT = 0; world.directorWave = null; world.dragQueenMode = false; world.damageByWeapon = {};
    world.projectiles.clear(); world.enemyProjectiles.length = 0; world.pickups.clear(); world.particles.clear(); world.fatalErrors.length = 0; world.c4Charges.length = 0; world.c4Explosions.length = 0; world.routerPulses.length = 0; world.thermalPuddles.length = 0; world.chainArcs.length = 0; world.b12FlashT = 0; world.bgGrid.reset();
    const p = new Player(core, { composedSprite });
    p.x = ARENA.w / 2; p.y = ARENA.h / 2;
    world.player = p;
    camera.snap(p.x, p.y);
    levelModal.hide();
    screens.hideAll(); hud.show(true); hud.resetCache();
    state = STATE.PLAYING;
    sendPresenceHeartbeat();
    audio.resume(); xpAudio.resume(); void music.startForGameplay(); input.flush();
    world.loop.timeScale = 1; world.loop.hitstopT = 0; world.loop.slowT = 0;
  } finally { world.startingRun = false; }
}

function toMenu() {
  if (world.player && !world.runFinalized && (state === STATE.PAUSED || state === STATE.PLAYING)) {
    const finalized = finalizeRun('abandon');
    Promise.allSettled([finalized?.submission, finalized?.playtimeClaim, finalized?.coinClaim]).then(() => {
      void screens._refreshRanking();
      screens.profileStore._refreshSummary();
    });
  }
  levelModal.hide();
  state = STATE.MENU; world.player = null; sendPresenceHeartbeat();
  for (const e of world.enemies) world.enemyPool.push(e);
  world.enemies.length = 0;
  world.projectiles.clear(); world.enemyProjectiles.length = 0; world.pickups.clear(); world.particles.clear(); world.fatalErrors.length = 0; world.c4Charges.length = 0; world.c4Explosions.length = 0; world.routerPulses.length = 0; world.thermalPuddles.length = 0; world.chainArcs.length = 0; world.bgGrid.reset(); world.directorWave = null; world.dragQueenMode = false;
  hud.show(false); screens.showMenu(startRun);
}

function resume() { if (state === STATE.PAUSED) { state = STATE.PLAYING; screens.hideAll(); input.flush(); sendPresenceHeartbeat(); } }
function pauseGame() {
  if (state !== STATE.PLAYING) return;
  state = STATE.PAUSED; screens.showPause(resume, toMenu, world.player); sendPresenceHeartbeat();
}

function finalizeRun(reason) {
  if (world.runFinalized || !world.player) return null;
  // world.time só avança em simulate(), chamado apenas em PLAYING: Pause, menu e level-up não contam.
  const p = world.player, t = world.time, st = save.data.stats;
  world.runFinalized = true;
  const record = t > st.bestTime;
  st.runs++; st.totalKills += world.kills;
  st.bestTime = Math.max(st.bestTime, t); st.bestLevel = Math.max(st.bestLevel, p.level); st.bestWave = Math.max(st.bestWave || 0, world.wave); st.bestKills = Math.max(st.bestKills, world.kills);
  save.save();
  const score = Math.max(0, Math.floor(world.score));
  const result = { time: t, level: p.level, wave: world.wave, scenario: world.office.scenario?.name || '', kills: world.kills, coins: world.runCoins, score, character: String(p.core.name || '').toUpperCase(), best: st.bestTime, record, reason, gameOverLine: p.core.gameOverLines?.[Math.floor(Math.random() * (p.core.gameOverLines?.length || 1))] || '', submitted: false };
  world.lastRunResult = result;
  const submission = NetworkProfile.submitScore(result).then((out) => { if (out.ok) result.submitted = true; return out; }).catch(() => ({ ok: false }));
  const playtimeClaim = NetworkProfile.claimRunPlaytime({ elapsedSeconds: Math.floor(t) })
    .then((out) => { if (out.ok) result.playtimeRecorded = true; else if (!out.skipped) result.playtimeClaimError = out.message || 'Não foi possível sincronizar o tempo jogado.'; return out; })
    .catch(() => ({ ok: false }));
  const coinClaim = NetworkProfile.claimRunCoins({ coins: world.runCoins, elapsedSeconds: Math.floor(t), kills: world.kills })
    .then((out) => { if (out.ok) result.coinsCredited = out.applied; else if (!out.skipped) result.coinsClaimError = out.message || 'Não foi possível confirmar as moedas.'; return out; })
    .catch(() => ({ ok: false }));
  return { result, submission, playtimeClaim, coinClaim };
}

function gameOver() {
  if (state === STATE.GAME_OVER) return;
  const p = world.player;
  state = STATE.GAME_OVER; p.dead = true; p.hp = 0;
  audio.gameOver(); camera.shake(1);
  world.particles.burst(p.x, p.y, p.core.color, 70, 560, 1.1, 3);
  world.particles.ring(p.x, p.y, '#ff3b4e', 420, 0.9, 6);
  world.bgGrid.impulse(p.x, p.y, 520, 30);
  const finalized = finalizeRun('defeat');
  const result = finalized.result;
  const showFinal = () => setTimeout(() => {
    if (state !== STATE.GAME_OVER) return;
    screens.showGameOver(result, startRun, toMenu);
    world.gameOverReady = true;
  }, 250);
  Promise.allSettled([finalized.submission, finalized.playtimeClaim, finalized.coinClaim]).finally(showFinal);
  world.gameOverReady = false;
}

// ---------- callbacks usados pelas entidades ----------
world.nearestEnemy = (x, y, range) => {
  let best = null, bd = range * range;
  for (const e of world.enemies) {
    if (!e.alive) continue;
    const dx = e.x - x, dy = e.y - y, d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = e; }
  }
  return best;
};
const livingScratch = [];
world.densestHordeTarget = (x, y) => {
  const living = livingScratch; living.length = 0;
  for (const enemy of world.enemies) if (enemy.alive) living.push(enemy);
  if (!living.length) return null;
  const clusterRadius = 420, radiusSq = clusterRadius * clusterRadius;
  let bestScore = -Infinity, target = null;
  for (const candidate of living) {
    let count = 0, sumX = 0, sumY = 0, sumW = 0;
    for (const other of living) {
      const dx = other.x - candidate.x, dy = other.y - candidate.y, d2 = dx * dx + dy * dy;
      if (d2 > radiusSq) continue;
      const weight = 1 / (1 + Math.sqrt(d2) / 240);
      count++; sumX += other.x * weight; sumY += other.y * weight; sumW += weight;
    }
    const distance = Math.hypot(candidate.x - x, candidate.y - y);
    const score = count * 150 - distance * 0.12;
    if (score > bestScore) { bestScore = score; target = { x: sumX / sumW, y: sumY / sumW }; }
  }
  return target;
};

world.onOverclock = (p) => {
  world.loop.hitstop(0.06); world.loop.slowmo(0.3, 0.15);
  world.pulseT = 0.55; camera.shake(0.45); audio.overclock();
  world.particles.ring(p.x, p.y, '#ffb300', 280, 0.55, 5);
  world.particles.burst(p.x, p.y, '#ffb300', 28, 440, 0.5, 2.5);
  world.bgGrid.impulse(p.x, p.y, 340, 22);
  addScore(100 * Math.min(10, Math.max(1, Math.floor(Number(p.combo) || 1))));
  hud.toast(`OVERCLOCK x${p.combo}`);
};

world.giveXp = (v) => {
  const p = world.player;
  p.xp += v;
  while (p.xp >= xpNeeded(p.level)) {
    p.xp -= xpNeeded(p.level); p.level++; world.pending++; addScore(250);
  }
};

world.collectPickup = (pk) => {
  if (pk.type === 'xp') {
    world.giveXp(pk.value); xpAudio.playCollect();
    world.particles.burst(pk.x, pk.y, pk.color, 4, 140, 0.25, 1.8);
  } else if (pk.type === 'heal') {
    const p = world.player, recovered = Math.round(restoreHealth(p, 20));
    hud.toast(recovered > 0 ? `+${recovered} HP` : 'VIDA COMPLETA');
    if (recovered > 0) world.particles.text(p.x, p.y - p.visualExtent, `+${recovered} HP`, '#7dff6a', 18);
    world.particles.burst(pk.x, pk.y, '#7dff6a', 14, 240, 0.35, 2.4);
  } else if (pk.type === 'coin') {
    world.runCoins += Math.max(0, Math.floor(Number(pk.value) || 0));
    xpAudio.playCollect();
    hud.toast(`+${pk.value} 🪙`, 550);
    world.particles.burst(pk.x, pk.y, '#ffd43b', 7, 170, 0.24, 2);
  }
};

world.spawnEnemyProjectile = (projectile) => {
  if (world.enemyProjectiles.length >= 180) return;
  world.enemyProjectiles.push(projectile);
};

function circleHitsRect(circle, rect) {
  if (!rect || rect.destroyed) return false;
  const nx = Math.max(rect.x, Math.min(rect.x + rect.w, circle.x));
  const ny = Math.max(rect.y, Math.min(rect.y + rect.h, circle.y));
  const dx = circle.x - nx, dy = circle.y - ny;
  return dx * dx + dy * dy <= circle.r * circle.r;
}

function updateEnemyProjectiles(dt) {
  const p = world.player, arena = world.arena, obstacles = world.office.obstacles, list = world.enemyProjectiles;
  let write = 0;
  for (let i = 0; i < list.length; i++) {
    const projectile = list[i];
    if (!projectile.active) continue;
    const step = Math.sqrt(projectile.vx * projectile.vx + projectile.vy * projectile.vy) * dt;
    projectile.x += projectile.vx * dt; projectile.y += projectile.vy * dt;
    projectile.age += dt; projectile.distance += step;
    if (projectile.age > 5 || projectile.distance >= projectile.maxDistance || projectile.x < projectile.r || projectile.y < projectile.r || projectile.x > arena.w - projectile.r || projectile.y > arena.h - projectile.r) {
      projectile.active = false; continue;
    }
    let blocked = false;
    for (let o = 0; o < obstacles.length; o++) if (circleHitsRect(projectile, obstacles[o])) { blocked = true; break; }
    if (blocked) {
      projectile.active = false;
      world.particles.burst(projectile.x, projectile.y, projectile.color, 5, 120, 0.16, 1.5);
      continue;
    }
    if (!p || p.dead) { list[write++] = projectile; continue; }
    const pdx = projectile.x - p.x, pdy = projectile.y - p.y, reach = projectile.r + p.r;
    if (pdx * pdx + pdy * pdy > reach * reach) { list[write++] = projectile; continue; }
    projectile.active = false;
    const hit = hurtPlayer(projectile.source, projectile.damage, projectile.x, projectile.y);
    if (hit && projectile.splash > 0) {
      world.particles.ring(projectile.x, projectile.y, projectile.color, projectile.splash, 0.3, 4);
    }
    world.particles.burst(projectile.x, projectile.y, projectile.color, 10, 240, 0.28, 2.2);
    if (state === STATE.GAME_OVER) {
      for (let k = i + 1; k < list.length; k++) list[write++] = list[k];
      break;
    }
  }
  list.length = write;
}

function drawEnemyProjectiles(ctx, cam) {
  for (const projectile of world.enemyProjectiles) {
    if (!projectile.active || !cam.inView(projectile.x, projectile.y, projectile.r + 18)) continue;
    ctx.save(); ctx.translate(projectile.x, projectile.y); ctx.imageSmoothingEnabled = false;
    const angle = Math.atan2(projectile.vy, projectile.vx), pulse = 1 + Math.sin(projectile.age * 24) * 0.12;
    ctx.rotate(angle); ctx.globalAlpha = 0.9;
    // Glow pré-renderizado: evita recalcular o desfoque de sombra a cada frame.
    const glow = glowFor(projectile.color), glowSize = projectile.r * 4.8;
    ctx.drawImage(glow, -glowSize / 2, -glowSize / 2, glowSize, glowSize);
    if (projectile.type === 'shell') {
      ctx.fillStyle = projectile.color; ctx.strokeStyle = '#fff0c2'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, projectile.r * pulse, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff0c2'; ctx.fillRect(-projectile.r * 0.7, -2, projectile.r * 1.4, 4);
    } else if (projectile.type === 'orb') {
      ctx.fillStyle = projectile.color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, projectile.r * pulse, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(-projectile.r * 0.5, -projectile.r * 0.5, projectile.r * 0.55, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
    } else if (projectile.type === 'bolt') {
      const size = projectile.r * 4.1 * pulse, sprite = boltSprite(projectile.color);
      ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
    } else {
      ctx.fillStyle = projectile.color; ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2;
      ctx.fillRect(-projectile.r * 1.8, -projectile.r * 0.48, projectile.r * 3.6, projectile.r * 0.96); ctx.strokeRect(-projectile.r * 1.8, -projectile.r * 0.48, projectile.r * 3.6, projectile.r * 0.96);
    }
    ctx.restore();
  }
}

function spawnEnemy(def, x, y) {
  const e = world.enemyPool.pop() || new Enemy();
  e.init(def, x, y, scaling(world.time, world.wave, averagePlayerLevel()));
  world.enemies.push(e);
  return e;
}

world.spawnBossMinions = (boss, count, tier = boss.def.bossTier || 1) => {
  const livingAdds = world.enemies.reduce((n, enemy) => n + (enemy.alive && enemy.bossMinion ? 1 : 0), 0);
  const maxAdds = Math.min(10, 6 + Math.max(0, tier - 1));
  const amount = Math.min(count, Math.max(0, maxAdds - livingAdds));
  const minionTypes = ['sprinter', 'atirador', 'brute', 'conjurador', 'artilheiro'];
  for (let i = 0; i < amount; i++) {
    const angle = i * TAU / Math.max(1, amount) + world.time;
    const x = Math.max(36, Math.min(ARENA.w - 36, boss.x + Math.cos(angle) * (boss.r + 62)));
    const y = Math.max(36, Math.min(ARENA.h - 36, boss.y + Math.sin(angle) * (boss.r + 62)));
    const minionId = minionTypes[(i + tier - 1) % minionTypes.length];
    const add = spawnEnemy(ENEMIES[minionId], x, y);
    add.bossMinion = true; add.maxHp *= 0.72; add.hp = add.maxHp; add.damage *= 0.72; add.speed *= 1.12;
    add.knockbackResistance = Math.min(0.94, add.knockbackResistance + 0.08);
  }
};

function pickType(t) {
  const w = spawnWeights(t, world.wave); let sum = 0;
  for (const [, v] of w) sum += v;
  let r = Math.random() * sum;
  for (const [id, v] of w) { r -= v; if (r <= 0) return id; }
  return w[0][0];
}

function spawnGroup(budget) {
  if (budget <= 0) return 0;
  const p = world.player, def = ENEMIES[pickType(world.time)];
  const groupCap = Math.min(8, 3 + Math.floor(world.wave / 2));
  const count = def.id === 'triangle'
    ? Math.min(budget, groupCap, 3 + Math.floor(Math.random() * 3))
    : Math.min(budget, Math.random() < 0.3 ? 2 : 1);
  const R = Math.hypot(camera.worldW, camera.worldH) / 2 + 70;
  for (let tries = 0; tries < 8; tries++) {
    const a = Math.random() * TAU, x = p.x + Math.cos(a) * R, y = p.y + Math.sin(a) * R;
    if (x < 20 || y < 20 || x > ARENA.w - 20 || y > ARENA.h - 20) continue;
    for (let i = 0; i < count; i++) spawnEnemy(def, x + (Math.random() - 0.5) * 70, y + (Math.random() - 0.5) * 70);
    world.waveSpawned += count;
    return count;
  }
  return 0;
}

function spawnBoss(level) {
  if (world.bossesSpawned.has(level) || world.bossesDefeated.has(level) || world.activeBossLevel !== null) return false;
  const p = world.player, def = bossDefinition(level);
  const base = Math.atan2(camera.worldH, camera.worldW), distance = Math.hypot(camera.worldW, camera.worldH) * 0.67 + 120;
  const pad = def.radius + 18, ar = world.arena;
  let x = p.x, y = p.y, found = false;
  for (let i = 0; i < 16; i++) {
    const angle = base + i * Math.PI / 8;
    const tx = Math.max(pad, Math.min(ar.w - pad, p.x + Math.cos(angle) * distance));
    const ty = Math.max(pad, Math.min(ar.h - pad, p.y + Math.sin(angle) * distance));
    const safe = world.office.obstacles.every((o) => {
      const nx = Math.max(o.x, Math.min(o.x + o.w, tx)), ny = Math.max(o.y, Math.min(o.y + o.h, ty));
      return (tx - nx) ** 2 + (ty - ny) ** 2 >= pad * pad;
    });
    if (safe) { x = tx; y = ty; found = true; break; }
  }
  if (!found) { x = Math.max(pad, Math.min(ar.w - pad, p.x + distance)); y = Math.max(pad, Math.min(ar.h - pad, p.y)); }
  const boss = world.enemyPool.pop() || new Enemy();
  boss.init(def, x, y, scaling(world.time, world.wave, averagePlayerLevel()));
  world.enemies.push(boss); world.bossesSpawned.add(level); world.activeBossLevel = level;
  world.waveQuota = 1; world.waveSpawned = 1;
  hud.toast(`WAVE ${level} · CHEFE A CAMINHO`, 2600);
  world.particles.ring(x, y, def.color, 320, 0.75, 8);
  world.particles.burst(x, y, def.color, 42, 500, 0.75, 3.2);
  camera.shake(1.05); audio.bossArrival();
  return true;
}

function beginWave(nextWave) {
  world.wave = nextWave;
  if (nextWave > 1) addScore(250);
  world.office.setWave(nextWave);
  world.waveSpawned = 0;
  world.waveKills = 0;
  world.waveQuota = waveQuota(nextWave);
  world.spawnT = 0.8;
  if (isBossWave(nextWave)) {
    spawnBoss(nextWave);
    return;
  }
  hud.toast(`WAVE ${nextWave} · ${world.waveQuota} INIMIGOS · ${world.office.scenario.name.toUpperCase()}`, 1600);
  audio.waveStart();
}

function advanceWaveIfCleared() {
  if (world.runComplete || world.activeBossLevel !== null || world.enemies.some((enemy) => enemy.alive)) return;
  if (isBossWave(world.wave)) {
    if (world.bossesDefeated.has(world.wave)) {
      audio.waveClear();
      hud.toast(`BOSS ${world.wave} DERROTADO · PRÓXIMA WAVE`, 1800);
      beginWave(world.wave + 1);
    }
    else if (!world.bossesSpawned.has(world.wave)) spawnBoss(world.wave);
    return;
  }
  if (world.waveSpawned >= world.waveQuota) {
    const nextWave = world.wave + 1;
    if (!isBossWave(nextWave)) audio.waveClear();
    beginWave(nextWave);
  }
}

function spawner(dt) {
  if (world.runComplete || world.activeBossLevel !== null || isBossWave(world.wave)) return;
  world.spawnT -= dt;
  if (world.spawnT > 0) return;
  world.spawnT = spawnIntervalForWave(world.wave);
  const alive = world.enemies.reduce((count, enemy) => count + (enemy.alive ? 1 : 0), 0);
  const slots = maxAliveForWave(world.wave) - alive;
  const remaining = world.waveQuota - world.waveSpawned;
  if (slots > 0 && remaining > 0) spawnGroup(Math.min(slots, remaining, 8));
}

// ---------- combate ----------
const FATAL_ERROR_LIMIT = 48;
function stackOverflowActive() {
  const p = world.player;
  return !!p && p.activeUltimateT > 0 && p.core.special?.ultimateType === 'stackOverflow';
}

function spawnFatalErrors(x, y) {
  if (!stackOverflowActive()) return;
  const special = world.player.core.special || {};
  const count = Math.min(special.fatalErrorsPerKill || 4, FATAL_ERROR_LIMIT - world.fatalErrors.length);
  if (count <= 0) return;
  const start = Math.random() * TAU;
  for (let i = 0; i < count; i++) {
    const angle = start + i * TAU / count, speed = 260 + Math.random() * 110;
    world.fatalErrors.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 12, damage: 22, life: 4.8, bounces: 12, hitEnemies: new Set(), active: true, spin: Math.random() * TAU });
  }
  world.particles.burst(x, y, '#ff304e', count * 3, 300, 0.42, 2.2);
}

function updateFatalErrors(dt) {
  const count = world.fatalErrors.length, arena = world.arena;
  for (let i = 0; i < count; i++) {
    const error = world.fatalErrors[i];
    if (!error.active) continue;
    error.life -= dt; error.spin += dt * 8;
    if (error.life <= 0) { error.active = false; continue; }
    error.x += error.vx * dt; error.y += error.vy * dt;
    let bounced = false;
    if (error.x < error.r || error.x > arena.w - error.r) { error.x = Math.max(error.r, Math.min(arena.w - error.r, error.x)); error.vx *= -1; bounced = true; }
    if (error.y < error.r || error.y > arena.h - error.r) { error.y = Math.max(error.r, Math.min(arena.h - error.r, error.y)); error.vy *= -1; bounced = true; }
    if (bounced) {
      error.bounces--;
      world.particles.burst(error.x, error.y, '#ff405b', 4, 150, 0.18, 1.6);
      if (error.bounces <= 0) error.active = false;
    }
    for (const enemy of world.enemies) {
      if (!error.active || !enemy.alive || error.hitEnemies.has(enemy.id)) continue;
      const dx = enemy.x - error.x, dy = enemy.y - error.y, rr = enemy.r + error.r;
      if (dx * dx + dy * dy > rr * rr) continue;
      error.hitEnemies.add(enemy.id);
      const d = Math.hypot(dx, dy) || 1;
      damageEnemy(enemy, error.damage, 'stack_overflow', dx / d, dy / d, 90, { chain: true });
      world.particles.burst(error.x, error.y, '#ff405b', 7, 260, 0.28, 2);
    }
  }
  for (let i = world.fatalErrors.length - 1; i >= 0; i--) if (!world.fatalErrors[i].active) world.fatalErrors.splice(i, 1);
}

function drawFatalErrors(ctx, cam) {
  for (const error of world.fatalErrors) {
    if (!error.active || !cam.inView(error.x, error.y, error.r + 8)) continue;
    ctx.save(); ctx.translate(error.x, error.y); ctx.rotate(error.spin);
    ctx.globalAlpha = Math.min(1, error.life * 1.4); ctx.fillStyle = '#ff304e'; ctx.fillRect(-error.r, -error.r, error.r * 2, error.r * 2);
    ctx.save(); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#fff3f5'; ctx.fillRect(-2.5, -9, 5, 18); ctx.fillRect(-9, -2.5, 18, 5); ctx.restore();
    ctx.fillStyle = '#ff304e'; ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  }
}

function killEnemy(e, hitInfo = {}) {
  e.alive = false; world.kills++;
  world.waveKills++;
  addScore(100);
  if ((hitInfo.projectile || hitInfo.chain) && stackOverflowActive()) spawnFatalErrors(e.x, e.y);
  if (e.def.boss) {
    addScore(1500 + Math.max(1, Math.floor(Number(e.def.bossLevel) || world.wave)) * 100);
    for (const add of world.enemies) {
      if (add.alive && add.bossMinion) { add.alive = false; world.particles.burst(add.x, add.y, add.def.color, 6, 180, 0.24, 1.6); }
    }
    const level = e.def.bossLevel;
    world.bossesDefeated.add(level);
    world.unlockedPart = Math.max(world.unlockedPart, Math.floor(level / 10) + 1);
    if (world.activeBossLevel === level) world.activeBossLevel = null;
    hud.toast(`BOSS DERROTADO · PARTE ${Math.floor(level / 10) + 1} DESBLOQUEADA`);
    world.particles.ring(e.x, e.y, e.def.color, 440, 0.85, 9);
    world.particles.burst(e.x, e.y, e.def.color, 46, 560, 0.7, 3.4);
  }
  const coinDropRate = 0.7;
  const coinValue = !world.coinRunEnabled ? 0
    : e.def.boss && Math.random() < (1 / 3) * coinDropRate ? 25 + Math.floor(Math.random() * 26)
      : e.def.elite && Math.random() < (1 / 3) * coinDropRate ? 5 + Math.floor(Math.random() * 8)
        : Math.random() < 0.05 * coinDropRate ? 1 : 0;
  if (coinValue > 0) {
    const coin = world.pickups.acquire();
    if (coin) coin.init('coin', e.x, e.y, coinValue);
  }
  const pk = world.pickups.acquire();
  if (pk) pk.init('xp', e.x, e.y, e.def.xp);
  else { world.giveXp(e.def.xp); xpAudio.playCollect(); }
  if (world.healDrops < world.maxHealDrops && world.player && world.player.hp <= world.player.maxHp - 20) {
    const chance = e.def.boss ? 0.7 : 0.024;
    if (Math.random() < chance) {
      const heal = world.pickups.acquire();
      if (heal) { heal.init('heal', e.x, e.y, 20); world.healDrops++; }
    }
  }
  world.particles.burst(e.x, e.y, e.def.color, 12, 300, 0.45, 2);
  world.bgGrid.impulse(e.x, e.y, 90, 3);
  audio.kill();
}

function onThermalPuddle(enemy) {
  for (const puddle of world.thermalPuddles) { const dx = enemy.x - puddle.x, dy = enemy.y - puddle.y, rr = enemy.r + puddle.radius; if (dx * dx + dy * dy <= rr * rr) return puddle; }
  return null;
}

function updateSpecialEffects(dt) {
  for (const pulse of world.routerPulses) {
    pulse.life -= dt;
    for (const enemy of world.enemies) {
      if (!enemy.alive || pulse.hit.has(enemy)) continue;
      const dx = enemy.x - pulse.x, dy = enemy.y - pulse.y, rr = pulse.radius + enemy.r;
      if (dx * dx + dy * dy > rr * rr) continue;
      pulse.hit.add(enemy); enemy.signalSlowAmount = Math.max(enemy.signalSlowAmount || 0, pulse.slow); enemy.signalSlowT = Math.max(enemy.signalSlowT || 0, 0.65); enemy.signalSlow = 1 - enemy.signalSlowAmount;
      const d = Math.hypot(dx, dy) || 1; damageEnemy(enemy, pulse.damage, pulse.weaponId, dx / d, dy / d, 18, { pulse: true });
    }
  }
  compact(world.routerPulses, (pulse) => pulse.life > 0);
  for (const puddle of world.thermalPuddles) puddle.life -= dt;
  compact(world.thermalPuddles, (puddle) => puddle.life > 0);
  for (const arc of world.chainArcs) arc.life -= dt;
  compact(world.chainArcs, (arc) => arc.life > 0);
}

function drawSpecialEffects(ctx, cam) {
  for (const puddle of world.thermalPuddles) {
    if (!cam.inView(puddle.x, puddle.y, puddle.radius + 8)) continue;
    const alpha = Math.min(0.78, puddle.life / 1.1); ctx.save(); ctx.translate(puddle.x, puddle.y); ctx.globalAlpha = alpha; ctx.imageSmoothingEnabled = false;
    const size = puddle.radius * 2.25; const turn = ((puddle.x * 0.013 + puddle.y * 0.017) % 6.28) - 3.14;
    ctx.rotate(turn); ctx.drawImage(thermalPuddleSprite, -size / 2, -size / 2, size, size); ctx.restore();
  }
  for (const pulse of world.routerPulses) {
    if (!cam.inView(pulse.x, pulse.y, pulse.radius + 20)) continue;
    const k = 1 - pulse.life / pulse.max; ctx.save(); ctx.translate(pulse.x, pulse.y); ctx.globalAlpha = Math.max(0, pulse.life / pulse.max) * 0.9; ctx.strokeStyle = '#39a7ff'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const r = pulse.radius * (0.24 + k * 0.76) - i * 18; if (r > 4) { ctx.beginPath(); ctx.arc(0, 0, r, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke(); } } ctx.restore();
  }
  for (const arc of world.chainArcs) {
    const a = arc.a, b = arc.b; if (!cam.inView((a.x+b.x)/2, (a.y+b.y)/2, 80)) continue;
    ctx.save(); const arcAlpha = Math.max(0, arc.life / arc.max); ctx.globalAlpha = arcAlpha; ctx.strokeStyle = arc.color || '#8edbff'; ctx.lineWidth = 4; ctx.beginPath();
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d; ctx.moveTo(a.x, a.y); for (let i = 1; i < 5; i++) { const t = i / 5, wobble = Math.sin(i * 9 + world.time * 80) * 9; ctx.lineTo(a.x + dx * t + nx * wobble, a.y + dy * t + ny * wobble); } ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    // Glow sem shadowBlur: segundo traço largo e translúcido sobre o mesmo path.
    ctx.save(); ctx.globalAlpha = arcAlpha * 0.28; ctx.strokeStyle = arc.color || '#168dff'; ctx.lineWidth = 13; ctx.stroke(); ctx.restore();
  }
}

function damageEnemy(e, base, weaponId, nx, ny, knock, hitInfo = {}) {
  const p = world.player;
  const puddle = onThermalPuddle(e);
  let dmg = base * p.damageMult * (p.ultimateDamageMult || 1) * (puddle ? 1 + (puddle.amp || 0.15) : 1);
  const crit = Math.random() < p.critChance;
  if (crit) dmg *= p.critMult;
  const dealt = Math.min(dmg, e.hp);
  e.hp -= dmg; e.flash = 0.08;
  const knockScale = (1 - Math.min(0.96, Math.max(0, e.knockbackResistance || 0))) * e.def.knock;
  e.kx += nx * knock * knockScale; e.ky += ny * knock * knockScale;
  world.damageByWeapon[weaponId] = (world.damageByWeapon[weaponId] || 0) + dealt;
  world.particles.text(e.x, e.y - e.r, String(Math.round(dmg)), crit ? '#ffe14a' : '#ffffff', crit ? 18 : 13);
  audio.hit();
  if (e.hp <= 0) killEnemy(e, hitInfo);
}

function updateB12Ultimate(dt) {
  world.b12FlashT = Math.max(0, (world.b12FlashT || 0) - dt);
}

world.applyDamage = damageEnemy;

function updateDirectorWave(dt) {
  const wave = world.directorWave;
  if (!wave) return;
  wave.t += dt; wave.radius = 20 + (wave.maxRadius - 20) * Math.min(1, wave.t / wave.duration);
  for (const e of world.enemies) {
    if (!e.alive || wave.hit.has(e)) continue;
    const dx = e.x - wave.x, dy = e.y - wave.y, d = Math.hypot(dx, dy) || 1;
    if (d <= wave.radius + e.r) {
      wave.hit.add(e);
      const falloff = Math.max(0.25, 1 - wave.hit.size * 0.12);
      damageEnemy(e, wave.baseDamage * falloff, 'alejandro_ultimate', dx / d, dy / d, 520);
      world.particles.burst(e.x, e.y, '#ffd27a', 8, 300, 0.3, 2);
    }
  }
  if (wave.t >= wave.duration) world.directorWave = null;
}

function updateC4(dt) {
  if (world.c4Charges.length) {
    for (const charge of world.c4Charges) {
      charge.fuse -= dt; charge.pulse += dt; charge.labelT -= dt;
      if (charge.fuse > 0) {
        if (Math.floor(charge.fuse * 8) !== Math.floor((charge.fuse + dt) * 8)) world.audio.c4Beep?.();
        continue;
      }
      charge.fuse = Infinity;
      world.c4Explosions.push({ x: charge.x, y: charge.y, radius: charge.radius, life: 0.62, max: 0.62 });
      world.audio.c4Explosion?.(); world.camera.shake(0.48);
      world.particles.ring(charge.x, charge.y, '#ffd66b', charge.radius, 0.48, 7);
      world.particles.burst(charge.x, charge.y, '#ff9d2e', 28, 520, 0.58, 3.4);
      for (const e of world.enemies) {
        if (!e.alive) continue;
        const dx = e.x - charge.x, dy = e.y - charge.y, d = Math.hypot(dx, dy);
        if (d > charge.radius + e.r) continue;
        const falloff = Math.max(0.35, 1 - d / Math.max(1, charge.radius));
        damageEnemy(e, charge.damage * falloff, 'chefe_c4', dx / (d || 1), dy / (d || 1), 560, { ultimate: true });
      }
    }
    compact(world.c4Charges, (charge) => charge.fuse !== Infinity);
  }
  for (const fx of world.c4Explosions) fx.life -= dt;
  compact(world.c4Explosions, (fx) => fx.life > 0);
}

function drawC4(ctx, cam) {
  for (const charge of world.c4Charges) {
    if (!cam.inView(charge.x, charge.y, charge.radius + 22)) continue;
    const urgent = charge.fuse < 0.45, pulse = 1 + Math.sin(charge.pulse * (urgent ? 24 : 10)) * 0.06;
    ctx.save(); ctx.translate(charge.x, charge.y); ctx.scale(pulse, pulse); ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = urgent ? 0.95 : 0.82; ctx.strokeStyle = urgent ? '#ff4d45' : '#e6c76b'; ctx.lineWidth = 3; ctx.setLineDash([8, 7]); ctx.beginPath(); ctx.arc(0, 0, charge.radius, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    if (c4Sprite.complete && c4Sprite.naturalWidth) ctx.drawImage(c4Sprite, -18, -18, 36, 36);
    else { ctx.fillStyle = '#20262a'; ctx.fillRect(-13, -8, 26, 16); ctx.fillStyle = '#c5c7b2'; ctx.fillRect(-9, -5, 18, 3); ctx.fillStyle = urgent ? '#ff4d45' : '#e6c76b'; ctx.fillRect(-6, 2, 12, 3); ctx.fillStyle = '#0e1318'; ctx.fillRect(-3, -13, 6, 5); }
    ctx.fillStyle = '#fff0a3'; ctx.fillRect(-2, -19, 4, 4); ctx.restore();
    if (charge.labelT <= 0) { charge.labelT = 0.18; world.particles.text(charge.x, charge.y - charge.radius - 10, `${Math.max(0, charge.fuse).toFixed(1)}s`, urgent ? '#ff7068' : '#ffe49a', 12); }
  }
  for (const fx of world.c4Explosions) {
    if (!cam.inView(fx.x, fx.y, fx.radius + 30)) continue;
    const k = 1 - fx.life / fx.max; ctx.save(); ctx.translate(fx.x, fx.y); ctx.globalAlpha = 0.78 * (1 - k);
    ctx.fillStyle = '#ff9d2e'; ctx.beginPath(); ctx.arc(0, 0, fx.radius * (0.28 + k * 0.72), 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.95 * (1 - k); ctx.strokeStyle = '#ffe59a'; ctx.lineWidth = 8 * (1 - k) + 2; ctx.beginPath(); ctx.arc(0, 0, fx.radius * (0.3 + k * 0.7), 0, TAU); ctx.stroke(); ctx.restore();
  }
}

function resolveProjectiles() {
  for (const pr of world.projectiles.items) {
    if (!pr.active) continue;
    if (pr.kind === 'linear') {
      const near = world.spatial.query(pr.x, pr.y, pr.r + 24);
      for (let i = 0; i < near.length && pr.active; i++) {
        const e = near[i];
        if (!e.alive || pr.hitList.includes(e)) continue;
        const dx = e.x - pr.x, dy = e.y - pr.y, rr = e.r + pr.r;
        if (dx * dx + dy * dy > rr * rr) continue;
        pr.hitList.push(e);
        const consoleShot = pr.weaponId === 'console_log';
        const damageScale = consoleShot ? pr.damageMultiplier : 1;
        damageEnemy(e, pr.weapon.stats.damage * damageScale, pr.weaponId, pr.dx, pr.dy, pr.weapon.stats.knock ?? 140, { projectile: true });
        world.particles.burst(pr.x, pr.y, pr.color, 4, 200, 0.2, 1.8);
        if (pr.style === 'needle') {
          world.particles.burst(pr.x, pr.y, '#ff5c8a', 9, 260, 0.28, 2.4);
          world.particles.ring(pr.x, pr.y, '#ffb3c5', 26, 0.22, 2);
        }
        if (consoleShot) {
          pr.chainStep++;
          if (!pr.bounceToNearest(world.enemies)) { pr.active = false; break; }
          break;
        } else if (world.player.core.special?.beginnerLuck && pr.bounces > 0) {
          const a = Math.atan2(e.y - pr.y, e.x - pr.x) + (Math.random() - 0.5) * 1.2;
          pr.dx = Math.cos(a); pr.dy = Math.sin(a); pr.bounces--;
        } else if (pr.pierce-- <= 0) pr.active = false;
      }
    } else {
      const s = pr.weapon.stats;
      const near = world.spatial.query(pr.x, pr.y, pr.r + 24);
      for (let i = 0; i < near.length; i++) {
        const e = near[i];
        if (!e.alive) continue;
        const dx = e.x - pr.x, dy = e.y - pr.y, rr = e.r + pr.r;
        if (dx * dx + dy * dy > rr * rr) continue;
        if ((pr.hits.get(e) || 0) > world.time) continue;
        pr.hits.set(e, world.time + s.hitCd);
        const d = Math.hypot(dx, dy) || 1;
        damageEnemy(e, s.damage * (pr.movingBonus || 1), pr.weaponId, dx / d, dy / d, s.knock ?? 30);
      }
    }
  }
}

function hurtPlayer(e, damage = e.damage, impactX = e.x, impactY = e.y, alreadyHurt = false) {
  const p = world.player;
  if (!alreadyHurt && !p.hurt(damage)) return false;
  const dx = p.x - impactX, dy = p.y - impactY, d = Math.hypot(dx, dy) || 1;
  p.vx += (dx / d) * 380; p.vy += (dy / d) * 380;
  const knockScale = (1 - Math.min(0.96, Math.max(0, e.knockbackResistance || 0))) * e.def.knock;
  e.kx -= (dx / d) * 220 * knockScale; e.ky -= (dy / d) * 220 * knockScale;
  camera.shake(0.5); audio.hurt(); world.hurtT = 0.35;
  world.particles.burst(p.x, p.y, '#ff3b4e', 16, 320, 0.4, 2.2);
  world.bgGrid.impulse(p.x, p.y, 160, 7);
  if (p.hp <= 0) gameOver();
  return true;
}

world.resolveBossHazard = (boss, hazard) => {
  const p = world.player;
  if (!p || p.dead || Math.hypot(p.x - hazard.x, p.y - hazard.y) > hazard.radius + p.r) return;
  hurtPlayer(boss, hazard.damage, hazard.x, hazard.y);
};

function resolveBossProjectiles() {
  const p = world.player;
  if (!p || p.dead) return;
  for (const boss of world.enemies) {
    if (!boss.alive || !boss.def.boss) continue;
    for (const projectile of boss.bossProjectiles) {
      if (!projectile.active || Math.hypot(projectile.x - p.x, projectile.y - p.y) > projectile.r + p.r) continue;
      projectile.active = false;
      hurtPlayer(boss, projectile.damage, projectile.x, projectile.y);
      if (state === STATE.GAME_OVER) return;
    }
  }
}

// ---------- level up ----------
const DISABLED_ACTIVE_WEAPONS = new Set(['ak47']);

function choiceKey(c) { return `${c.type}:${c.id}`; }

function buildChoices(blocked = new Set()) {
  const p = world.player, pool = [];
  for (const w of p.weapons) if (w.level < MAX_WEAPON_LEVEL && !DISABLED_ACTIVE_WEAPONS.has(w.id)) pool.push({ type: 'upgrade', id: w.id });
  for (const id of Object.keys(WEAPONS)) if (!DISABLED_ACTIVE_WEAPONS.has(id) && !p.hasWeapon(id) && canAddWeapon(p.weapons, id)) pool.push({ type: 'new', id });
  for (const s of Object.values(PASSIVES)) if ((p.passives[s.id] || 0) < s.max) pool.push({ type: 'stat', id: s.id });
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const out = pool.filter((c) => !blocked.has(choiceKey(c))).slice(0, 3);
  while (out.length < 3) out.push({ type: 'heal', id: 'heal' });
  return out;
}

function weaponKindLabel(kind) {
  return kind === 'orbit' ? 'ÁREA' : kind === 'pulse' ? 'CONTROLE' : kind === 'ground' ? 'TERRENO' : kind === 'chain' ? 'SWITCH' : kind === 'random' ? 'ESPECIAL' : 'RANGED';
}

function compactWeaponGain(previous, next) {
  const gains = [];
  const add = (field, label, suffix = '') => {
    const delta = Number(next[field] || 0) - Number(previous?.[field] || 0);
    if (delta > 0) gains.push(`+${delta}${suffix} ${label}`);
  };
  add('damage', 'Dano'); add('count', 'Projétil'); add('pierce', 'Perfuração'); add('ricochets', 'Ricochete');
  add('speed', 'Velocidade'); add('range', 'Alcance', 'px');
  if (previous && next.cooldown < previous.cooldown) gains.push(`-${Math.round((1 - next.cooldown / previous.cooldown) * 100)}% Recarga`);
  if (previous && next.knock > previous.knock) gains.push(`+${next.knock - previous.knock} Recuo`);
  return gains.slice(0, 3).join(' · ') || 'Efeito especial aprimorado';
}

function passiveGain(def) {
  if (def.id === 'dano') return '+10% Dano / Antena';
  if (def.id === 'cadencia') return '+8% Cadência';
  if (def.id === 'velocidade') return '+8% Velocidade e -3% Dash';
  if (def.id === 'vida') return '+25 HP máximo';
  if (def.id === 'ima') return '+30% Magnetismo';
  if (def.id === 'critico') return '+0,45 HP/s · soft cap no nível 4+';
  if (def.id === 'dash') return '-12% Recarga do Dash';
  return 'Atributo aprimorado';
}

function cardFor(c) {
  const p = world.player;
  if (c.type === 'new') {
    const w = WEAPONS[c.id], next = getWeaponStats(c.id, 1);
    return { tag: `NOVA ARMA · ${weaponKindLabel(w.kind)}`, level: 'NOVO', gain: compactWeaponGain({}, next), iconImage: w.iconImage, name: w.name, desc: w.desc, color: w.color };
  }
  if (c.type === 'upgrade') {
    const w = WEAPONS[c.id], lv = p.weapons.find((x) => x.id === c.id).level;
    const previous = getWeaponStats(c.id, lv), next = getWeaponStats(c.id, lv + 1);
    return { tag: `UPGRADE DE ARMA · ${weaponKindLabel(w.kind)}`, level: `NÍVEL ${lv} → ${lv + 1}`, gain: compactWeaponGain(previous, next), iconImage: w.iconImage, name: w.name, desc: next.up || w.desc, color: w.color };
  }
  if (c.type === 'stat') {
    const s = PASSIVES[c.id], n = p.passives[s.id] || 0;
    return { tag: 'PASSIVA · ATRIBUTO', level: `NÍVEL ${n} → ${n + 1}`, gain: passiveGain(s), iconImage: s.iconImage, name: s.name, desc: s.desc, color: s.color };
  }
  return { tag: 'REPARO · RECUPERAÇÃO', level: 'INSTANTÂNEO', gain: '+40% HP', iconImage: '/assets/heal-pickup-pixel.png', name: 'Reparos de emergência', desc: 'Restaura parte da vida imediatamente.', color: '#7dff6a' };
}

function applyChoice(c) {
  const p = world.player;
  if (c.type === 'new') {
    if (!p.hasWeapon(c.id) && canAddWeapon(p.weapons, c.id)) p.addWeapon(c.id);
  }
  else if (c.type === 'upgrade') p.upgradeWeapon(c.id);
  else if (c.type === 'stat') p.applyPassive(PASSIVES[c.id]);
  else p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.4);
}

function openLevelUp() {
  state = STATE.LEVEL_UP;
  audio.levelUp();
  const choices = buildChoices();
  const level = world.player.level - world.pending + 1;
  levelModal.show(level, choices.map(cardFor), (i) => {
    applyChoice(choices[i]); audio.click();
    world.pending--;
    world.player.invuln = Math.max(world.player.invuln, 0.8);
    if (world.pending > 0) openLevelUp(); else { state = STATE.PLAYING; input.flush(); }
  }, (i) => {
    const blocked = new Set(choices.map(choiceKey));
    const replacement = buildChoices(blocked).find((c) => c.type !== 'heal' || !blocked.has(choiceKey(c)));
    if (!replacement) return null;
    choices[i] = replacement;
    return cardFor(replacement);
  });
}

// ---------- simulação (passo fixo) ----------
function simulate(dt) {
  const p = world.player;
  world.time += dt; world.tick++;
  const scoredSeconds = Math.floor(world.time);
  if (scoredSeconds > world.scoreTimeSecond) { addScore((scoredSeconds - world.scoreTimeSecond) * 10); world.scoreTimeSecond = scoredSeconds; }

  world.spatial.clear();
  for (const e of world.enemies) if (e.alive) world.spatial.insert(e);

  p.update(dt, input, world);

  // Overclock: raspar em inimigos durante o Dash
  if (p.dashing && !p.grazed) {
    const near = world.spatial.query(p.x, p.y, p.r + 60);
    for (const e of near) {
      const dx = e.x - p.x, dy = e.y - p.y, rr = p.r + e.r + 28;
      if (e.alive && dx * dx + dy * dy < rr * rr) { p.grazed = true; p.activateOverclock(world); break; }
    }
  }
  if (input.consume('ultimate')) { if (!p.activateUltimate(world)) hud.toast(p.ult >= 1 ? 'Ultimate pronta' : 'Ultimate carregando…'); }

  spawner(dt);
  for (const e of world.enemies) if (e.alive) { e.terrainSlow = onThermalPuddle(e) ? 0.75 : 1; e.signalSlowT = Math.max(0, (e.signalSlowT || 0) - dt); e.signalSlowAmount = e.signalSlowT > 0 ? (e.signalSlowAmount || 0) : 0; e.signalSlow = 1 - e.signalSlowAmount; e.update(dt, world); }
  updateB12Ultimate(dt);
  resolveBossProjectiles();
  updateEnemyProjectiles(dt);
  updateDirectorWave(dt);
  updateC4(dt);

  for (const e of world.enemies) {
    if (!e.alive) continue;
    if (p.busT > 0) {
      if (p.touchesBusEnemy(e) && world.time >= (p.busHitCooldowns.get(e.id) || 0)) {
        p.busHitCooldowns.set(e.id, world.time + 0.32);
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
        damageEnemy(e, p.core.special?.busDamage || 145, 'cavado_bus', dx / d, dy / d, 760);
        p.busFlashT = 0.16; audio.busImpact(); camera.shake(0.2);
        world.particles.burst(e.x, e.y, '#ffb347', 13, 390, 0.36, 2.6);
      }
      continue;
    }
    const dx = p.x - e.x, dy = p.y - e.y, rr = p.r + e.r - 3;
    if (dx * dx + dy * dy < rr * rr) {
      if (p.dashing) { p.rewardNoiaDashHit(e, world); continue; }
      if (p.isComeGay) {
        if (world.time >= (p.berserkHitCooldowns.get(e.id) || 0)) {
          p.berserkHitCooldowns.set(e.id, world.time + 0.28);
          const d = Math.hypot(dx, dy) || 1;
          damageEnemy(e, p.core.special?.berserkDamage || 165, 'comegay', dx / d, dy / d, 980);
          world.particles.burst(e.x, e.y, '#ff5ccc', 10, 360, 0.34, 2.6);
        }
        continue;
      }
      const contactDamage = e.def.boss ? p.maxHp * 0.3 : e.damage;
      const hurt = p.hurt(contactDamage);
      if (hurt === 'stumble') {
        hud.toast('TROPEÇOU!'); camera.shake(0.7); world.particles.text(p.x, p.y - 24, 'TROPEÇOU!', '#d7ff28', 18); world.particles.burst(p.x, p.y, '#d7ff28', 24, 420, 0.5, 3);
        for (const other of world.enemies) { const ox = other.x - p.x, oy = other.y - p.y; if (other.alive && ox * ox + oy * oy < 70 * 70) damageEnemy(other, 22, 'tropecou', ox / (Math.hypot(ox, oy) || 1), oy / (Math.hypot(ox, oy) || 1), 300); }
      } else if (hurt) { hurtPlayer(e, contactDamage, e.x, e.y, true); if (state === STATE.GAME_OVER) return; }
    }
  }

  p.updateWeapons(dt, world);
  updateSpecialEffects(dt);
  for (const pr of world.projectiles.items) if (pr.active) pr.update(dt, world);
  resolveProjectiles();
  updateFatalErrors(dt);
  world.pickups.update(dt, world);

  for (let i = world.enemies.length - 1; i >= 0; i--) {
    if (!world.enemies[i].alive) {
      world.enemyPool.push(world.enemies[i]);
      world.enemies[i] = world.enemies[world.enemies.length - 1]; world.enemies.pop();
    }
  }

  advanceWaveIfCleared();

  camera.follow(p.x, p.y, dt);
  world.bgGrid.update();
  if (world.pending > 0 && state === STATE.PLAYING) openLevelUp();
}

function update(dt) {
  if (state === STATE.PLAYING) simulate(dt);
  else if (state === STATE.MENU || state === STATE.GAME_OVER) world.bgGrid.update();
}

// ---------- render ----------
let menuT = 0;
function vignette(color, alpha) {
  const w = camera.w, h = camera.h, key = `${w}x${h}|${color}`;
  let g = vignetteCache.get(key);
  if (!g) {
    g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, color);
    if (vignetteCache.size > 16) vignetteCache.clear();
    vignetteCache.set(key, g);
  }
  ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
}

function drawDirectorWave(ctx) {
  const wave = world.directorWave;
  if (!wave) return;
  const pulse = 1 + Math.sin(wave.t * 42) * 0.035;
  ctx.save(); ctx.translate(wave.x, wave.y); ctx.scale(pulse, pulse);
  ctx.globalAlpha = Math.max(0, 1 - wave.t / wave.duration);
  ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 7; ctx.setLineDash([10, 7]);
  ctx.beginPath(); ctx.arc(0, 0, wave.radius, 0, TAU); ctx.stroke();
  ctx.globalAlpha *= 0.45; ctx.strokeStyle = '#d87945'; ctx.lineWidth = 15; ctx.setLineDash([4, 12]);
  ctx.beginPath(); ctx.arc(0, 0, wave.radius - 8, 0, TAU); ctx.stroke();
  ctx.restore(); ctx.setLineDash([]); ctx.globalAlpha = 1;
}

function handleGlobalInput() {
  if (input.consume('mute')) toggleMute();
  if (input.consume('pause')) { if (state === STATE.PLAYING) pauseGame(); else if (state === STATE.PAUSED) resume(); }
  if (state !== STATE.PLAYING) { input.consume('dash'); input.consume('ultimate'); }
}

function render(real) {
  handleGlobalInput();
  const frozen = state === STATE.PAUSED || state === STATE.LEVEL_UP;
  if (!frozen) { world.particles.update(real); camera.update(real); }

  if (state === STATE.MENU) {
    menuT += real;
    camera.snap(ARENA.w / 2 + Math.cos(menuT * 0.15) * 300, ARENA.h / 2 + Math.sin(menuT * 0.2) * 300);
    if (Math.random() < real * 2.5) {
      const x = camera.x + (Math.random() - 0.5) * camera.worldW, y = camera.y + (Math.random() - 0.5) * camera.worldH;
      world.bgGrid.impulse(x, y, 260, 14);
      world.particles.ring(x, y, Math.random() < 0.5 ? '#00f0ff' : '#ff2bd6', 120, 0.8, 3);
    }
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#04050c'; ctx.fillRect(0, 0, camera.w, camera.h);
  camera.begin(ctx);
  world.office.draw(ctx, camera);
  world.bgGrid.draw(ctx, camera);
  drawDirectorWave(ctx);
  drawSpecialEffects(ctx, camera);
  drawC4(ctx, camera);
  const p = world.player;
  if (p) {
    world.pickups.draw(ctx, camera);
    world.projectiles.draw(ctx, camera);
    drawEnemyProjectiles(ctx, camera);
    for (const e of world.enemies) if (e.alive && camera.inView(e.x, e.y, e.def.boss ? e.r * 1.5 : 40)) e.draw(ctx, world);
    drawFatalErrors(ctx, camera);
    p.draw(ctx, world.time);
    drawPlayerHpBar(ctx, p, real);
  }
  world.particles.draw(ctx, camera);
  camera.end(ctx);

  if (world.b12FlashT > 0) {
    const flashAlpha = Math.max(0, Math.min(1, world.b12FlashT / (world.b12FlashDuration || 1)));
    ctx.globalAlpha = flashAlpha; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, camera.w, camera.h); ctx.globalAlpha = 1;
  }
  if (p) {
    if (p.oc > 0) vignette('rgba(255,179,0,1)', 0.22 * Math.min(1, p.oc));
    if (p.diabeticT > 0) vignette('rgba(255,92,138,1)', 0.018 + (0.5 + 0.5 * Math.sin(world.time * 10)) * 0.026);
    if (world.hurtT > 0) { vignette('rgba(255,30,60,1)', Math.min(0.6, world.hurtT * 1.6)); world.hurtT -= real; }
    if (world.pulseT > 0) {
      const k = 1 - world.pulseT / 0.55;
      ctx.strokeStyle = '#ffb300'; ctx.globalAlpha = world.pulseT / 0.55; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(camera.w / 2, camera.h / 2, k * Math.max(camera.w, camera.h) * 0.75, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1; world.pulseT -= real;
    }
    hud.update(world, world.loop.fps);
  }
  mobileControls.update();
}

function drawPlayerHpBar(ctx, p, real) {
  if (world.hpBarLastHp !== null && p.hp < world.hpBarLastHp) world.hpBarFlash = 0.36;
  world.hpBarLastHp = p.hp;
  world.hpBarFlash = Math.max(0, world.hpBarFlash - real);
  const width = 48, height = 6, ratio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
  const x = p.x - width / 2, y = p.y - (p.core?.id === 'be12' ? p.b12RenderExtent : p.visualExtent) - 13;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = 'rgba(2,5,12,.94)'; ctx.fillRect(x - 2, y - 12, width + 4, height + 15);
  ctx.font = 'bold 8px ui-monospace,monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  ctx.fillStyle = world.hpBarFlash > 0 ? '#fff' : '#f4f8ff';
  ctx.fillText(`${Math.max(0, Math.ceil(p.hp))}/${Math.max(1, Math.ceil(p.maxHp))}`, p.x, y - 1);
  ctx.fillStyle = '#1b2632'; ctx.fillRect(x, y, width, height);
  ctx.fillStyle = world.hpBarFlash > 0 ? '#fff1f1' : ratio > 0.5 ? '#59ef9b' : ratio > 0.25 ? '#ffd34d' : '#ff4055';
  ctx.fillRect(x + 1, y + 1, Math.max(0, (width - 2) * ratio), height - 2);
  ctx.strokeStyle = world.hpBarFlash > 0 ? '#fff' : '#e8f4ff'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  ctx.restore();
}

// ---------- bootstrap ----------
function sendPresenceHeartbeat() {
  const player = world.player;
  void NetworkProfile.sendHeartbeat({
    state,
    scenario: player ? (world.office.scenario?.name || '') : '',
    wave: player ? world.wave : 0,
    level: player ? player.level : 0,
    kills: player ? world.kills : 0,
    score: player ? world.score : 0,
    elapsedSeconds: player ? Math.floor(world.time) : 0,
  });
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (document.querySelector('.auth-screen:not(.hidden)')) {
    if (e.code === 'Enter') e.preventDefault();
    return;
  }
  if (state === STATE.MENU && e.code === 'Enter') { audio.resume(); startRun(); }
  else if (state === STATE.GAME_OVER && world.gameOverReady && (e.code === 'Enter' || e.code === 'KeyR')) startRun();
});
window.addEventListener('pointerdown', () => audio.resume());
window.addEventListener('keydown', () => audio.resume());
window.addEventListener('blur', () => { pauseGame(); sendPresenceHeartbeat(); });
window.addEventListener('focus', sendPresenceHeartbeat);
window.addEventListener('pageshow', sendPresenceHeartbeat);
document.addEventListener('visibilitychange', sendPresenceHeartbeat);

world.loop = new GameLoop(update, render);
screens.showMenu(startRun);
setInterval(sendPresenceHeartbeat, 12000);
world.loop.start();
window.__rebundacia = { world, STATE, get state() { return state; } }; // depuração no console
