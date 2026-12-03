const TAU = Math.PI * 2;
const DROP_ICONS = {
  drop1: '/assets/xp-drop1.png',
  drop2: '/assets/xp-drop2.png',
  heal: '/assets/heal-pickup-pixel.png',
  coin: '/assets/custom/coin-gold.png',
};
const iconCache = new Map();
export function restoreHealth(player, amount = 20) {
  const before = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + Math.max(0, amount));
  return player.hp - before;
}
const loadIcon = (path) => {
  if (iconCache.has(path)) return iconCache.get(path);
  const img = new Image(); img.decoding = 'async'; img.src = path; iconCache.set(path, img); return img;
};

export class Pickup {
  constructor() { this.active = false; }
  init(type, x, y, value) {
    this.active = true; this.type = type; this.x = x; this.y = y; this.value = value;
    const a = Math.random() * TAU, s = 50 + Math.random() * 90;
    this.vx = Math.cos(a) * s; this.vy = Math.sin(a) * s;
    this.attracted = false; this.spd = 0; this.t = Math.random() * 6;
    this.color = type === 'coin' ? '#ffd43b' : value >= 10 ? '#ffe14a' : value >= 3 ? '#7dff6a' : '#00f0ff';
    this.iconPath = type === 'coin' ? DROP_ICONS.coin : type === 'heal' ? DROP_ICONS.heal : value < 3 ? DROP_ICONS.drop1 : DROP_ICONS.drop2;
    this.icon = loadIcon(this.iconPath);
    this.size = type === 'coin' ? 14 : type === 'heal' ? 26 : value < 3 ? 18 : 22;
  }
  update(dt, world) {
    const p = world.player;
    this.t += dt;
    let dx = p.x - this.x, dy = p.y - this.y, d2 = dx * dx + dy * dy;
    const m = p.magnet * (this.type === 'coin' ? 2 : 1);
    if (!this.attracted && d2 < m * m) { this.attracted = true; this.spd = this.type === 'coin' ? 100 : 180; }
    if (this.attracted) {
      this.spd = Math.min(this.type === 'coin' ? 520 : 1200, this.spd + (this.type === 'coin' ? 850 : 2200) * dt);
      const d = Math.sqrt(d2) || 1, step = this.spd * dt;
      if (d <= p.r + 8 + step) { this.active = false; world.collectPickup(this); return; }
      this.x += (dx / d) * step; this.y += (dy / d) * step;
    } else {
      this.x += this.vx * dt; this.y += this.vy * dt;
      const f = Math.exp(-5 * dt); this.vx *= f; this.vy *= f;
    }
  }
  draw(ctx) {
    const bob = Math.sin(this.t * 6) * 1.2;
    if (this.icon?.complete && this.icon.naturalWidth) {
      const ratio = this.icon.naturalWidth / this.icon.naturalHeight;
      const maxW = this.size * 1.8, maxH = this.size * 1.35;
      const dw = ratio >= 1 ? maxW : maxH * ratio, dh = ratio >= 1 ? maxW / ratio : maxH;
      ctx.save(); ctx.translate(this.x, this.y + bob); ctx.imageSmoothingEnabled = false; ctx.drawImage(this.icon, -dw / 2, -dh / 2, dw, dh); ctx.restore();
      return;
    }
    const s = this.size * 0.32 + bob * 0.15;
    ctx.beginPath(); ctx.moveTo(this.x, this.y - s * 1.3); ctx.lineTo(this.x + s, this.y); ctx.lineTo(this.x, this.y + s * 1.3); ctx.lineTo(this.x - s, this.y); ctx.closePath();
    ctx.fillStyle = this.color; ctx.fill();
  }
}

export class PickupPool {
  constructor(n = 800, max = 4000) { this.items = Array.from({ length: n }, () => new Pickup()); this.cursor = 0; this.max = Math.max(n, max); }
  acquire() {
    const a = this.items, n = a.length;
    for (let k = 0; k < n; k++) {
      const i = (this.cursor + k) % n;
      if (!a[i].active) { this.cursor = (i + 1) % n; return a[i]; }
    }
    if (a.length < this.max) {
      const pickup = new Pickup();
      a.push(pickup);
      this.cursor = 0;
      return pickup;
    }
    return null;
  }
  clear() { for (const p of this.items) p.active = false; }
  update(dt, world) { for (const p of this.items) if (p.active) p.update(dt, world); }
  draw(ctx, cam) { for (const p of this.items) if (p.active && cam.inView(p.x, p.y, 20)) p.draw(ctx); }
}
