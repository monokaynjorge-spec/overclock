const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const spriteCache = new Map();
const ARGB_COLORS = ['#ff304f', '#ff7a2f', '#ffe04a', '#7dff45', '#32f5d2', '#38c7ff', '#5878ff', '#9b5cff', '#ed4dff', '#ff4da6', '#ff5f73', '#d6ff4a'];
const coolerRgbCache = { source: null, frames: [] };

function prepareCoolerRgbFrames(image) {
  if (coolerRgbCache.source === image && coolerRgbCache.frames.length === ARGB_COLORS.length) return;
  if (!image?.naturalWidth || !image?.naturalHeight || typeof document === 'undefined') return;
  const width = image.naturalWidth, height = image.naturalHeight;
  const source = document.createElement('canvas'); source.width = width; source.height = height;
  const sourceCtx = source.getContext('2d'); sourceCtx.imageSmoothingEnabled = false; sourceCtx.drawImage(image, 0, 0);
  coolerRgbCache.source = image;
  coolerRgbCache.frames = ARGB_COLORS.map((color) => {
    const frame = document.createElement('canvas'); frame.width = width; frame.height = height;
    const frameCtx = frame.getContext('2d'); frameCtx.imageSmoothingEnabled = false;
    frameCtx.drawImage(source, 0, 0);
    frameCtx.globalCompositeOperation = 'source-in'; frameCtx.fillStyle = color; frameCtx.fillRect(0, 0, width, height);
    frameCtx.globalCompositeOperation = 'source-over';
    return frame;
  });
}

function coolerRgbFrame(image) {
  prepareCoolerRgbFrames(image);
  if (coolerRgbCache.source !== image || !coolerRgbCache.frames.length) return null;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const index = Math.floor(now / 80) % coolerRgbCache.frames.length;
  return { canvas: coolerRgbCache.frames[index], index };
}
const VISUALS = {
  insulina: { width: 24, height: 8 },
  arremesso_aleatorio: { width: 34, height: 28 },
  cigarros_noia: { width: 42, height: 8 },
  muito_na_pouca: { width: 30, height: 20 },
  console_log: { width: 88, height: 38 },
  sentada: { size: 11 },
  cooler_rgb: { size: 13 },
  ak47: { width: 22, height: 6 },
};

export class Projectile {
  constructor() { this.active = false; this.kind = ''; this.hitList = []; this.hits = new Map(); this.weapon = null; this.sprite = null; this.style = ''; this.spinAngle = 0; this.homingTarget = null; this.homingSteerT = 0; this.homingRange = 0; }
  _loadSprite(path) {
    if (spriteCache.has(path)) return spriteCache.get(path);
    const img = new Image(); img.decoding = 'async';
    if (path.includes('cooler-rgb-pixel')) img.onload = () => prepareCoolerRgbFrames(img);
    img.src = path; spriteCache.set(path, img);
    if (path.includes('cooler-rgb-pixel') && img.complete) prepareCoolerRgbFrames(img);
    return img;
  }
  initLinear(x, y, ang, w, color, item = null, extraBounces = 0, sprite = null, style = '') {
    const s = w.stats, v = VISUALS[w.id] || {};
    this.active = true; this.kind = 'linear'; this.weapon = w; this.weaponId = w.id; this.style = style;
    this.x = x; this.y = y; this.dx = Math.cos(ang); this.dy = Math.sin(ang);
    this.speed = s.speed; this.life = s.life; this.pierce = s.pierce; this.color = color; this.item = item; this.bounces = extraBounces; this.sprite = sprite ? this._loadSprite(sprite) : null;
    this.ricochetsLeft = this.weaponId === 'console_log' ? (s.ricochets || 0) : 0; this.bounceRange = this.weaponId === 'console_log' ? (s.bounceRange || 0) : 0; this.obstaclePasses = Math.max(0, s.pierce || 0) + (this.ricochetsLeft > 0 ? 1 : 0); this.chainStep = 0; this.damageScale = 1;
    this.visualScale = this.weaponId === 'console_log' ? (s.projectileScale || 0.5) : 1;
    if (this.ricochetsLeft > 0) this.life += this.ricochetsLeft * (this.bounceRange / Math.max(1, this.speed)) * 1.5 + 0.18;
    this.homingTarget = null; this.homingSteerT = this.weaponId === 'cigarros_noia' ? Math.min(this.life * 0.82, 0.95) : 0;
    this.homingRange = this.weaponId === 'cigarros_noia' ? Math.min(s.range || 600, 720) : 0;
    this.r = Math.max(4, Math.min(11, s.projectileRadius || 5)); this.drawWidth = v.width || 24; this.drawHeight = v.height || 12; this.hitList.length = 0; this.trailT = 0;
  }
  initOrbit(w, ang, color, sprite = null, style = '') {
    const v = VISUALS[w.id] || {};
    this.active = true; this.kind = 'orbit'; this.weapon = w; this.weaponId = w.id; this.style = style;
    this.homingTarget = null; this.homingSteerT = 0; this.homingRange = 0;
    this.ang = ang; this.color = color; this.r = v.size || w.stats.size || 8; this.x = 0; this.y = 0; this.hits.clear(); this.spinAngle = 0; this.sprite = sprite ? this._loadSprite(sprite) : null;
  }
  bounceToNearest(enemies) {
    if (this.weaponId !== 'console_log' || this.ricochetsLeft <= 0) return false;
    let target = null, bestDistanceSq = this.bounceRange * this.bounceRange;
    for (const enemy of enemies) {
      if (!enemy.alive || this.hitList.includes(enemy)) continue;
      const dx = enemy.x - this.x, dy = enemy.y - this.y, distanceSq = dx * dx + dy * dy;
      if (distanceSq <= bestDistanceSq) { bestDistanceSq = distanceSq; target = enemy; }
    }
    if (!target) return false;
    const distance = Math.sqrt(bestDistanceSq);
    if (distance > 0) { this.dx = (target.x - this.x) / distance; this.dy = (target.y - this.y) / distance; }
    this.ricochetsLeft--;
    return true;
  }
  get damageMultiplier() { return this.chainStep === 0 ? 1 : this.chainStep === 1 ? 0.8 : 0.65; }
  update(dt, world) {
    if (this.kind === 'linear') {
      if (this.weaponId === 'cigarros_noia' && this.homingSteerT > 0 && world.nearestEnemy) {
        this.homingSteerT = Math.max(0, this.homingSteerT - dt);
        let target = this.homingTarget;
        let tx = target?.x - this.x, ty = target?.y - this.y;
        const range = this.homingRange || 600;
        if (!target?.alive || tx * tx + ty * ty > range * range) {
          target = world.nearestEnemy(this.x, this.y, range);
          this.homingTarget = target;
          tx = target?.x - this.x; ty = target?.y - this.y;
        }
        if (target?.alive) {
          const distance = Math.hypot(tx, ty) || 1;
          const forward = tx * this.dx + ty * this.dy;
          // Depois de ultrapassar o alvo, encerra a busca em vez de fazer meia-volta/órbita.
          if (forward < -Math.max(20, this.speed * dt * 1.4)) {
            this.homingTarget = null; this.homingSteerT = 0;
          } else if (distance > target.r + this.r + 5) {
            const lead = Math.min(0.3, distance / Math.max(1, this.speed) * 0.45);
            const aimX = target.x + ((target.vx || 0) + (target.kx || 0)) * lead;
            const aimY = target.y + ((target.vy || 0) + (target.ky || 0)) * lead;
            const wanted = Math.atan2(aimY - this.y, aimX - this.x);
            const current = Math.atan2(this.dy, this.dx);
            const delta = Math.atan2(Math.sin(wanted - current), Math.cos(wanted - current));
            const angle = current + clamp(delta, -5.2 * dt, 5.2 * dt);
            this.dx = Math.cos(angle); this.dy = Math.sin(angle);
          }
        }
      }
      const oldX = this.x, oldY = this.y;
      this.x += this.dx * this.speed * dt; this.y += this.dy * this.speed * dt; this.life -= dt; this.trailT -= dt;
      if (world.office?.segmentHitsObstacle(oldX, oldY, this.x, this.y, this.r)) {
        if (this.obstaclePasses > 0) this.obstaclePasses--;
        else this.active = false;
      }
      if (!this.sprite && !this.style && this.trailT <= 0) { this.trailT = 0.035; world.particles.trail(this.x, this.y, this.color, 2.6, 0.2); }
      const a = world.arena;
      if (this.life <= 0) this.active = false;
      if (this.x < this.r || this.x > a.w - this.r) { if (this.bounces > 0) { this.x = Math.min(Math.max(this.x, this.r), a.w - this.r); this.dx *= -1; this.bounces--; } else this.active = false; }
      if (this.y < this.r || this.y > a.h - this.r) { if (this.bounces > 0) { this.y = Math.min(Math.max(this.y, this.r), a.h - this.r); this.dy *= -1; this.bounces--; } else this.active = false; }
    } else {
      const s = this.weapon.stats, p = world.player;
      const moving = p.walkMoving || p.dashing;
      const rotationBonus = this.weaponId === 'cooler_rgb' && moving ? 1.25 : 1;
      if (this.weaponId === 'cooler_rgb') this.spinAngle = (this.spinAngle + dt * (20 * rotationBonus)) % TAU;
      this.ang = (this.ang + s.spin * rotationBonus * dt) % TAU;
      const scale = this.weaponId === 'sentada' ? p.r / 12 : 1;
      this.movingBonus = this.weaponId === 'cooler_rgb' && moving ? 1.15 : 1;
      this.r = ((VISUALS[this.weaponId] || {}).size || s.size || 8) * scale;
      this.x = p.x + Math.cos(this.ang) * s.radius * scale; this.y = p.y + Math.sin(this.ang) * s.radius * scale;
      if (!this.sprite && !this.style) world.particles.trail(this.x, this.y, this.color, 3.2, 0.16);
      if (this.hits.size > 64) for (const [e, t] of this.hits) if (t < world.time || !e.alive) this.hits.delete(e);
    }
  }
  draw(ctx) {
    if (this.kind === 'linear') this.drawLinear(ctx);
    else this.drawOrbit(ctx);
  }
  drawLinear(ctx) {
    const angle = Math.atan2(this.dy, this.dx);
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(angle); ctx.imageSmoothingEnabled = false;
    if (this.style === 'codeBlock') {
      ctx.scale(this.visualScale || 0.5, this.visualScale || 0.5);
      ctx.fillStyle = 'rgba(0,0,0,.48)'; ctx.fillRect(-41, -16, 86, 36);
      ctx.fillStyle = '#071c18'; ctx.fillRect(-44, -19, 86, 36);
      ctx.fillStyle = '#56f0ae'; ctx.fillRect(-44, -19, 86, 4);
      ctx.fillStyle = '#173b32'; ctx.fillRect(-41, -12, 80, 25);
      ctx.font = '8px ui-monospace,monospace'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#92f8c9'; ctx.fillText('while(true) {', -37, -7);
      ctx.fillStyle = '#ffe17a'; ctx.fillText('  console.log()', -37, 1);
      ctx.fillStyle = '#82d7ff'; ctx.fillText('  print("XP")', -37, 9);
      ctx.fillStyle = '#92f8c9'; ctx.fillText('}', -37, 16);
      ctx.strokeStyle = '#9bffcf'; ctx.lineWidth = 1.5; ctx.strokeRect(-44, -19, 86, 36);
    } else if (this.sprite?.complete && this.sprite.naturalWidth && (this.weaponId === 'cigarros_noia' || this.weaponId === 'arremesso_aleatorio' || this.weaponId === 'muito_na_pouca')) {
      const ratio = this.sprite.naturalWidth / this.sprite.naturalHeight;
      const maxW = this.weaponId === 'cigarros_noia' ? 42 : this.weaponId === 'muito_na_pouca' ? 30 : 34;
      const maxH = this.weaponId === 'cigarros_noia' ? 8 : this.weaponId === 'muito_na_pouca' ? 20 : 28;
      const dw = ratio >= 1 ? maxW : maxH * ratio;
      const dh = ratio >= 1 ? maxW / ratio : maxH;
      ctx.drawImage(this.sprite, -dw / 2, -dh / 2, dw, dh);
    } else if (this.style === 'vitaminB12' && this.sprite?.complete && this.sprite.naturalWidth) {
      const ratio = this.sprite.naturalWidth / this.sprite.naturalHeight, dw = ratio >= 1 ? 34 : 24 * ratio, dh = ratio >= 1 ? 34 / ratio : 24;
      ctx.drawImage(this.sprite, -dw / 2, -dh / 2, dw, dh);
    } else if (this.style === 'vitaminB12') {
      ctx.fillStyle = '#34134e'; ctx.fillRect(-13, -6, 27, 13);
      ctx.fillStyle = '#f4d7ff'; ctx.fillRect(-11, -4, 23, 9);
      ctx.fillStyle = '#c65aff'; ctx.fillRect(-2, -4, 14, 9);
      ctx.fillStyle = '#8b37c7'; ctx.fillRect(8, -4, 5, 9);
      ctx.fillStyle = '#fff'; ctx.fillRect(-9, -3, 6, 3);
      ctx.fillStyle = '#f3bdff'; ctx.fillRect(0, -2, 4, 5);
    } else if (this.style === 'akBullet') {
      ctx.fillStyle = '#ffe9a1'; ctx.fillRect(-10, -1, 13, 2);
      ctx.fillStyle = '#f0a62f'; ctx.fillRect(3, -2, 7, 4);
      ctx.fillStyle = '#fff7cf'; ctx.fillRect(-13, -1, 3, 2);
    } else if (this.style === 'cigarette') {
      ctx.fillStyle = '#f0eee2'; ctx.strokeStyle = '#6b6470'; ctx.lineWidth = 1; ctx.fillRect(-11, -2.5, 17, 5); ctx.strokeRect(-11, -2.5, 17, 5);
      ctx.fillStyle = '#d69555'; ctx.fillRect(6, -2.5, 5, 5); ctx.fillStyle = '#ff482d'; ctx.fillRect(-12, -2.5, 2, 5);
    } else if (this.style === 'needle') {
      ctx.fillStyle = '#ffd2df'; ctx.strokeStyle = '#6c4a5a'; ctx.lineWidth = 1; ctx.fillRect(-8, -3, 13, 6); ctx.strokeRect(-8, -3, 13, 6);
      ctx.fillStyle = '#ff5c8a'; ctx.fillRect(-10, -4, 3, 8); ctx.strokeRect(-10, -4, 3, 8); ctx.strokeStyle = '#d6dce4'; ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(14, 0); ctx.stroke();
    } else if (this.style === 'rainbowFlag') {
      const colors = ['#e51d35', '#f58b24', '#f5d338', '#50b848', '#2c8ed6', '#7546a8'];
      ctx.fillStyle = '#6b5a4a'; ctx.fillRect(-11, -9, 2, 18); colors.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(-9, -9 + i * 3, 17, 3); });
      ctx.strokeStyle = '#4a3d35'; ctx.strokeRect(-9, -9, 17, 18);
    } else if (this.sprite?.complete && this.sprite.naturalWidth) {
      const ratio = this.sprite.naturalWidth / this.sprite.naturalHeight, dw = ratio >= 1 ? this.drawWidth : this.drawHeight * ratio, dh = ratio >= 1 ? this.drawWidth / ratio : this.drawHeight;
      ctx.drawImage(this.sprite, -dw / 2, -dh / 2, dw, dh);
    } else {
      ctx.strokeStyle = this.color; ctx.globalAlpha = 0.3; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(0, 0); ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.restore();
    if (this.item && !(this.sprite?.complete && this.sprite.naturalWidth)) this.drawRandomItem(ctx, angle);
  }
  drawRandomItem(ctx, angle) {
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(angle); ctx.fillStyle = this.color; ctx.strokeStyle = '#243018'; ctx.lineWidth = 1.3; ctx.beginPath();
    if (this.item === 'grampeador') ctx.rect(-7, -3, 14, 6);
    else if (this.item === 'caneca') { ctx.arc(0, 0, 5, 0, TAU); ctx.rect(4, -3, 5, 6); }
    else { ctx.moveTo(-6, -5); ctx.lineTo(6, 0); ctx.lineTo(-6, 5); ctx.closePath(); }
    ctx.fill(); ctx.stroke(); ctx.restore();
  }
  drawOrbit(ctx) {
    ctx.save(); ctx.translate(this.x, this.y); ctx.rotate(this.ang); ctx.imageSmoothingEnabled = false;
    if (this.weaponId === 'cooler_rgb') {
      const cached = this.sprite?.complete && this.sprite.naturalWidth ? coolerRgbFrame(this.sprite) : null;
      if (cached) {
        const size = Math.max(26, this.r * 2.85);
        const ratio = this.sprite.naturalWidth / this.sprite.naturalHeight;
        const dw = ratio >= 1 ? size : size * ratio, dh = ratio >= 1 ? size / ratio : size;
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const pulse = 1 + Math.sin(now * 0.012) * 0.06;
        ctx.save();
        ctx.globalAlpha = 0.14; ctx.fillStyle = ARGB_COLORS[cached.index];
        ctx.beginPath(); ctx.arc(0, 0, size * 0.7 * pulse, 0, TAU); ctx.fill();
        ctx.globalAlpha = 0.1; ctx.beginPath(); ctx.arc(0, 0, size * 0.92 * pulse, 0, TAU); ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.rotate(this.spinAngle);
        ctx.drawImage(cached.canvas, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();
      }
    } else if (this.sprite?.complete && this.sprite.naturalWidth && this.weaponId === 'sentada') {
      const size = Math.max(18, Math.min(24, this.r * 1.65)), ratio = this.sprite.naturalWidth / this.sprite.naturalHeight;
      const dw = ratio >= 1 ? size : size * ratio, dh = ratio >= 1 ? size / ratio : size;
      ctx.drawImage(this.sprite, -dw / 2, -dh / 2, dw, dh);
    } else if (this.style === 'underwear') {
      ctx.fillStyle = '#e8324e'; ctx.strokeStyle = '#6f1e32'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-13, -8); ctx.lineTo(13, -8); ctx.lineTo(10, 8); ctx.lineTo(3, 8); ctx.lineTo(0, 2); ctx.lineTo(-3, 8); ctx.lineTo(-10, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffd2db'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-11, -5); ctx.lineTo(11, -5); ctx.stroke();
    } else if (this.style === 'rainbowFlag') {
      const colors = ['#e51d35', '#f58b24', '#f5d338', '#50b848', '#2c8ed6', '#7546a8']; ctx.fillStyle = '#6b5a4a'; ctx.fillRect(-12, -12, 2, 24); colors.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(-10, -12 + i * 4, 18, 4); });
    } else if (this.sprite?.complete && this.sprite.naturalWidth) {
      const size = Math.max(24, this.r * 2.8), ratio = this.sprite.naturalWidth / this.sprite.naturalHeight, dw = ratio >= 1 ? size : size * ratio, dh = ratio >= 1 ? size / ratio : size; ctx.drawImage(this.sprite, -dw / 2, -dh / 2, dw, dh);
    } else {
      ctx.fillStyle = '#1a0d00'; ctx.strokeStyle = this.color; ctx.beginPath(); ctx.arc(0, 0, this.r, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
}
export class ProjectilePool {
  constructor(n = 600) { this.items = Array.from({ length: n }, () => new Projectile()); this.cursor = 0; }
  acquire() { const a = this.items, n = a.length; for (let k = 0; k < n; k++) { const i = (this.cursor + k) % n; if (!a[i].active) { this.cursor = (i + 1) % n; return a[i]; } } return null; }
  clear() { for (const p of this.items) p.active = false; }
  draw(ctx, cam) { for (const p of this.items) if (p.active && cam.inView(p.x, p.y, 36)) p.draw(ctx); }
}
