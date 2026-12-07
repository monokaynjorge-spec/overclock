import { PLAYER_RENDER_SCALE } from './Player.js';

let nextId = 1;
const TAU = Math.PI * 2;
let dragQueenSprite = null;
const DRAG_QUEEN_CROP = { x: 366 / 1664, y: 342 / 2496, w: 891 / 1664, h: 1808 / 2496 };
// Buffer reaproveitado: resolveCircleSliding não aloca um array por inimigo/subpasso.
const obstacleContacts = [];

export class Enemy {
  init(def, x, y, sc) {
    this.def = def; this.id = nextId++; this.alive = true;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.kx = 0; this.ky = 0;
    this.r = def.radius;
    this.maxHp = def.hp * sc.hp; this.hp = this.maxHp;
    this.speed = def.speed * sc.speed * (0.9 + Math.random() * 0.2);
    this.damage = def.damage * sc.dmg;
    const bossTier = def.boss ? (def.bossTier || 1) : 0;
    // A pressão sobe a cada boss, mas o contato tem teto para evitar hitkill absurdo.
    if (def.boss) this.damage = Math.min(58, this.damage);
    this.knockbackResistance = Math.min(0.96, (sc.knockbackResistance || 0) + (def.boss ? 0.1 : 0) + (def.elite ? 0.08 : 0) + (def.heavy ? 0.04 : 0));
    this.flash = 0; this.stunnedT = 0; this.phase = Math.random() * TAU; this.rot = Math.random() * TAU;
    this.bossAttack = null; this.bossAttackIndex = 0;
    this.bossAttackCooldown = def.boss ? Math.max(0.95, 1.55 - bossTier * 0.1) : 0;
    this.bossProjectiles = []; this.bossHazard = null; this.bossMinion = false;
    this.rangedCooldown = def.ranged ? Math.random() * (def.ranged.cooldown * 0.65) + 0.7 : 0;
    this.rangedTelegraph = null; this.rangedShotCount = 0;
    this.stuckT = 0; this.phaseT = 0; this.routeCooldown = 0; this.routePoint = null; this.lastDistance = Infinity;
    return this;
  }

  _beginBossAttack(world) {
    const tier = this.def.bossTier || 1;
    const attacks = tier === 1 ? ['charge', 'slam'] : tier === 2 ? ['charge', 'burst', 'slam', 'summon'] : tier === 3 ? ['charge', 'burst', 'slam', 'summon', 'lance'] : ['charge', 'burst', 'slam', 'summon', 'lance', 'nova'];
    const type = attacks[this.bossAttackIndex++ % attacks.length], player = world.player;
    const pressure = Math.min(0.24, Math.max(0, tier - 1) * 0.035);
    const telegraph = type === 'burst' || type === 'lance' || type === 'nova' ? Math.max(0.48, 0.68 - pressure) : type === 'summon' ? Math.max(0.56, 0.78 - pressure) : Math.max(0.54, 0.74 - pressure);
    this.bossAttack = { type, phase: 'telegraph', timer: telegraph, targetX: player.x, targetY: player.y, dx: 0, dy: 0 };
    world.audio?.bossTelegraph?.();
  }

  _releaseBossAttack(world) {
    const attack = this.bossAttack, tier = this.def.bossTier || 1;
    if (attack.type === 'charge') {
      const dx = attack.targetX - this.x, dy = attack.targetY - this.y, length = Math.hypot(dx, dy) || 1;
      attack.dx = dx / length; attack.dy = dy / length; attack.phase = 'dash'; attack.timer = 0.7;
    } else if (attack.type === 'burst') {
      const count = Math.min(26, 10 + tier * 3), offset = world.time * 0.7;
      for (let i = 0; i < count; i++) {
        const angle = offset + i * TAU / count, speed = 330 + Math.min(170, tier * 14);
        this.bossProjectiles.push({ x: this.x, y: this.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 10 + Math.min(4, tier * 0.3), damage: (world.player?.maxHp || 100) * 0.35, age: 0, active: true });
      }
      attack.phase = 'recover'; attack.timer = 0.3;
    } else if (attack.type === 'slam') {
      this.bossHazard = { x: attack.targetX, y: attack.targetY, radius: 152 + Math.min(72, tier * 5), timer: 0.56, damage: (world.player?.maxHp || 100) * 0.45, resolved: false, fade: 0.3 };
      attack.phase = 'recover'; attack.timer = 0.3;
    } else if (attack.type === 'lance') {
      const angle = Math.atan2(attack.targetY - this.y, attack.targetX - this.x), speed = 470 + Math.min(90, tier * 10);
      for (let i = -2; i <= 2; i++) { const a = angle + i * 0.11; this.bossProjectiles.push({ x: this.x, y: this.y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 12, damage: (world.player?.maxHp || 100) * 0.35, age: 0, active: true }); }
      attack.phase = 'recover'; attack.timer = 0.34;
    } else if (attack.type === 'nova') {
      const count = 20, safe = Math.atan2(attack.targetY - this.y, attack.targetX - this.x), offset = world.time * 0.3;
      for (let i = 0; i < count; i++) {
        const angle = offset + i * TAU / count, gap = Math.atan2(Math.sin(angle - safe), Math.cos(angle - safe));
        if (Math.abs(gap) < 0.48) continue;
        const speed = 395 + Math.min(90, tier * 8);
        this.bossProjectiles.push({ x: this.x, y: this.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: 11, damage: (world.player?.maxHp || 100) * 0.35, age: 0, active: true });
      }
      attack.phase = 'recover'; attack.timer = 0.38;
    } else {
      world.spawnBossMinions?.(this, Math.min(8, 3 + Math.floor(tier / 2)), tier);
      attack.phase = 'recover'; attack.timer = 0.36;
    }
  }

  _beginRangedAttack(world) {
    const ranged = this.def.ranged, p = world.player;
    if (!ranged || !p || p.dead) return;
    const dx = p.x - this.x, dy = p.y - this.y, distance = Math.hypot(dx, dy) || 1;
    const spread = (Math.random() - 0.5) * (ranged.spread || 0);
    const angle = Math.atan2(dy, dx) + spread;
    this.rangedTelegraph = { timer: ranged.telegraph, angle, targetX: p.x, targetY: p.y };
    world.audio?.enemyTelegraph?.();
  }

  _releaseRangedAttack(world) {
    const ranged = this.def.ranged, telegraph = this.rangedTelegraph;
    if (!ranged || !telegraph) return;
    const speed = ranged.speed, projectile = {
      x: this.x + Math.cos(telegraph.angle) * (this.r + 8), y: this.y + Math.sin(telegraph.angle) * (this.r + 8),
      vx: Math.cos(telegraph.angle) * speed, vy: Math.sin(telegraph.angle) * speed,
      age: 0, distance: 0, maxDistance: ranged.range, r: ranged.radius,
      // O dano do projétil usa o mesmo escalonamento da unidade uma única vez.
      damage: ranged.damage * (this.damage / Math.max(1, this.def.damage)),
      color: ranged.color, type: ranged.projectile, splash: ranged.splash || 0, source: { damage: this.damage, knockbackResistance: this.knockbackResistance, def: this.def }, active: true,
    };
    world.spawnEnemyProjectile?.(projectile);
    this.rangedShotCount++;
    this.rangedTelegraph = null;
    this.rangedCooldown = ranged.cooldown * (0.88 + Math.random() * 0.24);
  }

  _updateRangedAttack(dt, world) {
    const ranged = this.def.ranged;
    if (!ranged || this.def.boss) return;
    if (this.rangedTelegraph) {
      this.rangedTelegraph.timer -= dt;
      if (this.rangedTelegraph.timer <= 0) this._releaseRangedAttack(world);
      return;
    }
    this.rangedCooldown -= dt;
    if (this.rangedCooldown <= 0) this._beginRangedAttack(world);
  }

  _drawRangedTelegraph(ctx, world) {
    const telegraph = this.rangedTelegraph, ranged = this.def.ranged;
    if (!telegraph || !ranged) return;
    const pulse = 0.55 + 0.45 * Math.sin(world.time * 20), length = Math.min(ranged.range, 760);
    ctx.save(); ctx.rotate(telegraph.angle); const alpha = 0.3 + pulse * 0.45; ctx.globalAlpha = alpha;
    ctx.strokeStyle = ranged.color; ctx.lineWidth = 3;
    ctx.setLineDash([12, 9]); ctx.beginPath(); ctx.moveTo(this.r + 6, 0); ctx.lineTo(length, 0); ctx.stroke(); ctx.setLineDash([]);
    // Glow barato: traço largo translúcido no mesmo path, sem shadowBlur.
    ctx.globalAlpha = alpha * 0.22; ctx.lineWidth = 11; ctx.stroke();
    ctx.globalAlpha = alpha * 0.7; ctx.fillStyle = ranged.color; ctx.beginPath(); ctx.arc(length, 0, 9 + pulse * 5, 0, TAU); ctx.fill(); ctx.restore();
  }

  _updateBossAttack(dt, world) {
    if (!this.def.boss) return;
    if (!this.bossAttack) {
      this.bossAttackCooldown -= dt;
      if (this.bossAttackCooldown <= 0) this._beginBossAttack(world);
    } else {
      this.bossAttack.timer -= dt;
      if (this.bossAttack.timer <= 0) {
        if (this.bossAttack.phase === 'telegraph') this._releaseBossAttack(world);
        else if (this.bossAttack.phase === 'dash') { this.bossAttack.phase = 'recover'; this.bossAttack.timer = Math.max(0.24, 0.45 - (this.def.bossTier || 1) * 0.025); this.vx *= 0.35; this.vy *= 0.35; }
        else {
          this.bossAttack = null;
          // Cooldown menor em cada bloco de 10 waves, com piso para manter leitura.
          this.bossAttackCooldown = Math.max(0.9, 1.48 - (this.def.bossTier || 1) * 0.08);
        }
      }
    }
    const hazard = this.bossHazard;
    if (hazard) {
      if (!hazard.resolved) {
        hazard.timer -= dt;
        if (hazard.timer <= 0) { hazard.resolved = true; hazard.fade = 0.3; world.resolveBossHazard?.(this, hazard); }
      } else { hazard.fade -= dt; if (hazard.fade <= 0) this.bossHazard = null; }
    }
    for (const projectile of this.bossProjectiles) {
      if (!projectile.active) continue;
      projectile.x += projectile.vx * dt; projectile.y += projectile.vy * dt; projectile.age += dt;
      if (projectile.age > 3.5 || projectile.x < 0 || projectile.y < 0 || projectile.x > world.arena.w || projectile.y > world.arena.h) projectile.active = false;
    }
    if (this.bossProjectiles.length > 8) {
      let write = 0;
      for (let i = 0; i < this.bossProjectiles.length; i++) { const projectile = this.bossProjectiles[i]; if (projectile.active) this.bossProjectiles[write++] = projectile; }
      this.bossProjectiles.length = write;
    }
  }

  _drawBossTelegraph(ctx, world) {
    const attack = this.bossAttack, hazard = this.bossHazard;
    ctx.save(); ctx.lineWidth = 5; ctx.setLineDash([12, 9]);
    if (attack?.phase === 'telegraph') {
      const pulse = 0.6 + 0.4 * Math.sin(world.time * 18);
      ctx.globalAlpha = 0.55 + pulse * 0.35; ctx.strokeStyle = '#ff5263'; ctx.fillStyle = '#ff4358';
      if (attack.type === 'charge') {
        const dx = attack.targetX - this.x, dy = attack.targetY - this.y, distance = Math.hypot(dx, dy) || 1;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(dx / distance * Math.min(distance + 150, 620), dy / distance * Math.min(distance + 150, 620)); ctx.stroke();
        ctx.setLineDash([]); ctx.beginPath(); ctx.arc(dx, dy, 20 + pulse * 10, 0, TAU); ctx.stroke();
      } else if (attack.type === 'slam') {
        const x = attack.targetX - this.x, y = attack.targetY - this.y, radius = 152 + Math.min(72, (this.def.bossTier || 1) * 5);
        ctx.beginPath(); ctx.arc(x, y, radius, 0, TAU); ctx.fill(); ctx.globalAlpha = 0.95; ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(x, y, radius * (0.45 + pulse * 0.2), 0, TAU); ctx.stroke();
      } else if (attack.type === 'burst') {
        ctx.beginPath(); ctx.arc(0, 0, this.r * (1.55 + pulse * 0.15), 0, TAU); ctx.stroke();
        const count = Math.min(26, 10 + (this.def.bossTier || 1) * 3); ctx.setLineDash([]);
        for (let i = 0; i < count; i++) { const a = i * TAU / count + world.time * 0.7; ctx.beginPath(); ctx.moveTo(Math.cos(a) * this.r, Math.sin(a) * this.r); ctx.lineTo(Math.cos(a) * (this.r + 78), Math.sin(a) * (this.r + 78)); ctx.stroke(); }
      } else if (attack.type === 'summon') {
        ctx.beginPath(); ctx.arc(0, 0, this.r * (1.8 + pulse * 0.12), 0, TAU); ctx.stroke();
        ctx.setLineDash([]); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + Math.PI / 4; ctx.beginPath(); ctx.arc(Math.cos(a) * this.r * 2.15, Math.sin(a) * this.r * 2.15, 11, 0, TAU); ctx.fill(); }
      } else if (attack.type === 'lance') {
        const dx = attack.targetX - this.x, dy = attack.targetY - this.y, distance = Math.hypot(dx, dy) || 1, nx = -dy / distance, ny = dx / distance;
        ctx.strokeStyle = '#ffbb55'; ctx.lineWidth = 12; ctx.globalAlpha = 0.32 + pulse * 0.2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(dx / distance * Math.min(distance + 260, 760), dy / distance * Math.min(distance + 260, 760)); ctx.stroke();
        ctx.globalAlpha = 0.9; ctx.lineWidth = 3; ctx.setLineDash([]);
        for (const side of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(dx / distance * 520 + nx * side * 66, dy / distance * 520 + ny * side * 66); ctx.stroke(); }
      } else if (attack.type === 'nova') {
        const safe = Math.atan2(attack.targetY - this.y, attack.targetX - this.x), radius = this.r * (1.85 + pulse * 0.12);
        ctx.strokeStyle = '#8cecff'; ctx.beginPath(); ctx.arc(0, 0, radius, 0, TAU); ctx.stroke();
        ctx.setLineDash([]); ctx.lineWidth = 9; ctx.globalAlpha = 0.9; ctx.strokeStyle = '#65eaff';
        ctx.beginPath(); ctx.arc(0, 0, radius, safe - 0.52, safe + 0.52); ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    if (hazard) {
      ctx.globalAlpha = hazard.resolved ? Math.max(0, hazard.fade / 0.3) * 0.65 : 0.35 + 0.25 * Math.sin(world.time * 22);
      ctx.fillStyle = '#ff304b'; ctx.strokeStyle = '#ff9b64'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(hazard.x - this.x, hazard.y - this.y, hazard.radius, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.globalAlpha *= 0.9; ctx.setLineDash([9, 6]); ctx.beginPath(); ctx.arc(hazard.x - this.x, hazard.y - this.y, hazard.radius * 0.58, 0, TAU); ctx.stroke();
    }
    ctx.restore(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  }

  update(dt, world) {
    if (this.b12UltimateStunT > 0) this.b12UltimateStunT = Math.max(0, this.b12UltimateStunT - dt);
    if (this.stunnedT > 0) {
      this.stunnedT = Math.max(0, this.stunnedT - dt); this.vx = this.vy = this.kx = this.ky = 0;
      return;
    }
    const p = world.player, def = this.def;
    let dx = p.x - this.x, dy = p.y - this.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const distanceBefore = d;
    dx /= d; dy /= d;
    if (def.shape === 'triangle') {
      const w = Math.sin(world.time * 3 + this.phase) * 0.4;
      const nx = dx - dy * w, ny = dy + dx * w;
      dx = nx; dy = ny;
    }
    this.routeCooldown -= dt;
    // O grafo de cantos só é consultado quando há falta de progresso, nunca por inimigo/frame.
    if (!def.boss && this.stuckT > 0.3 && this.routeCooldown <= 0 && world.office) {
      this.routePoint = world.office.cursorWaypoint(this.x, this.y, p.x, p.y, this.r + 3);
      this.routeCooldown = 0.2;
    }
    if (this.routePoint && this.stuckT > 0.3 && this.phaseT <= 0) {
      const rx = this.routePoint.x - this.x, ry = this.routePoint.y - this.y, rd = Math.sqrt(rx * rx + ry * ry);
      if (rd > this.r * 1.5) { dx = rx / rd; dy = ry / rd; }
      else this.routePoint = null;
    }
    const k = Math.min(1, dt * 6);
    if (def.boss) {
      this._updateBossAttack(dt, world);
      const sway = Math.sin(world.time * 1.15 + this.phase) * 0.16;
      const bx = dx - dy * sway, by = dy + dx * sway;
      dx = bx; dy = by;
      if (this.bossAttack?.type === 'charge' && this.bossAttack.phase === 'dash') {
        dx = this.bossAttack.dx; dy = this.bossAttack.dy;
        this.vx = dx * this.speed * 2.65; this.vy = dy * this.speed * 2.65;
      } else {
        const telegraphSlow = this.bossAttack?.phase === 'telegraph' ? 0.62 : 1;
        this.vx += (dx * this.speed * telegraphSlow - this.vx) * k;
        this.vy += (dy * this.speed * telegraphSlow - this.vy) * k;
      }
    } else if (def.ranged) {
      const preferred = def.ranged.preferredRange;
      const distanceFactor = d < preferred * 0.82 ? -1 : d > preferred * 1.18 ? 0.58 : 0;
      const strafe = Math.sin(world.time * 0.9 + this.phase) * 0.28;
      const rx = dx * distanceFactor - dy * strafe, ry = dy * distanceFactor + dx * strafe;
      const terrainFactor = Math.min(this.terrainSlow || 1, this.signalSlow || 1);
      this.vx += (rx * this.speed * terrainFactor - this.vx) * k;
      this.vy += (ry * this.speed * terrainFactor - this.vy) * k;
      this._updateRangedAttack(dt, world);
    } else {
      const terrainFactor = Math.min(this.terrainSlow || 1, this.signalSlow || 1);
      this.vx += (dx * this.speed * terrainFactor - this.vx) * k;
      this.vy += (dy * this.speed * terrainFactor - this.vy) * k;
    }

    // separação suave (alternando metade dos inimigos por tick)
    if (((world.tick + this.id) & 1) === 0) {
      const near = world.spatial.query(this.x, this.y, this.r + 22);
      let sx = 0, sy = 0;
      for (let i = 0; i < near.length; i++) {
        const o = near[i];
        if (o === this) continue;
        const ox = this.x - o.x, oy = this.y - o.y, rr = this.r + o.r, d2 = ox * ox + oy * oy;
        if (d2 < rr * rr && d2 > 0.01) {
          const dd = Math.sqrt(d2), pen = (rr - dd) / rr;
          sx += (ox / dd) * pen; sy += (oy / dd) * pen;
        }
      }
      this.x += sx * dt * 2 * 260; this.y += sy * dt * 2 * 260;
    }

    const f = Math.exp(-8 * dt);
    this.kx *= f; this.ky *= f;
    this.x += (this.vx + this.kx) * dt; this.y += (this.vy + this.ky) * dt;
    const a = world.arena;
    this.x = Math.min(Math.max(this.x, this.r), a.w - this.r);
    this.y = Math.min(Math.max(this.y, this.r), a.h - this.r);
    if (this.phaseT > 0) {
      this.phaseT -= dt;
    } else if (def.boss) {
      // Bosses não podem ser estacionados atrás de mobiliário ou pilares.
    } else {
      const canBreak = def.boss || def.heavy || def.elite || def.id === 'brute';
      // Inimigos que quebram móveis não deslizam: evitamos a consulta e a alocação.
      if (!canBreak && world.office) {
        const contacts = world.office.resolveCircleSliding(this, this.r, null, obstacleContacts);
        for (let i = 0; i < contacts.length; i++) {
          const obstacle = contacts[i];
          if (obstacle.destructible) world.office.damageObstacle(obstacle, dt * (def.id === 'square' ? 0.9 : 0.65));
        }
      }
    }
    const adx = p.x - this.x, ady = p.y - this.y;
    const distanceAfter = Math.sqrt(adx * adx + ady * ady);
    const progress = distanceBefore - distanceAfter;
    if (progress < Math.max(0.35, this.speed * dt * 0.06)) this.stuckT += dt;
    else this.stuckT = Math.max(0, this.stuckT - dt * 2.5);
    if (this.stuckT > 2.5 && this.phaseT <= 0 && !def.boss) {
      this.phaseT = 0.85; this.stuckT = 0; this.routePoint = null;
    }

    if (def.shape === 'triangle') this.rot = Math.atan2(this.vy, this.vx);
    else this.rot += dt * 0.8;
    if (this.flash > 0) this.flash -= dt;
  }

  draw(ctx, world) {
    const def = this.def, r = this.r;
    ctx.save(); ctx.translate(this.x, this.y);
    if (this.stunnedT > 0) {
      const pulse = 0.75 + 0.25 * Math.sin(world.time * 18);
      ctx.strokeStyle = '#e6a7ff'; ctx.globalAlpha = pulse; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, this.r + 8, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#f4d7ff'; for (let i = 0; i < 3; i++) { const x = (i - 1) * 9; ctx.fillRect(x - 2, -this.r - 18 - (i % 2) * 3, 4, 4); }
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = this.phaseT > 0 ? 0.48 : 1;
    if (def.ranged && !def.boss) this._drawRangedTelegraph(ctx, world);
    if (def.boss) {
      this._drawBossTelegraph(ctx, world);
      ctx.rotate(this.rot);
      const pulse = 1 + Math.sin(world.time * 5 + this.phase) * 0.045;
      ctx.save(); ctx.rotate(-this.rot); ctx.globalAlpha = 0.28;
      ctx.strokeStyle = def.color; ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
      ctx.beginPath(); ctx.arc(0, 0, r * 1.35 * pulse, 0, TAU); ctx.stroke();
      ctx.setLineDash([]); ctx.restore();
      ctx.beginPath();
      const points = 8;
      for (let i = 0; i < points; i++) {
        const a = i * TAU / points, rr = i % 2 ? r * 0.83 : r * 1.05;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath(); ctx.lineJoin = 'round'; ctx.fillStyle = this.flash > 0 ? '#fff' : def.fill;
      ctx.strokeStyle = def.color; ctx.lineWidth = 5; ctx.fill(); ctx.stroke();
      ctx.rotate(-this.rot);
      ctx.fillStyle = '#fff'; ctx.fillRect(-r * 0.42, -r * 0.12, r * 0.2, r * 0.11); ctx.fillRect(r * 0.22, -r * 0.12, r * 0.2, r * 0.11);
      const barW = r * 2.7, barY = -r * 1.42;
      ctx.fillStyle = 'rgba(0,0,0,.78)'; ctx.fillRect(-barW / 2, barY, barW, 8);
      ctx.fillStyle = def.color; ctx.fillRect(-barW / 2, barY, barW * Math.max(0, this.hp / this.maxHp), 8);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(-barW / 2, barY, barW, 8);
      ctx.restore();
      for (const projectile of this.bossProjectiles) {
        if (!projectile.active) continue;
        ctx.save(); ctx.globalAlpha = 0.88; ctx.fillStyle = '#ff4f5e'; ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(projectile.x, projectile.y, projectile.r + 4, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff1cf'; ctx.beginPath(); ctx.arc(projectile.x, projectile.y, projectile.r * 0.42, 0, TAU); ctx.fill(); ctx.restore();
      }
      return;
    }
    if (world?.dragQueenMode) {
      if (!dragQueenSprite && typeof Image !== 'undefined') { dragQueenSprite = new Image(); dragQueenSprite.src = '/assets/enemies/drag-queen-pixel.png'; }
      if (dragQueenSprite?.complete && dragQueenSprite.naturalWidth) {
        const size = (world?.player?.r || 18) * PLAYER_RENDER_SCALE;
        const sx = dragQueenSprite.naturalWidth * DRAG_QUEEN_CROP.x;
        const sy = dragQueenSprite.naturalHeight * DRAG_QUEEN_CROP.y;
        const sw = dragQueenSprite.naturalWidth * DRAG_QUEEN_CROP.w;
        const sh = dragQueenSprite.naturalHeight * DRAG_QUEEN_CROP.h;
        const ratio = sw / sh, dw = size * ratio;
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = this.phaseT > 0 ? 0.42 : (this.flash > 0 ? 0.65 : 1);
        ctx.drawImage(dragQueenSprite, sx, sy, sw, sh, -dw / 2, -size / 2, dw, size);
        ctx.restore(); return;
      }
    }
    ctx.beginPath();
    if (def.shape === 'triangle') {
      const t = r * 1.25;
      ctx.moveTo(t, 0); ctx.lineTo(-t * 0.7, t * 0.85); ctx.lineTo(-t * 0.7, -t * 0.85); ctx.closePath();
    } else if (def.shape === 'diamond') {
      ctx.moveTo(0, -r * 1.25); ctx.lineTo(r * 0.85, 0); ctx.lineTo(0, r * 1.25); ctx.lineTo(-r * 0.85, 0); ctx.closePath();
    } else if (def.shape === 'hexagon') {
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.closePath();
    } else {
      ctx.rect(-r, -r, r * 2, r * 2);
    }
    ctx.lineJoin = 'round'; ctx.strokeStyle = def.color;
    ctx.globalAlpha = 0.25; ctx.lineWidth = 7; ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = this.flash > 0 ? '#ffffff' : def.fill; ctx.fill();
    ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
}
