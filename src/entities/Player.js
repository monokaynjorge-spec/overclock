import { WEAPONS, MAX_WEAPON_LEVEL, getWeaponStats } from '../data/weapons.js';
import { NOIA_ULTIMATE_LEVELS } from '../data/classes.js';

const TAU = Math.PI * 2;
export const PLAYER_RENDER_SCALE = 4.8;
const PLAYER_RADIUS = 18;
const BUS_HALF_WIDTH = 24;
const BUS_HALF_LENGTH = 36;
const BUS_DRAW_WIDTH = 64;
const BUS_DRAW_LENGTH = 96;
const BUS_LOCAL_FORWARD_ANGLE = 0.72;
const B12_RENDER_MULTIPLIER = 1.18;
const B12_NECK_RATIO = 0.36;
const B12_HEAD_CROP = { x: 34, y: 8, w: 51, h: 67 };
const B12_HEAD_CENTER_X_RATIO = 0.473;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function drawNoiaAura(ctx, time, r, form, level) {
  const cell = Math.max(2, Math.round(r * 0.22));
  const palette = form.aura;
  const phase = Math.floor(time * 12);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = Math.min(1, 0.68 + level * 0.045);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9 + level; i++) {
      const drift = Math.sin(time * 8 + i * 0.9 + side) * r * 0.32;
      const yBase = -r * 2.05 + i * r * 0.37;
      const rise = ((phase * 2 + i * 5) % (13 + level)) * cell;
      const x = side * (r * 1.2 + Math.abs(drift));
      const y = yBase - rise * 0.18;
      ctx.fillStyle = palette[(i + phase + (side > 0 ? 1 : 0)) % palette.length];
      ctx.fillRect(Math.round(x / cell) * cell, Math.round(y / cell) * cell, cell * (1 + (i % 3 === 0)), cell * (1 + (i % 4 === 0)));
    }
  }
  for (let i = 0; i < 9 + level * 2; i++) {
    const side = i % 2 ? 1 : -1;
    const cycle = (time * 52 + i * 13) % (r * 5.2);
    const y = r * 2.35 - cycle;
    const x = side * (r * 1.35 + (0.35 + 0.55 * Math.abs(Math.sin(time * 5 + i * 2.2))) * r);
    const size = cell * (i % 3 === 0 ? 2 : 1);
    ctx.fillStyle = palette[(i + phase) % palette.length];
    ctx.fillRect(Math.round(x / cell) * cell, Math.round(y / cell) * cell, size, size);
  }
  if (form.lightning) {
    const arcs = 3 + Math.min(2, Math.floor(level / 3));
    for (let i = 0; i < arcs; i++) {
      const side = i % 2 ? 1 : -1, seed = Math.floor(time * 9) + i * 7;
      const x = side * r * (1.05 + (i % 3) * 0.18), y = -r * (1.7 - (i % 2) * 0.48);
      ctx.strokeStyle = palette[(i + seed) % palette.length]; ctx.lineWidth = cell; ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - side * cell * 1.5, y + cell * 2); ctx.lineTo(x + side * cell, y + cell * 3); ctx.lineTo(x - side * cell * 0.5, y + cell * 5); ctx.stroke();
    }
  }
  if (form.flame) {
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1, x = side * (r * 1.05 + (i % 3) * cell), y = r * 0.6 - ((time * 24 + i * 5) % (r * 2.3));
      ctx.fillStyle = palette[(i + phase) % palette.length]; ctx.fillRect(Math.round(x / cell) * cell, Math.round(y / cell) * cell, cell, cell * 2);
    }
  }
  ctx.restore();
}

function drawNoiaHair(ctx, r, form, level) {
  if (level === 1) return;
  const cell = Math.max(2, Math.round(r * 0.17));
  const baseY = -r * 1.74;
  const baseWidth = r * (form.longHair ? 1.34 : form.wild ? 1.72 : 1.48);
  const baseHeight = r * (form.wild ? 0.52 : 0.42);
  const spikeCount = form.longHair ? 9 : 7 + (form.wild ? 2 : 0);
  const spikes = [];
  for (let i = 0; i < spikeCount; i++) {
    const t = i / (spikeCount - 1), x = -baseWidth / 2 + t * baseWidth;
    spikes.push({ x, width: cell * (form.wild ? 2.5 : 2) + (i % 3 === 0 ? cell : 0), height: r * (0.34 + ((i * 7 + level * 3) % 5) * 0.08 + (form.longHair ? 0.12 : 0)), lean: (t - 0.5) * (form.wild ? 0.48 : 0.3) });
  }
  const drawMass = (color, inset = 0) => {
    ctx.fillStyle = color;
    ctx.fillRect(-baseWidth / 2 + inset, baseY + inset, baseWidth - inset * 2, baseHeight - inset);
    for (const spike of spikes) {
      const steps = Math.max(2, Math.ceil(spike.height / cell));
      for (let step = 0; step <= steps; step++) {
        const rise = step / steps, width = spike.width * (1 - rise * 0.82) - inset * 0.7;
        if (width <= 0) continue;
        const x = spike.x + spike.lean * r * rise + (spike.width - width) / 2;
        const y = baseY - spike.height * rise + inset;
        ctx.fillRect(Math.round(x / cell) * cell, Math.round(y / cell) * cell, Math.max(cell, Math.round(width / cell) * cell), cell);
      }
    }
  };
  ctx.save(); ctx.imageSmoothingEnabled = false;
  drawMass(form.hairDark); drawMass(form.hair, cell);
  ctx.fillStyle = form.hairLight;
  for (let i = 0; i < spikes.length; i += 2) {
    const spike = spikes[i], x = spike.x + spike.lean * r * 0.55;
    ctx.fillRect(Math.round(x / cell) * cell, Math.round((baseY - spike.height * 0.48) / cell) * cell, cell, cell * 2);
  }
  if (form.longHair) {
    ctx.fillStyle = form.hairDark; ctx.fillRect(-r * 0.98, -r * 1.56, cell * 3, r * 2.05);
    ctx.fillStyle = form.hair; ctx.fillRect(-r * 0.84, -r * 1.52, cell * 2, r * 1.88);
    ctx.fillStyle = form.hairLight; ctx.fillRect(-r * 0.68, -r * 1.38, cell, r * 1.42);
  }
  if (form.fur) {
    ctx.fillStyle = form.fur;
    ctx.fillRect(-r * 1.15, -r * 0.62, cell * 2, cell * 3); ctx.fillRect(r * 0.78, -r * 0.58, cell * 2, cell * 3);
    ctx.fillRect(-r * 0.83, r * 0.35, cell * 2, cell); ctx.fillRect(r * 0.61, r * 0.35, cell * 2, cell);
  }
  if (form.tail) {
    ctx.fillStyle = form.tail; ctx.fillRect(-r * 0.88, r * 0.38, cell * 3, cell * 2);
    ctx.fillRect(-r * 1.08, r * 0.62, cell * 3, cell * 2); ctx.fillRect(-r * 1.27, r * 0.83, cell * 3, cell * 2);
    ctx.fillStyle = form.fur; ctx.fillRect(-r * 1.26, r * 0.82, cell * 2, cell);
  }
  ctx.restore();
}

function drawBe12Fallback(ctx, size) {
  const unit = size / 256;
  ctx.save(); ctx.scale(unit, unit); ctx.imageSmoothingEnabled = false;
  // Corpo com silhueta e contorno em blocos, mantendo o enquadramento 128×256.
  ctx.fillStyle = '#111827'; ctx.fillRect(-30, -28, 60, 88);
  ctx.fillStyle = '#f1f5f9'; ctx.fillRect(-25, -24, 50, 80);
  ctx.fillStyle = '#d8e2ec'; ctx.fillRect(-25, 4, 10, 42); ctx.fillRect(15, 4, 10, 42);
  ctx.fillStyle = '#7b43a7'; ctx.fillRect(-13, -20, 26, 51); ctx.fillRect(-21, 30, 42, 7);
  ctx.fillStyle = '#e7b8a1'; ctx.fillRect(-11, 26, 22, 14);
  ctx.fillStyle = '#22283b'; ctx.fillRect(-25, 53, 20, 34); ctx.fillRect(5, 53, 20, 34);
  ctx.fillStyle = '#4c5263'; ctx.fillRect(-28, 82, 24, 8); ctx.fillRect(4, 82, 24, 8);
  ctx.restore();
}

export const xpNeeded = (level) => Math.floor(10 + level * 4 + level * level * 0.36);

export class Player {
  constructor(core, { composedSprite = null } = {}) {
    this.core = core;
    this.sprite = composedSprite;
    if (!this.sprite && core.sprite && typeof Image !== 'undefined') { this.sprite = new Image(); this.sprite.src = core.sprite; }
    this.superSprite = null;
    if (core.special?.superSprite && typeof Image !== 'undefined') { this.superSprite = new Image(); this.superSprite.src = core.special.superSprite; }
    this.busSprite = null; this.busDriverSprite = null;
    if (typeof Image !== 'undefined') {
      this.busSprite = new Image(); this.busSprite.src = '/assets/characters/cavado-bus-pixel.png';
      this.busDriverSprite = new Image(); this.busDriverSprite.src = '/assets/characters/cavado-bus-driver-pixel.png';
    }
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.r = PLAYER_RADIUS;
    this.prevX = 0; this.prevY = 0; this.positionReady = false;
    this.face = 0; this.moveDir = 1; this.walkTimer = 0; this.walkMoving = false;
    this.walkStep = -1; this.walkBounce = 0; this.scaleX = 1; this.scaleY = 1; this.runLean = 0;
    this.aimAngle = 0; this.dirX = 1; this.dirY = 0;
    this.maxHp = core.hp; this.hp = core.hp;
    this.damageMult = core.damageMult || 1; this.speedMult = 1; this.magnetMult = 1; this.fireRateBase = 0;
    this.critBase = core.critBase; this.critMult = core.critMult; this.dashCdMult = 1; this.regenRate = 0;
    this.invuln = 0; this.dead = false;
    this.dashT = 0; this.dashCd = 0; this.dashDX = 1; this.dashDY = 0; this.grazed = false;
    this.oc = 0; this.combo = 0; this.ult = 0; this.mentalT = 0; this.superNoiajinT = 0; this.noiaEvolutionLevel = 0; this.diabeticT = 0; this.insulinSyringeT = 0; this.busT = 0;
    this.activeUltimateT = 0; this.activeUltimateDuration = 0; this.busFlashT = 0;
    this.b12StunLockT = 0;
    this.akFlashT = 0; this.akRecoilT = 0;
    this.busHitCooldowns = new Map(); this.berserkHitCooldowns = new Map();
    this._berserkTarget = null; this._berserkTargetT = 0; this.stumbleT = 0;
    this.tileThrowT = 0;
    this.weaponSprite = null;
    this.b12HeadSprite = null;
    if (core.id === 'be12' && typeof Image !== 'undefined') { this.b12HeadSprite = new Image(); this.b12HeadSprite.src = '/assets/characters/be12-head-overlay.png'; }
    if (core.startWeapon && WEAPONS[core.startWeapon]?.sprite && typeof Image !== 'undefined') { this.weaponSprite = new Image(); this.weaponSprite.src = WEAPONS[core.startWeapon].sprite; }
    this.stumbleDX = 1; this.stumbleDY = 0;
    this.xp = 0; this.level = 1;
    this.weapons = []; this.passives = {};
    this.addWeapon(core.startWeapon);
  }

  get noiaForm() { return this.core.id === 'noia' && this.superNoiajinT > 0 ? NOIA_ULTIMATE_LEVELS[Math.max(0, Math.min(NOIA_ULTIMATE_LEVELS.length - 1, this.noiaEvolutionLevel - 1))] : null; }
  get ultimateDamageMult() { return this.noiaForm?.damageMult || 1; }
  get speed() { return this.core.speed * this.speedMult * (this.superNoiajinT > 0 ? (this.noiaForm?.speedMult || this.core.special?.superSpeedMult || 1) : 1) * (this.diabeticT > 0 ? (this.core.special?.insulinSpeedMult || 1) : 1) * (this.core.special?.ultimateType === 'b12Forget' && this.activeUltimateT > 0 ? (this.core.special?.b12SpeedMult || 1.5) : 1); }
  get magnet() { return 95 * this.magnetMult; }
  get dashing() { return this.dashT > 0; }
  get dashCdMax() { return this.core.dashCd * this.dashCdMult; }
  get fireRate() { return (1 + this.fireRateBase) * (this.oc > 0 ? 1.5 + 0.1 * (this.combo - 1) : 1) * (this.superNoiajinT > 0 ? (this.noiaForm?.fireRateMult || this.core.special?.superFireRateMult || 1) : 1); }
  get critChance() { return this.critBase + (this.oc > 0 ? 0.25 : 0); }
  get b12HeadScale() { return 1 + 2 * Math.max(0, Math.min(1, this.ult)); }
  get b12RenderExtent() {
    const size = this.r * PLAYER_RENDER_SCALE * B12_RENDER_MULTIPLIER;
    const neckY = -size / 2 + size * B12_NECK_RATIO;
    return Math.max(this.r, -(neckY - size * B12_NECK_RATIO * this.b12HeadScale));
  }
  get visualExtent() { return this.busT > 0 ? Math.hypot(BUS_HALF_WIDTH, BUS_HALF_LENGTH) + 4 : this.core.id === 'be12' ? this.b12RenderExtent : this.r * PLAYER_RENDER_SCALE / 2; }
  get routeRadius() { return this.busT > 0 ? BUS_HALF_LENGTH : this.r; }
  get isComeGay() { return this.core.special?.ultimateType === 'comegay' && this.mentalT > 0; }

  updateVisualMotion(dt, world) {
    // Estado exclusivamente visual: não participa de colisão, física ou rede.
    const dx = this.positionReady ? this.x - this.prevX : 0;
    const dy = this.positionReady ? this.y - this.prevY : 0;
    const velocitySpeed = Math.hypot(this.vx, this.vy);
    const displacementSpeed = this.positionReady ? Math.hypot(dx, dy) / Math.max(dt, 0.0001) : 0;
    const speed = Math.max(velocitySpeed, displacementSpeed);
    const moving = speed > 8 || displacementSpeed > 2;
    if (this.vx > 0.1 || (Math.abs(this.vx) <= 0.1 && dx > 0.01)) this.moveDir = 1;
    else if (this.vx < -0.1 || (Math.abs(this.vx) <= 0.1 && dx < -0.01)) this.moveDir = -1;
    if (moving) {
      const pace = clamp(speed / Math.max(1, this.core.speed || 250), 0.45, 2.8);
      this.walkMoving = true;
      this.walkTimer += dt * (8 + pace * 7);
      this.walkBounce = Math.abs(Math.sin(this.walkTimer)) * 5;
      const contact = Math.abs(Math.cos(this.walkTimer));
      this.scaleY = 1 - contact * 0.07;
      this.scaleX = 1 + contact * 0.06;
      this.runLean = this.moveDir * 0.07;
      const step = Math.floor(this.walkTimer / Math.PI);
      if (step !== this.walkStep && world?.particles) {
        this.walkStep = step;
        const footX = this.x - this.moveDir * this.r * 0.35;
        const footY = this.y + this.r * 1.18;
        world.particles.trail(footX - this.moveDir * 3, footY, 'rgba(220, 215, 205, 0.6)', 2.8, 0.3);
        world.particles.trail(footX + this.moveDir * 2, footY + 1, 'rgba(220, 215, 205, 0.42)', 1.9, 0.3);
      }
    } else {
      this.walkMoving = false;
      const settle = 1 - Math.exp(-14 * dt);
      this.walkBounce += (0 - this.walkBounce) * settle;
      this.scaleX += (1 - this.scaleX) * settle;
      this.scaleY += (1 - this.scaleY) * settle;
      this.runLean += (0 - this.runLean) * settle;
      if (this.walkBounce < 0.02 && Math.abs(this.runLean) < 0.001 && Math.abs(this.scaleY - 1) < 0.001) {
        this.walkTimer = 0;
        this.walkStep = -1;
      }
    }
    this.prevX = this.x; this.prevY = this.y; this.positionReady = true;
  }

  // ---------- armas e atributos ----------
  hasWeapon(id) { return this.weapons.some((w) => w.id === id); }
  addWeapon(id) {
    const w = { id, level: 1, cd: 0.2, orbs: [], stats: getWeaponStats(id, 1), loopAttackCount: 0, loopShots: 0, loopFlashT: 0 };
    this.weapons.push(w);
  }
  upgradeWeapon(id) {
    const w = this.weapons.find((x) => x.id === id);
    if (!w || w.level >= MAX_WEAPON_LEVEL) return;
    w.level++; w.stats = getWeaponStats(id, w.level);
  }
  applyPassive(def) {
    const nextLevel = (this.passives[def.id] || 0) + 1;
    this.passives[def.id] = nextLevel;
    if (def.add !== undefined) {
      const softCap = def.stat === 'regenRate' && nextLevel >= 4 ? (nextLevel === 4 ? 0.6 : 0.45) : 1;
      this[def.stat] += def.add * softCap;
    }
    if (def.mul !== undefined) this[def.stat] *= def.mul;
    if (def.heal) this.hp = Math.min(this.maxHp, this.hp + def.heal);
    if (def.dashCdAdd) this.dashCdMult = Math.max(0.55, this.dashCdMult + def.dashCdAdd);
  }

  chargeUltimate(amount) {
    if (this.noiaEvolutionLevel >= NOIA_ULTIMATE_LEVELS.length && this.superNoiajinT > 0) return;
    this.ult = Math.min(1, this.ult + Math.max(0, amount));
  }

  activateNoiaUltimate(world) {
    if (this.ult < 1) return false;
    if (this.superNoiajinT > 0) {
      if (this.noiaEvolutionLevel >= NOIA_ULTIMATE_LEVELS.length) return false;
      this.noiaEvolutionLevel++;
    } else this.noiaEvolutionLevel = 1;
    this.ult = 0;
    const form = NOIA_ULTIMATE_LEVELS[this.noiaEvolutionLevel - 1];
    this.superNoiajinT = this.core.special?.ultimateDuration || 7;
    this.beginUltimate(this.superNoiajinT);
    world.particles.text(this.x, this.y - this.r * 3.05, form.name, form.aura[1], 22);
    world.particles.burst(this.x, this.y, form.aura[1], 40 + this.noiaEvolutionLevel * 2, 520, 0.72, 3);
    world.particles.burst(this.x, this.y, form.aura[0], 18, 390, 0.58, 2.4);
    world.camera.shake(0.5 + this.noiaEvolutionLevel * 0.04);
    return true;
  }

  beginUltimate(duration) {
    this.activeUltimateT = Math.max(0, duration);
    this.activeUltimateDuration = this.activeUltimateT;
  }

  touchesBusEnemy(enemy) {
    if (this.busT <= 0) return false;
    const dx = enemy.x - this.x, dy = enemy.y - this.y;
    const forward = dx * Math.cos(this.face) + dy * Math.sin(this.face);
    const side = -dx * Math.sin(this.face) + dy * Math.cos(this.face);
    return Math.abs(side) <= BUS_HALF_WIDTH + enemy.r && Math.abs(forward) <= BUS_HALF_LENGTH + enemy.r;
  }

  endBusUltimate(world) {
    this.busT = 0; this.busHitCooldowns.clear(); this.busFlashT = 0;
    this.vx *= 0.35; this.vy *= 0.35;
    world.particles.burst(this.x, this.y, '#ffb347', 20, 330, 0.48, 2.6);
    world.particles.text(this.x, this.y - this.r * 2.8, 'FIM DA VIAGEM', '#ffd27a', 14);
  }

  // ---------- dano ----------
  hurt(dmg) {
    if (this.invuln > 0 || this.dashT > 0 || this.dead) return false;
    if (this.core.special?.beginnerLuck && Math.random() < this.core.special.stumbleChance) {
      const l = Math.hypot(this.dirX, this.dirY) || 1;
      this.stumbleDX = this.dirX / l; this.stumbleDY = this.dirY / l;
      this.stumbleT = 0.28; this.invuln = this.core.special.stumbleInvulnerability;
      return 'stumble';
    }
    this.hp -= Math.max(1, Math.round(dmg));
    this.invuln = 0.7;
    return true;
  }

  activateOverclock(world) {
    this.combo = Math.min(6, this.combo + 1);
    this.oc = 3; this.dashCd = 0;
    const b12ParalysisActive = this.core.id === 'be12' && (this.b12StunLockT > 0 || world.enemies.some((enemy) => enemy.alive && enemy.b12UltimateStunT > 0));
    if (!b12ParalysisActive) this.chargeUltimate(0.15);
    world.onOverclock(this);
  }

  activateUltimate(world) {
    const type = this.core.special?.ultimateType;
    if (type === 'superNoiajin') return this.activateNoiaUltimate(world);
    if (this.ult < 1 || this.activeUltimateT > 0 || this.mentalT > 0 || this.busT > 0 || this.superNoiajinT > 0) return false;
    this.ult = 0;
    if (type === 'b12Forget') {
      const duration = this.core.special?.ultimateDuration || 3.8;
      this.beginUltimate(duration);
      world.b12FlashT = 1; world.b12FlashDuration = 1;
      const stunSeconds = this.core.special?.b12StunSeconds || 3;
      this.b12StunLockT = stunSeconds;
      for (const enemy of world.enemies) {
        if (!enemy.alive) continue;
        enemy.b12UltimateStunT = Math.max(enemy.b12UltimateStunT || 0, stunSeconds);
        enemy.stunnedT = Math.max(enemy.stunnedT || 0, stunSeconds);
        enemy.vx = enemy.vy = enemy.kx = enemy.ky = 0;
        world.particles.ring(enemy.x, enemy.y, '#f4d7ff', enemy.r * 1.8, 0.36, 3);
      }
      world.particles.text(this.x, this.y - this.r * 3.05, this.core.special?.ultimateText || 'DEU BRANCO!', '#ffffff', 21);
      world.particles.burst(this.x, this.y, '#ffffff', 38, 540, 0.62, 3.1);
      world.particles.ring(this.x, this.y, '#f3c2ff', this.r * 9, 0.34, 6);
      world.camera.shake(0.42); world.audio?.shoot?.();
      return true;
    }
    if (type === 'insulinSpike') {
      this.diabeticT = this.core.special?.ultimateDuration || 5.5;
      this.insulinSyringeT = 0.9;
      this.beginUltimate(this.diabeticT);
      const healed = Math.min(this.maxHp - this.hp, this.hp * (this.core.special?.insulinHealRatio || 0.35));
      this.hp += healed;
      world.particles.text(this.x, this.y - this.r * 3.05, this.core.special?.ultimateText || 'PICO DE INSULINA', '#ff8fb1', 20);
      if (healed > 0) world.particles.text(this.x, this.y - this.r * 2.1, `+${Math.round(healed)} HP`, '#8cff9b', 16);
      world.particles.burst(this.x, this.y, '#ff8fb1', 24, 360, 0.52, 2.4);
      world.particles.ring(this.x, this.y, '#ff8fb1', this.r * 6, 0.48, 4);
      return true;
    }
    if (type === 'c4Area') {
      const count = this.core.special?.c4Count || 3;
      const target = world.densestHordeTarget?.(this.x, this.y) || world.nearestEnemy(this.x, this.y, 720);
      const tx = target?.x ?? this.x + this.dirX * 180, ty = target?.y ?? this.y + this.dirY * 180;
      world.c4Charges = [];
      for (let i = 0; i < count; i++) {
        const a = Math.atan2(ty - this.y, tx - this.x) + (i - (count - 1) / 2) * 0.55;
        const distance = target ? 75 + i * 58 : 140 + i * 55;
        world.c4Charges.push({ x: clamp(tx + Math.cos(a) * distance, 48, world.arena.w - 48), y: clamp(ty + Math.sin(a) * distance, 48, world.arena.h - 48), fuse: (this.core.special?.c4Delay || 1.05) + i * 0.16, radius: this.core.special?.c4Radius || 155, damage: this.core.special?.c4Damage || 118, pulse: 0, labelT: 0 });
      }
      this.beginUltimate(this.core.special?.ultimateDuration || 1.35);
      this.invuln = 0.18;
      world.particles.text(this.x, this.y - this.r * 3.05, this.core.special?.ultimateText || 'PREFIRO ALGO MAIS LETAL', '#ffd66b', 20);
      world.particles.burst(this.x, this.y, '#e6c76b', 26, 390, 0.5, 2.4);
      world.camera.shake(0.3);
      return true;
    }
    if (type === 'directorWave') {
      const effectScale = this.r / 14;
      const duration = this.core.special?.ultimateDuration || 0.65;
      this.beginUltimate(duration);
      world.directorWave = { x: this.x, y: this.y, t: 0, duration, radius: 20 * effectScale, maxRadius: 250 * effectScale, hit: new Set(), baseDamage: 115 };
      world.particles.text(this.x, this.y - this.r * 3.05, this.core.special.ultimateText, '#ffd27a', 20);
      world.particles.burst(this.x, this.y, '#d87945', 36, 560, 0.65, 3); world.camera.shake(0.8);
      return true;
    }
    if (type === 'stackOverflow') {
      const duration = this.core.special?.ultimateDuration || 8;
      this.beginUltimate(duration);
      world.particles.text(this.x, this.y - this.r * 3.05, this.core.special?.ultimateText || 'STACK OVERFLOW', '#ff405b', 22);
      world.particles.burst(this.x, this.y, '#ff304e', 48, 580, 0.76, 3.2);
      world.particles.ring(this.x, this.y, '#ff405b', this.r * 12, 0.7, 6);
      world.camera.shake(0.75);
      return true;
    }
    if (type === 'cavadoBus') {
      this.busT = this.core.special?.ultimateDuration || 8;
      this.beginUltimate(this.busT); this.busHitCooldowns.clear(); this.busFlashT = 0;
      this.dashT = 0; this.vx = this.dirX * this.speed * 0.35; this.vy = this.dirY * this.speed * 0.35;
      world.particles.text(this.x, this.y - this.r * 3.05, this.core.special?.ultimateText || 'ÔNIBUS DO CAVADO', '#ffd27a', 22);
      world.particles.burst(this.x, this.y, '#ff9f43', 48, 600, 0.72, 3.2);
      world.audio.busStart(); world.camera.shake(0.75);
      return true;
    }
    this.mentalT = this.core.special?.ultimateDuration || 0;
    this.beginUltimate(this.mentalT);
    this.invuln = this.mentalT; this.vx = this.dirX * (this.core.special?.berserkSpeed || 1050); this.vy = this.dirY * (this.core.special?.berserkSpeed || 1050);
    if (type === 'comegay') {
      this.berserkHitCooldowns.clear(); this._berserkTargetT = 0;
      world.dragQueenMode = true;
      world.particles.text(this.x, this.y - this.r * 3.05, 'COMEGAY', '#ff5ccc', 22);
      world.particles.burst(this.x, this.y, '#ff5ccc', 46, 640, 0.8, 3); world.camera.shake(0.9);
    } else {
      world.particles.text(this.x, this.y - this.r * 3.05, this.core.special?.ultimateText || this.core.ultimate, '#d7ff28', 22);
      world.particles.burst(this.x, this.y, this.core.color, 32, 500, 0.7, 3); world.camera.shake(0.6);
    }
    return true;
  }

  // ---------- atualização ----------
  update(dt, input, world) {
    if (this.invuln > 0) this.invuln -= dt;
    if (this.regenRate > 0 && this.hp > 0) this.hp = Math.min(this.maxHp, this.hp + this.regenRate * dt);
    for (const weapon of this.weapons) if (weapon.loopFlashT > 0) weapon.loopFlashT = Math.max(0, weapon.loopFlashT - dt);
    this.akFlashT = Math.max(0, this.akFlashT - dt); this.akRecoilT = Math.max(0, this.akRecoilT - dt);
    if (this.tileThrowT > 0) this.tileThrowT -= dt;
    if (this.activeUltimateT > 0) this.activeUltimateT = Math.max(0, this.activeUltimateT - dt);
    if (this.b12StunLockT > 0) this.b12StunLockT = Math.max(0, this.b12StunLockT - dt);
    if (this.superNoiajinT > 0) {
      this.superNoiajinT = Math.max(0, this.superNoiajinT - dt);
      if (this.superNoiajinT === 0) this.noiaEvolutionLevel = 0;
    }
    if (this.diabeticT > 0) this.diabeticT = Math.max(0, this.diabeticT - dt);
    if (this.insulinSyringeT > 0) this.insulinSyringeT = Math.max(0, this.insulinSyringeT - dt);
    if (this.busFlashT > 0) this.busFlashT = Math.max(0, this.busFlashT - dt);
    if (this.busT > 0) {
      input.consume('dash');
      this.busT = Math.max(0, this.busT - dt);
      if (this.busT <= 0) { this.endBusUltimate(world); }
      else {
        const a = input.axis(this, world.camera, world.office, dt);
        const steer = Math.hypot(a.x, a.y);
        const steering = steer > 0.16;
        const speed = this.speed * (this.core.special?.busSpeedMult || 1.25);
        if (steering) {
          const wanted = Math.atan2(a.y, a.x);
          const delta = Math.atan2(Math.sin(wanted - this.face), Math.cos(wanted - this.face));
          this.face += clamp(delta, -5.2 * dt, 5.2 * dt);
          this.dirX = Math.cos(this.face); this.dirY = Math.sin(this.face);
          const throttle = clamp((steer - 0.12) / 0.76, 0, 1);
          const alignment = 0.72 + 0.28 * Math.max(0, Math.cos(delta));
          const targetSpeed = speed * throttle * alignment;
          const targetX = this.dirX * targetSpeed, targetY = this.dirY * targetSpeed;
          const k = 1 - Math.exp(-6.5 * dt);
          this.vx += (targetX - this.vx) * k; this.vy += (targetY - this.vy) * k;
        } else {
          const drag = Math.exp(-6.5 * dt); this.vx *= drag; this.vy *= drag;
          if (Math.hypot(this.vx, this.vy) < 3) this.vx = this.vy = 0;
        }
        this.x += this.vx * dt; this.y += this.vy * dt;
        const ar = world.arena, c = Math.cos(this.face), s = Math.sin(this.face);
        const boundX = BUS_HALF_WIDTH * Math.abs(s) + BUS_HALF_LENGTH * Math.abs(c);
        const boundY = BUS_HALF_WIDTH * Math.abs(c) + BUS_HALF_LENGTH * Math.abs(s);
        this.x = clamp(this.x, boundX, ar.w - boundX); this.y = clamp(this.y, boundY, ar.h - boundY);
        world.office?.resolveOrientedBox(this, BUS_HALF_WIDTH, BUS_HALF_LENGTH, this.face);
        if (Math.hypot(this.vx, this.vy) > 55) {
          world.particles.trail(this.x - c * BUS_HALF_LENGTH * 0.72, this.y - s * BUS_HALF_LENGTH * 0.72, '#ffb347', 4, 0.22);
        }
        this.updateVisualMotion(dt, world);
        return;
      }
    }
    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.oc > 0) { this.oc -= dt; if (this.oc <= 0) { this.oc = 0; this.combo = 0; } }
    if (this.mentalT > 0) {
      this.mentalT -= dt; this.invuln = Math.max(this.invuln, 0.08);
      if (this.isComeGay) {
        this._berserkTargetT -= dt;
        if (this._berserkTargetT <= 0) {
          const target = world.densestHordeTarget?.(this.x, this.y) || world.nearestEnemy(this.x, this.y, 900);
          this._berserkTarget = target && world.office?.cursorWaypoint
            ? world.office.cursorWaypoint(this.x, this.y, target.x, target.y, this.r)
            : target;
          this._berserkTargetT = 0.18;
        }
        let dx = this._berserkTarget ? this._berserkTarget.x - this.x : this.dirX;
        let dy = this._berserkTarget ? this._berserkTarget.y - this.y : this.dirY;
        const wanted = Math.atan2(dy, dx), current = Math.atan2(this.vy, this.vx);
        const delta = Math.atan2(Math.sin(wanted - current), Math.cos(wanted - current));
        const angle = current + clamp(delta, -3.6 * dt, 3.6 * dt);
        const rushSpeed = this.core.special?.berserkSpeed || 1320;
        this.vx = Math.cos(angle) * rushSpeed; this.vy = Math.sin(angle) * rushSpeed;
        this.dirX = Math.cos(angle); this.dirY = Math.sin(angle); this.face = angle;
      }
      this.x += this.vx * dt; this.y += this.vy * dt;
      const a = world.arena;
      const bound = Math.max(this.r, this.visualExtent);
      if (this.x < bound || this.x > a.w - bound) { this.x = Math.min(Math.max(this.x, bound), a.w - bound); this.vx *= -1; world.camera.shake(0.16); }
      if (this.y < bound || this.y > a.h - bound) { this.y = Math.min(Math.max(this.y, bound), a.h - bound); this.vy *= -1; world.camera.shake(0.16); }
      world.office?.resolveCircle(this, this.r);
      world.particles.trail(this.x, this.y, this.core.special?.ultimateType === 'comegay' ? '#ff5ccc' : this.core.color, 5, 0.18);
      if (this.mentalT <= 0 && this.core.special?.ultimateType === 'comegay') { world.dragQueenMode = false; this.berserkHitCooldowns.clear(); }
      this.updateVisualMotion(dt, world);
      return;
    }
    if (this.stumbleT > 0) { this.stumbleT -= dt; this.vx = this.stumbleDX * 920; this.vy = this.stumbleDY * 920; }
    if (this.core.visual?.particles === '?' && Math.random() < dt * 0.8) world.particles.text(this.x + (Math.random() - 0.5) * 20, this.y - this.visualExtent - 8, '?', this.core.color, 14);

    const a = input.axis(this, world.camera, world.office, dt);
    const moving = a.x !== 0 || a.y !== 0;
    if (moving) { this.face = Math.atan2(a.y, a.x); this.dirX = a.x; this.dirY = a.y; }

    const wantDash = input.consume('dash');
    if (wantDash && this.busT <= 0 && this.dashCd <= 0 && this.dashT <= 0) {
      const l = Math.hypot(this.dirX, this.dirY) || 1;
      this.dashDX = this.dirX / l; this.dashDY = this.dirY / l;
      this.dashT = this.core.dashTime; this.dashCd = this.dashCdMax; this.grazed = false;
      this.face = Math.atan2(this.dashDY, this.dashDX);
      world.audio.dash(); world.camera.shake(0.12);
      world.bgGrid.impulse(this.x, this.y, this.r * 12.5, 6);
      world.particles.ring(this.x, this.y, this.core.color, this.r * 5.83, 0.3, 3);
    }

    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.dashDX * this.core.dashSpeed; this.vy = this.dashDY * this.core.dashSpeed;
      world.particles.trail(this.x, this.y, this.oc > 0 ? '#ffd24a' : this.core.color, this.r * 0.95, 0.3);
      world.bgGrid.impulse(this.x, this.y, this.r * 9.2, 1.4);
      if (this.dashT <= 0) { this.vx *= 0.35; this.vy *= 0.35; }
    } else if (this.stumbleT <= 0) {
      const k = 1 - Math.exp(-(moving ? 16 : 11) * dt);
      this.vx += (a.x * this.speed - this.vx) * k;
      this.vy += (a.y * this.speed - this.vy) * k;
      if (moving) world.bgGrid.impulse(this.x, this.y, this.r * 5.8, 0.25);
    }

    this.x += this.vx * dt; this.y += this.vy * dt;
    const ar = world.arena;
    const bound = Math.max(this.r, this.visualExtent);
    this.x = Math.min(Math.max(this.x, bound), ar.w - bound);
    this.y = Math.min(Math.max(this.y, bound), ar.h - bound);
    world.office?.resolveCircle(this, this.r);
    this.updateVisualMotion(dt, world);
  }

  updateWeapons(dt, world) {
    const rate = this.fireRate;
    for (const w of this.weapons) {
      const s = w.stats, def = WEAPONS[w.id];
      if (def.kind === 'linear' || def.kind === 'random') {
        const codeWeapon = def.id === 'console_log';
        const loopShot = codeWeapon && w.loopShots > 0;
        if (!loopShot) { w.cd -= dt * rate; if (w.cd > 0) continue; }
        const target = world.nearestEnemy(this.x, this.y, s.range);
        if (!target) { w.cd = 0; continue; }
        if (loopShot) w.loopShots--;
        const wantedAngle = Math.atan2(target.y - this.y, target.x - this.x);
        const aimDelta = Math.atan2(Math.sin(wantedAngle - this.aimAngle), Math.cos(wantedAngle - this.aimAngle));
        this.aimAngle += clamp(aimDelta, -16 * dt, 16 * dt);
        if (def.id === 'ak47') this.face = this.aimAngle;
        const base = def.id === 'ak47' ? this.aimAngle : wantedAngle;
        if (def.id === 'muito_na_pouca') {
          this.tileThrowT = 0.22;
          world.particles.burst(this.x, this.y - this.r * 2.2, '#d87945', 5, 90, 0.18, 2);
        }
        for (let i = 0; i < s.count; i++) {
          const pr = world.projectiles.acquire();
          if (!pr) break;
          const off = (i - (s.count - 1) / 2) * s.spread;
          const luck = this.core.special?.beginnerLuck ? (Math.random() * 2 - 1) * (25 * Math.PI / 180) : 0;
          const item = def.kind === 'random' ? ['grampeador', 'caneca', 'mouse'][Math.floor(Math.random() * 3)] : null;
          const spawn = this.r * (def.projectileStyle === 'cigarette' ? 1.5 : def.projectileStyle === 'needle' ? 1.34 : def.projectileStyle === 'codeBlock' ? 1.9 : 1.67);
          pr.initLinear(this.x + Math.cos(base) * spawn, this.y + Math.sin(base) * spawn, base + off + luck, w, def.color, item, this.core.special?.extraBounces || 0, def.sprite, def.projectileStyle);
          if (def.id === 'cigarros_noia') pr.homingTarget = target;
        }
        if (def.id === 'ak47') { this.akFlashT = 0.075; this.akRecoilT = 0.1; world.audio.akShoot?.(); }
        else world.audio.shoot();
        if (codeWeapon && !loopShot) {
          w.loopAttackCount = (w.loopAttackCount || 0) + 1;
          if (w.loopAttackCount >= (s.loopEvery || 5)) {
            w.loopAttackCount = 0; w.loopShots = s.loopBurst || 5; w.loopFlashT = 0.9;
            world.particles.text(this.x, this.y - this.r * 2.9, 'while(true)', '#8cffd0', 14);
            world.particles.ring(this.x, this.y, '#56f0ae', this.r * 3.3, 0.32, 3);
          }
        }
        const burstStarted = codeWeapon && !loopShot && w.loopShots > 0;
        if (loopShot && w.loopShots > 0) w.cd = 0;
        else if (loopShot) w.cd = s.cooldown;
        else if (burstStarted) w.cd = 0;
        else w.cd += s.cooldown;
      } else if (def.kind === 'pulse') {
        w.cd -= dt * rate; if (w.cd > 0) continue;
        w.cd = s.cooldown; world.routerPulses ||= [];
        world.routerPulses.push({ x: this.x, y: this.y, radius: s.radius, life: s.life || 0.5, max: s.life || 0.5, damage: s.damage, slow: s.slow, weaponId: def.id, hit: new Set() });
        world.particles.ring(this.x, this.y, def.color, s.radius * 0.72, 0.42, 3);
      } else if (def.kind === 'ground') {
        w.cd -= dt * rate; if (w.cd > 0 || !this.walkMoving) continue;
        w.cd = s.cooldown; world.thermalPuddles ||= [];
        world.thermalPuddles.push({ x: this.x + (Math.random() - 0.5) * 12, y: this.y + this.r * 0.65, radius: s.radius, life: s.duration, max: s.duration, slow: s.slow, amp: s.amp, weaponId: def.id });
        if (world.thermalPuddles.length > 96) world.thermalPuddles.splice(0, world.thermalPuddles.length - 96);
      } else if (def.kind === 'chain') {
        w.cd -= dt * rate; if (w.cd > 0) continue;
        const first = world.nearestEnemy(this.x, this.y, s.range); if (!first) { w.cd = 0; continue; }
        w.cd = s.cooldown; const hit = new Set(), points = [{ x: this.x, y: this.y }]; let current = first;
        for (let jump = 0; jump < s.jumps && current; jump++) {
          hit.add(current); points.push({ x: current.x, y: current.y });
          const dx = current.x - this.x, dy = current.y - this.y, d = Math.hypot(dx, dy) || 1;
          world.applyDamage?.(current, s.damage * Math.pow(0.82, jump), def.id, dx / d, dy / d, s.knock, { chain: true });
          let next = null, best = s.jumpRange * s.jumpRange;
          for (const candidate of world.enemies) { if (!candidate.alive || hit.has(candidate)) continue; const cx = candidate.x - current.x, cy = candidate.y - current.y, d2 = cx * cx + cy * cy; if (d2 < best) { best = d2; next = candidate; } }
          current = next;
        }
        world.chainArcs ||= []; for (let i = 1; i < points.length; i++) world.chainArcs.push({ a: points[i - 1], b: points[i], life: 0.16, max: 0.16 });
      } else if (def.kind === 'orbit') {
        if (w.orbs.length !== s.count) {
          for (const o of w.orbs) o.active = false;
          w.orbs.length = 0;
          for (let i = 0; i < s.count; i++) {
            const pr = world.projectiles.acquire();
            if (!pr) break;
            pr.initOrbit(w, (TAU * i) / s.count, def.color, def.sprite, def.projectileStyle);
            w.orbs.push(pr);
          }
        }
      }
    }
  }

  draw(ctx, time) {
    if (this.dead) return;
    const flick = this.invuln > 0 && this.dashT <= 0 && Math.floor(time * 20) % 2 === 0;
    const base = flick ? 0.35 : 1, r = this.r;
    ctx.save(); ctx.translate(this.x, this.y);
    if (this.busT > 0) {
      ctx.rotate(this.face - BUS_LOCAL_FORWARD_ANGLE); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = base;
      if (this.busSprite?.complete && this.busSprite.naturalWidth) {
        ctx.drawImage(this.busSprite, -BUS_DRAW_WIDTH / 2, -BUS_DRAW_LENGTH / 2, BUS_DRAW_WIDTH, BUS_DRAW_LENGTH);
      } else {
        ctx.fillStyle = '#f4f5f5'; ctx.strokeStyle = '#172a36'; ctx.lineWidth = 4;
        ctx.fillRect(-BUS_DRAW_WIDTH / 2, -BUS_DRAW_LENGTH / 2, BUS_DRAW_WIDTH, BUS_DRAW_LENGTH); ctx.strokeRect(-BUS_DRAW_WIDTH / 2, -BUS_DRAW_LENGTH / 2, BUS_DRAW_WIDTH, BUS_DRAW_LENGTH);
        ctx.fillStyle = '#167d99'; ctx.fillRect(-BUS_DRAW_WIDTH * 0.46, BUS_DRAW_LENGTH * 0.17, BUS_DRAW_WIDTH * 0.92, BUS_DRAW_LENGTH * 0.22);
        ctx.fillStyle = '#183f58'; ctx.fillRect(-BUS_DRAW_WIDTH * 0.34, -BUS_DRAW_LENGTH * 0.44, BUS_DRAW_WIDTH * 0.68, BUS_DRAW_LENGTH * 0.23);
        ctx.fillStyle = '#0d6f8c'; ctx.fillRect(-BUS_DRAW_WIDTH * 0.46, BUS_DRAW_LENGTH * 0.40, BUS_DRAW_WIDTH * 0.92, BUS_DRAW_LENGTH * 0.08);
      }
      if (this.busDriverSprite?.complete && this.busDriverSprite.naturalWidth) {
        ctx.save(); ctx.beginPath(); ctx.rect(-14, -BUS_DRAW_LENGTH * 0.47, 28, 22); ctx.clip();
        ctx.drawImage(this.busDriverSprite, -13.5, -BUS_DRAW_LENGTH * 0.53, 27, 36); ctx.restore();
      }
      if (this.busFlashT > 0) {
        ctx.globalAlpha = Math.min(0.42, this.busFlashT * 2.5); ctx.fillStyle = '#fff0a5';
        ctx.fillRect(-BUS_DRAW_WIDTH / 2, -BUS_DRAW_LENGTH / 2, BUS_DRAW_WIDTH, BUS_DRAW_LENGTH);
      }
      ctx.restore(); return;
    }
    if (this.core.id === 'truedev') {
      const weapon = this.weapons.find((item) => item.id === 'console_log');
      if (weapon) {
        const total = weapon.stats.loopEvery || 5, filled = weapon.loopAttackCount || 0;
        ctx.save(); ctx.globalAlpha = base; ctx.fillStyle = 'rgba(3,15,12,.88)'; ctx.fillRect(-31, -r * 2.62, 62, 11);
        for (let i = 0; i < total; i++) { ctx.fillStyle = weapon.loopFlashT > 0 ? (i % 2 ? '#a5ffe0' : '#56f0ae') : (i < filled ? '#56f0ae' : '#24584a'); ctx.fillRect(-27 + i * 10, -r * 2.5, 7, 7); }
        if (weapon.loopShots > 0 || weapon.loopFlashT > 0) { ctx.fillStyle = '#a5ffe0'; ctx.font = 'bold 10px ui-monospace,monospace'; ctx.textBaseline = 'middle'; ctx.fillText('∞ LOOP', -22, -r * 3.12); }
        ctx.restore();
      }
      if (this.core.special?.ultimateType === 'stackOverflow' && this.activeUltimateT > 0) {
        const pulse = 0.55 + Math.sin(time * 17) * 0.18;
        ctx.save(); ctx.globalAlpha = base * pulse; ctx.strokeStyle = '#ff405b'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, r * (2.25 + Math.sin(time * 9) * 0.1), 0, TAU); ctx.stroke();
        for (let i = 0; i < 6; i++) {
          const a = time * 2.4 + i * TAU / 6, x = Math.cos(a) * r * 2.45, y = Math.sin(a) * r * 2.45;
          ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = i % 2 ? '#ff405b' : '#ff7b86'; ctx.fillRect(-2, -7, 4, 14); ctx.fillRect(-7, -2, 14, 4); ctx.restore();
        }
        ctx.restore();
      }
    }
    const superActive = this.core.special?.ultimateType === 'superNoiajin' && this.superNoiajinT > 0;
    if (this.insulinSyringeT > 0) {
      const progress = 1 - this.insulinSyringeT / 0.9;
      ctx.save(); ctx.translate(r * (1.55 - progress * 0.48), -r * (0.7 - progress * 0.08)); ctx.rotate(-0.52 + progress * 0.78);
      ctx.fillStyle = '#f4f7f5'; ctx.fillRect(-5, -14, 10, 28); ctx.fillStyle = '#ff5c8a'; ctx.fillRect(-5, -3, 10, 8);
      ctx.fillStyle = '#dce8eb'; ctx.fillRect(-8, -17, 16, 4); ctx.fillRect(-2, 14, 4, 8); ctx.fillStyle = '#a9c3cc'; ctx.fillRect(-1, 19, 2, 6);
      ctx.restore();
    }
    if (this.diabeticT > 0) {
      const glow = 0.22 + 0.14 * Math.sin(time * 12);
      ctx.globalAlpha = glow; ctx.fillStyle = '#ff8fb1'; ctx.beginPath(); ctx.arc(0, 0, r * 1.72 + Math.sin(time * 12) * 4, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.7; ctx.strokeStyle = '#ffd2df'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, r * 1.45 + Math.sin(time * 12) * 3, 0, TAU); ctx.stroke(); ctx.globalAlpha = base;
    }
    const noiaForm = superActive ? this.noiaForm : null;
    if (superActive && noiaForm) drawNoiaAura(ctx, time, r, noiaForm, this.noiaEvolutionLevel);
    const superReady = this.superSprite?.complete && this.superSprite.naturalWidth;
    const displaySprite = superActive && superReady
      ? this.superSprite
      : this.sprite;
    const spriteWidth = displaySprite?.naturalWidth || displaySprite?.width || 0;
    const spriteHeight = displaySprite?.naturalHeight || displaySprite?.height || 0;
    if (this.core.id === 'be12') {
      const size = r * PLAYER_RENDER_SCALE * B12_RENDER_MULTIPLIER, headScale = this.b12HeadScale;
      ctx.save(); ctx.globalAlpha = base; ctx.imageSmoothingEnabled = false;
      ctx.translate(0, -this.walkBounce); ctx.rotate(this.runLean);
      ctx.scale(this.moveDir * (this.core.defaultFacing || 1) * this.scaleX, this.scaleY);
      if (displaySprite && spriteWidth > 0 && spriteHeight > 0 && displaySprite.complete !== false) {
        const ratio = spriteWidth / spriteHeight, dw = size * ratio, dh = size;
        ctx.drawImage(displaySprite, -dw / 2, -dh / 2, dw, dh);
        const neckY = -dh / 2 + dh * B12_NECK_RATIO;
        if (this.b12HeadSprite?.complete && this.b12HeadSprite.naturalWidth) {
          const headH = dh * B12_NECK_RATIO * headScale;
          const headW = headH * B12_HEAD_CROP.w / B12_HEAD_CROP.h;
          const offsetX = dw * (B12_HEAD_CENTER_X_RATIO - 0.5);
          const offsetY = neckY - headH;
          ctx.globalCompositeOperation = 'source-over';
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(
            this.b12HeadSprite,
            B12_HEAD_CROP.x, B12_HEAD_CROP.y, B12_HEAD_CROP.w, B12_HEAD_CROP.h,
            offsetX - headW / 2, offsetY, headW, headH,
          );
        }
      } else drawBe12Fallback(ctx, size);
      ctx.restore();
      if (this.oc > 0) { ctx.strokeStyle = '#ffb300'; ctx.globalAlpha = base * 0.75; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, size * 0.48, 0, TAU); ctx.stroke(); }
      ctx.restore(); return;
    }
    if (displaySprite && spriteWidth > 0 && spriteHeight > 0 && (displaySprite.complete !== false)) {
      const size = r * PLAYER_RENDER_SCALE;
      ctx.globalAlpha = base; ctx.imageSmoothingEnabled = false;
      const ratio = spriteWidth / spriteHeight;
      const dw = ratio >= 1 ? size : size * ratio, dh = ratio >= 1 ? size / ratio : size;
      ctx.save();
      // A direção e a animação afetam somente o desenho do sprite; textos/HUD
      // e demais efeitos permanecem fora da transformação horizontal.
      ctx.translate(0, -this.walkBounce);
      ctx.rotate(this.runLean);
      ctx.scale(this.moveDir * (this.core.defaultFacing || 1) * this.scaleX, this.scaleY);
      ctx.drawImage(displaySprite, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
      if (this.oc > 0) { ctx.strokeStyle = '#ffb300'; ctx.globalAlpha = base * 0.75; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, size * 0.48, 0, TAU); ctx.stroke(); }
      if (this.core.id === 'chefe' && this.weaponSprite?.complete && this.weaponSprite.naturalWidth) {
        const recoil = this.akRecoilT > 0 ? -r * 0.24 : 0;
        const weaponRatio = this.weaponSprite.naturalWidth / this.weaponSprite.naturalHeight;
        const weaponWidth = r * 3.35, weaponHeight = weaponWidth / weaponRatio;
        // O centro da imagem fica na mão/ombro; a caixa usa a proporção nativa 192:128.
        ctx.save(); ctx.rotate(this.aimAngle); ctx.translate(recoil + r * 0.72, -r * 0.08); ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.weaponSprite, -weaponWidth / 2, -weaponHeight / 2, weaponWidth, weaponHeight);
        if (this.akFlashT > 0) {
          ctx.fillStyle = '#fff4a8'; ctx.fillRect(r * 2.18, -4, r * 0.46, 8);
          ctx.fillStyle = '#ff9d2e'; ctx.fillRect(r * 2.4, -2, r * 0.38, 4);
        }
        ctx.restore();
      }
      if (this.tileThrowT > 0 && this.weaponSprite?.complete && this.weaponSprite.naturalWidth) {
        const k = 1 - Math.max(0, this.tileThrowT) / 0.22;
        ctx.save(); ctx.rotate(this.face); ctx.translate(k * r * 1.9, -r * 2.35 - k * r * 0.72); ctx.rotate(-0.25 + k * 0.5); ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.weaponSprite, -r * 1.05 / 2, -r * 0.75 / 2, r * 1.05, r * 0.75); ctx.restore();
      }
      if (superActive && noiaForm) drawNoiaHair(ctx, r, noiaForm, this.noiaEvolutionLevel);
      ctx.restore(); return;
    }
    if (this.oc > 0) {
      ctx.strokeStyle = '#ffb300'; ctx.globalAlpha = 0.35 + 0.2 * Math.sin(time * 16); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r + 9 + Math.sin(time * 12) * 2, 0, TAU); ctx.stroke();
    }
    ctx.rotate(this.face);
    const c = this.oc > 0 ? '#ffd24a' : this.core.color;
    ctx.lineJoin = 'round'; ctx.strokeStyle = c;
    if (this.core.visual?.shape === 'asymmetric-lime-core') {
      ctx.beginPath(); ctx.moveTo(r * 1.25, -r * 0.2); ctx.lineTo(r * 0.45, r * 1.05); ctx.lineTo(-r * 0.95, r * 0.7); ctx.lineTo(-r * 1.05, -r * 0.75); ctx.lineTo(r * 0.3, -r * 1.1); ctx.closePath();
      ctx.globalAlpha = base * 0.25; ctx.lineWidth = 10; ctx.stroke(); ctx.globalAlpha = base; ctx.fillStyle = '#d7ff28'; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#172000'; ctx.beginPath(); ctx.arc(-r * 0.38, -r * 0.27, 3.2, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.45, r * 0.2, 1.8, 0, TAU); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(r * 1.5, 0); ctx.lineTo(-r * 0.9, r * 0.95); ctx.lineTo(-r * 0.45, 0); ctx.lineTo(-r * 0.9, -r * 0.95); ctx.closePath();
      ctx.globalAlpha = base * 0.25; ctx.lineWidth = 9; ctx.stroke(); ctx.globalAlpha = base; ctx.fillStyle = '#06121a'; ctx.fill(); ctx.lineWidth = 2.5; ctx.stroke();
    }
    if (superActive && noiaForm) drawNoiaHair(ctx, r, noiaForm, this.noiaEvolutionLevel);
    ctx.restore();
  }
}
