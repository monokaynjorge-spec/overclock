import { SCENARIOS, scenarioForWave } from '../data/scenarios.js';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export class OfficeMap {
  constructor(w, h) {
    this.w = w; this.h = h; this.obstacles = []; this.decor = []; this.scenarioIndex = -1;
    this.setWave(1);
  }
  setWave(wave) {
    const scenario = scenarioForWave(wave), index = SCENARIOS.indexOf(scenario);
    if (index === this.scenarioIndex) return false;
    this.scenarioIndex = index; this.scenario = scenario;
    this.buildScenario();
    return true;
  }
  buildScenario() {
    this.obstacles.length = 0; this.decor.length = 0;
    const sizes = {
      shelf: [100, 220], archiveShelf: [112, 226], medicalCabinet: [112, 188], bookcase: [116, 206], fileCabinet: [90, 170], cabinet: [78, 184],
      hallColumn: [72, 72], column: [72, 72], pillar: [72, 72], treeBase: [104, 104], planter: [112, 86], fountain: [132, 132], kiosk: [168, 124],
      clinicBed: [190, 88], partition: [148, 44], podium: [118, 108], bench: [142, 48], crateStack: [132, 112],
    };
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
      const kind = this.scenario.obstacleKinds[(row * 4 + col + (row % 2)) % this.scenario.obstacleKinds.length];
      const [ow, oh] = sizes[kind] || [194, 94];
      const x = 300 + col * 850 + (row % 2) * 50, y = 300 + row * 850;
      if (x + ow < this.w - 72 && y + oh < this.h - 72) {
        const structural = ['hallColumn', 'column', 'pillar', 'fountain', 'treeBase'].includes(kind);
        this.obstacles.push({ x, y, w: ow, h: oh, kind, seed: row * 4 + col, destructible: !structural, pressure: 0, destroyed: false });
      }
    }
    this.scenario.props.forEach((kind, i) => {
      const col = i % 4, row = Math.floor(i / 4);
      const x = 160 + col * (this.w - 320) / 3 + (row % 2) * 40;
      const y = row % 2 ? this.h - 155 : 155;
      this.decor.push({ kind, x, y, seed: i, w: kind === 'carpet' ? 520 : undefined, h: kind === 'carpet' ? 180 : undefined });
    });
  }
  reset() {}
  resolveCircle(entity, radius = entity.r) {
    // Iterações curtas resolvem cantos onde a separação de uma mesa pode
    // empurrar a hitbox maior contra outra peça próxima do escritório.
    for (let pass = 0; pass < 3; pass++) {
      let resolved = false;
      for (const o of this.obstacles) {
        if (o.destroyed) continue;
        const nx = clamp(entity.x, o.x, o.x + o.w), ny = clamp(entity.y, o.y, o.y + o.h);
        let dx = entity.x - nx, dy = entity.y - ny, d2 = dx * dx + dy * dy;
        if (d2 >= radius * radius) continue;
        resolved = true;
        if (d2 < 0.0001) {
          const left = Math.abs(entity.x - o.x), right = Math.abs(o.x + o.w - entity.x), top = Math.abs(entity.y - o.y), bottom = Math.abs(o.y + o.h - entity.y);
          const edge = Math.min(left, right, top, bottom);
          if (edge === left) { entity.x = o.x - radius; entity.vx = Math.min(0, entity.vx); }
          else if (edge === right) { entity.x = o.x + o.w + radius; entity.vx = Math.max(0, entity.vx); }
          else if (edge === top) { entity.y = o.y - radius; entity.vy = Math.min(0, entity.vy); }
          else { entity.y = o.y + o.h + radius; entity.vy = Math.max(0, entity.vy); }
          continue;
        }
        const d = Math.sqrt(d2), push = radius - d; dx /= d; dy /= d; entity.x += dx * push; entity.y += dy * push;
        if (Math.abs(dx) > Math.abs(dy)) entity.vx = 0; else entity.vy = 0;
      }
      if (!resolved) break;
    }
  }
  resolveCircleSliding(entity, radius = entity.r, onContact = null, contacts = []) {
    // O buffer opcional evita uma alocação por inimigo a cada subpasso.
    contacts.length = 0;
    for (let pass = 0; pass < 2; pass++) for (const o of this.obstacles) {
      if (o.destroyed) continue;
      const nx = clamp(entity.x, o.x, o.x + o.w), ny = clamp(entity.y, o.y, o.y + o.h);
      let dx = entity.x - nx, dy = entity.y - ny, d2 = dx * dx + dy * dy;
      if (d2 >= radius * radius) continue;
      if (!contacts.includes(o)) contacts.push(o);
      if (onContact) onContact(o);
      if (d2 < 0.0001) {
        const left = Math.abs(entity.x - o.x), right = Math.abs(o.x + o.w - entity.x), top = Math.abs(entity.y - o.y), bottom = Math.abs(o.y + o.h - entity.y);
        if (Math.min(left, right) <= Math.min(top, bottom)) {
          if (left < right) { entity.x = o.x - radius; entity.vx = Math.min(0, entity.vx); }
          else { entity.x = o.x + o.w + radius; entity.vx = Math.max(0, entity.vx); }
        } else if (top < bottom) { entity.y = o.y - radius; entity.vy = Math.min(0, entity.vy); }
        else { entity.y = o.y + o.h + radius; entity.vy = Math.max(0, entity.vy); }
        continue;
      }
      const d = Math.sqrt(d2), push = radius - d; dx /= d; dy /= d;
      if (Math.abs(dx) >= Math.abs(dy)) { entity.x += dx * push; entity.vx = 0; }
      else { entity.y += dy * push; entity.vy = 0; }
    }
    return contacts;
  }
  damageObstacle(obstacle, amount = 1) {
    if (!obstacle || obstacle.destroyed || !obstacle.destructible) return false;
    obstacle.pressure = (obstacle.pressure || 0) + amount;
    if (obstacle.pressure >= 2.2) { obstacle.destroyed = true; return true; }
    return false;
  }
  segmentHitsObstacle(x0, y0, x1, y1, radius = 0) {
    const hitRect = (left, top, right, bottom) => {
      const dx = x1 - x0, dy = y1 - y0; let lo = 0, hi = 1;
      for (const [origin, delta, min, max] of [[x0, dx, left, right], [y0, dy, top, bottom]]) {
        if (Math.abs(delta) < 1e-9) { if (origin < min || origin > max) return false; continue; }
        let a = (min - origin) / delta, b = (max - origin) / delta;
        if (a > b) [a, b] = [b, a]; lo = Math.max(lo, a); hi = Math.min(hi, b); if (lo > hi) return false;
      }
      return hi >= 0 && lo <= 1;
    };
    return this.obstacles.some((o) => !o.destroyed && hitRect(o.x - radius, o.y - radius, o.x + o.w + radius, o.y + o.h + radius));
  }
  resolveOrientedBox(entity, halfWidth, halfLength, forwardAngle) {
    const c = Math.cos(forwardAngle), s = Math.sin(forwardAngle);
    const forward = { x: c, y: s }, side = { x: -s, y: c };
    const axes = [{ x: 1, y: 0 }, { x: 0, y: 1 }, side, forward];
    for (let pass = 0; pass < 6; pass++) {
      let resolved = false;
      for (const o of this.obstacles) {
        if (o.destroyed) continue;
        const dx = entity.x - (o.x + o.w / 2), dy = entity.y - (o.y + o.h / 2);
        let minOverlap = Infinity, nx = 0, ny = 0;
        for (const axis of axes) {
          const boxRadius = halfWidth * Math.abs(axis.x * side.x + axis.y * side.y)
            + halfLength * Math.abs(axis.x * forward.x + axis.y * forward.y);
          const obstacleRadius = o.w / 2 * Math.abs(axis.x) + o.h / 2 * Math.abs(axis.y);
          const projection = dx * axis.x + dy * axis.y;
          const overlap = boxRadius + obstacleRadius - Math.abs(projection);
          if (overlap <= 0) { minOverlap = -1; break; }
          if (overlap < minOverlap) {
            const sign = projection >= 0 ? 1 : -1;
            minOverlap = overlap; nx = axis.x * sign; ny = axis.y * sign;
          }
        }
        if (minOverlap <= 0) continue;
        resolved = true;
        entity.x += nx * (minOverlap + 0.05); entity.y += ny * (minOverlap + 0.05);
        const into = entity.vx * nx + entity.vy * ny;
        if (into < 0) { entity.vx -= into * nx; entity.vy -= into * ny; }
      }
      if (!resolved) break;
    }
  }
  cursorWaypoint(sx, sy, tx, ty, radius = 18) {
    const pad = Math.max(0, radius);
    const rects = this.obstacles.filter((o) => !o.destroyed).map((o) => ({ left: o.x - pad, right: o.x + o.w + pad, top: o.y - pad, bottom: o.y + o.h + pad }));
    const inside = (p, r) => p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom;
    const blockedSegment = (a, b, r) => {
      let lo = 0, hi = 1;
      const dx = b.x - a.x, dy = b.y - a.y;
      for (const [origin, delta, min, max] of [[a.x, dx, r.left, r.right], [a.y, dy, r.top, r.bottom]]) {
        if (Math.abs(delta) < 1e-9) {
          if (origin <= min || origin >= max) return false;
          continue;
        }
        let t1 = (min - origin) / delta, t2 = (max - origin) / delta;
        if (t1 > t2) [t1, t2] = [t2, t1];
        lo = Math.max(lo, t1); hi = Math.min(hi, t2);
        if (lo >= hi) return false;
      }
      return hi - lo > 1e-7 && hi > 0 && lo < 1;
    };
    const clear = (a, b) => rects.every((r) => !blockedSegment(a, b, r));
    const start = { x: sx, y: sy };
    const goal = { x: clamp(tx, radius, this.w - radius), y: clamp(ty, radius, this.h - radius), final: true };

    // Se o ponteiro está sobre uma mesa, aproxima o destino da borda livre mais próxima.
    for (let pass = 0; pass < rects.length * 2; pass++) {
      let pushed = false;
      for (const r of rects) {
        if (!inside(goal, r)) continue;
        const edges = [
          { d: goal.x - r.left, x: r.left, y: goal.y },
          { d: r.right - goal.x, x: r.right, y: goal.y },
          { d: goal.y - r.top, x: goal.x, y: r.top },
          { d: r.bottom - goal.y, x: goal.x, y: r.bottom },
        ];
        edges.sort((a, b) => a.d - b.d);
        goal.x = edges[0].x; goal.y = edges[0].y; pushed = true; break;
      }
      if (!pushed) break;
    }
    if (clear(start, goal)) return goal;

    // Grafo de visibilidade com cantos expandidos pelo raio da hitbox.
    const nodes = [start, goal];
    for (const r of rects) {
      const corners = [
        { x: r.left, y: r.top }, { x: r.right, y: r.top },
        { x: r.left, y: r.bottom }, { x: r.right, y: r.bottom },
      ];
      for (const p of corners) {
        if (p.x < radius || p.x > this.w - radius || p.y < radius || p.y > this.h - radius) continue;
        if (rects.some((other) => inside(p, other))) continue;
        if (!nodes.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.01)) nodes.push({ ...p, final: false });
      }
    }

    const dist = Array(nodes.length).fill(Infinity), prev = Array(nodes.length).fill(-1), used = new Set();
    dist[0] = 0;
    for (let step = 0; step < nodes.length; step++) {
      let u = -1;
      for (let i = 0; i < nodes.length; i++) if (!used.has(i) && (u < 0 || dist[i] < dist[u])) u = i;
      if (u < 0 || !Number.isFinite(dist[u])) break;
      if (u === 1) break;
      used.add(u);
      for (let v = 0; v < nodes.length; v++) {
        if (used.has(v) || v === u || !clear(nodes[u], nodes[v])) continue;
        const next = dist[u] + Math.hypot(nodes[v].x - nodes[u].x, nodes[v].y - nodes[u].y);
        if (next < dist[v]) { dist[v] = next; prev[v] = u; }
      }
    }
    if (prev[1] < 0) return goal;
    let first = 1;
    while (prev[first] !== 0 && prev[first] >= 0) first = prev[first];
    return nodes[first];
  }
  draw(ctx, cam) {
    const palette = this.scenario.palette;
    ctx.save(); ctx.fillStyle = palette.floorA; ctx.fillRect(0, 0, this.w, this.h);
    const tile = 64, i0 = Math.max(0, Math.floor(cam.left / tile) - 1), i1 = Math.min(Math.ceil(this.w / tile), Math.ceil(cam.right / tile) + 1), j0 = Math.max(0, Math.floor(cam.top / tile) - 1), j1 = Math.min(Math.ceil(this.h / tile), Math.ceil(cam.bottom / tile) + 1);
    for (let y = j0 * tile; y <= j1 * tile; y += tile) for (let x = i0 * tile; x <= i1 * tile; x += tile) {
      ctx.fillStyle = ((x / tile + y / tile) % 2) ? palette.floorA : palette.floorB; ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
    }
    ctx.strokeStyle = `${palette.grout}88`; ctx.lineWidth = 1;
    for (let x = i0 * tile; x <= i1 * tile; x += tile) { ctx.beginPath(); ctx.moveTo(x, j0 * tile); ctx.lineTo(x, j1 * tile); ctx.stroke(); }
    for (let y = j0 * tile; y <= j1 * tile; y += tile) { ctx.beginPath(); ctx.moveTo(i0 * tile, y); ctx.lineTo(i1 * tile, y); ctx.stroke(); }
    for (const d of this.decor) if (this.visible(d, cam)) this.drawDecor(ctx, d);
    for (const o of this.obstacles) if (!o.destroyed && this.visible(o, cam)) this.drawObstacle(ctx, o);
    ctx.strokeStyle = palette.wall; ctx.lineWidth = 10; ctx.strokeRect(0, 0, this.w, this.h);
    ctx.restore();
  }
  visible(o, cam) { return (o.x || 0) + (o.w || 80) >= cam.left && (o.x || 0) <= cam.right && (o.y || 0) + (o.h || 80) >= cam.top && (o.y || 0) <= cam.bottom; }
  drawDecor(ctx, d) {
    const p = this.scenario.palette, x = d.x, y = d.y;
    ctx.save(); ctx.imageSmoothingEnabled = false;
    if (d.kind === 'carpet') { ctx.fillStyle = p.accent; ctx.globalAlpha = 0.35; ctx.fillRect(x - 260, y - 90, 520, 180); ctx.globalAlpha = 1; ctx.strokeStyle = p.wood; ctx.lineWidth = 5; ctx.strokeRect(x - 252, y - 82, 504, 164); }
    else if (d.kind === 'plant' || d.kind === 'flowerBed') { ctx.fillStyle = '#704a3c'; ctx.fillRect(x - 18, y + 8, 36, 26); ctx.fillStyle = p.accent; for (let i = 0; i < 6; i++) ctx.fillRect(x - 25 + (i % 3) * 17, y - 22 + Math.floor(i / 3) * 15, 13, 22); }
    else if (d.kind === 'light' || d.kind === 'industrialLight' || d.kind === 'lampPost' || d.kind === 'lamp') { ctx.fillStyle = `${p.accent}66`; ctx.fillRect(x - 42, y - 14, 84, 28); ctx.fillStyle = '#fff0b2'; ctx.fillRect(x - 29, y - 5, 58, 10); ctx.fillStyle = p.dark; ctx.fillRect(x - 34, y - 9, 6, 18); ctx.fillRect(x + 28, y - 9, 6, 18); }
    else if (d.kind === 'flag' || d.kind === 'banner') { ctx.fillStyle = p.dark; ctx.fillRect(x - 2, y - 36, 4, 72); ctx.fillStyle = p.accent; ctx.fillRect(x + 2, y - 33, 42, 25); ctx.fillStyle = '#f0e4c8'; ctx.fillRect(x + 14, y - 26, 12, 10); }
    else if (d.kind === 'clock') { ctx.fillStyle = p.dark; ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#f4edcf'; ctx.beginPath(); ctx.arc(x, y, 17, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = p.dark; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 10); ctx.moveTo(x, y); ctx.lineTo(x + 9, y + 4); ctx.stroke(); }
    else if (['noticeboard', 'mural', 'chalkboard', 'clinicPoster', 'worksBoard', 'roadMap', 'sectorSign', 'serviceSign', 'crossSign', 'seal', 'emblem', 'sign'].includes(d.kind)) { ctx.fillStyle = p.dark; ctx.fillRect(x - 43, y - 28, 86, 56); ctx.fillStyle = d.kind === 'crossSign' ? '#eaf1e8' : p.floorA; ctx.fillRect(x - 37, y - 22, 74, 44); ctx.fillStyle = p.accent; ctx.fillRect(x - 29, y - 13, 22, 7); ctx.fillRect(x + 2, y - 13, 29, 5); ctx.fillStyle = p.wood; ctx.fillRect(x - 29, y + 2, 58, 4); ctx.fillRect(x - 29, y + 11, 42, 4); if (d.kind === 'crossSign') { ctx.fillStyle = '#d65b4a'; ctx.fillRect(x - 5, y - 18, 10, 28); ctx.fillRect(x - 14, y - 9, 28, 10); } }
    else if (d.kind === 'bench') { ctx.fillStyle = p.dark; ctx.fillRect(x - 36, y - 8, 72, 22); ctx.fillStyle = p.wood; for (let i = 0; i < 3; i++) ctx.fillRect(x - 34, y - 7 + i * 7, 68, 4); ctx.fillStyle = p.dark; ctx.fillRect(x - 26, y + 14, 5, 12); ctx.fillRect(x + 21, y + 14, 5, 12); }
    else if (d.kind === 'queueMark') { ctx.strokeStyle = p.accent; ctx.lineWidth = 5; ctx.setLineDash([10, 8]); ctx.beginPath(); ctx.moveTo(x - 38, y); ctx.lineTo(x + 38, y); ctx.stroke(); ctx.setLineDash([]); }
    else { ctx.fillStyle = p.dark; ctx.fillRect(x - 15, y - 18, 30, 36); ctx.fillStyle = d.kind === 'cone' || d.kind === 'fireExtinguisher' ? '#e77739' : p.accent; ctx.fillRect(x - 10, y - 12, 20, 22); ctx.fillStyle = p.floorA; ctx.fillRect(x - 8, y - 3, 16, 5); ctx.fillStyle = p.wood; ctx.fillRect(x - 18, y + 18, 36, 5); }
    ctx.restore();
  }
  drawObstacle(ctx, o) {
    const p = this.scenario.palette, x = o.x, y = o.y, w = o.w, h = o.h, kind = o.kind;
    ctx.save(); ctx.imageSmoothingEnabled = false; ctx.fillStyle = 'rgba(20,28,32,.24)'; ctx.fillRect(x + 8, y + 10, w, h);
    if (['shelf', 'archiveShelf', 'bookcase', 'medicalCabinet', 'fileCabinet', 'cabinet', 'locker', 'toolCabinet'].includes(kind)) {
      ctx.fillStyle = p.dark; ctx.fillRect(x, y, w, h); ctx.fillStyle = p.wall; ctx.fillRect(x + 6, y + 6, w - 12, h - 12);
      const levels = Math.max(2, Math.floor(h / 42)); for (let i = 1; i < levels; i++) { const yy = y + i * h / levels; ctx.fillStyle = p.wood; ctx.fillRect(x + 5, yy, w - 10, 5); ctx.fillStyle = p.accent; for (let j = 0; j < 3; j++) ctx.fillRect(x + 12 + j * Math.max(18, (w - 36) / 3), yy - 16, 12, 14); }
    } else if (kind === 'clinicBed') {
      ctx.fillStyle = p.dark; ctx.fillRect(x, y + 8, w, h - 12); ctx.fillStyle = '#f2f1df'; ctx.fillRect(x + 8, y + 3, w - 16, h - 22); ctx.fillStyle = '#fff'; ctx.fillRect(x + 12, y + 8, 38, 24); ctx.fillStyle = p.accent; ctx.fillRect(x + w * .55, y + 10, w * .36, 5); ctx.fillStyle = p.wood; ctx.fillRect(x + 8, y + h - 7, 8, 12); ctx.fillRect(x + w - 16, y + h - 7, 8, 12);
    } else if (kind === 'fountain') {
      ctx.fillStyle = p.dark; ctx.fillRect(x, y, w, h); ctx.fillStyle = p.wood; ctx.fillRect(x + 8, y + 8, w - 16, h - 16); ctx.fillStyle = '#6397a0'; ctx.fillRect(x + 24, y + 24, w - 48, h - 48); ctx.fillStyle = '#dce8d8'; ctx.fillRect(x + w / 2 - 9, y + h / 2 - 9, 18, 18);
    } else if (kind === 'planter' || kind === 'treeBase') {
      ctx.fillStyle = p.wood; ctx.fillRect(x, y, w, h); ctx.fillStyle = p.accent; ctx.fillRect(x + 8, y + 8, w - 16, h - 16); ctx.fillStyle = kind === 'treeBase' ? '#74513b' : '#3d7a51'; ctx.fillRect(x + w * .35, y + h * .28, w * .3, h * .48); ctx.fillStyle = '#5f9b5e'; ctx.fillRect(x + w * .2, y + h * .18, w * .6, h * .25);
    } else if (kind === 'hallColumn' || kind === 'column' || kind === 'pillar') {
      ctx.fillStyle = p.wood; ctx.fillRect(x, y, w, h); ctx.fillStyle = p.floorA; ctx.fillRect(x + 9, y + 8, w - 18, h - 16); ctx.fillStyle = p.accent; ctx.fillRect(x + 5, y + 5, w - 10, 8); ctx.fillRect(x + 5, y + h - 13, w - 10, 8);
    } else if (kind === 'crateStack') {
      ctx.fillStyle = p.wood; ctx.fillRect(x, y + h * .48, w * .52, h * .52); ctx.fillRect(x + w * .4, y, w * .6, h * .53); ctx.fillStyle = p.accent; ctx.fillRect(x + 8, y + h * .55, w * .4, 5); ctx.fillRect(x + w * .48, y + 10, w * .4, 5); ctx.fillStyle = p.dark; ctx.fillRect(x + w * .2, y + h * .65, 6, h * .25); ctx.fillRect(x + w * .68, y + h * .1, 6, h * .25);
    } else if (kind === 'kiosk' || kind === 'podium') {
      ctx.fillStyle = p.wood; ctx.fillRect(x + 8, y + 20, w - 16, h - 20); ctx.fillStyle = p.accent; ctx.fillRect(x, y, w, 26); ctx.fillStyle = p.dark; ctx.fillRect(x + 12, y + 38, w - 24, 6); ctx.fillRect(x + 18, y + 54, w - 36, 6);
    } else if (kind === 'partition') {
      ctx.fillStyle = p.dark; ctx.fillRect(x, y, w, h); ctx.fillStyle = p.floorA; ctx.fillRect(x + 4, y + 4, w - 8, h - 10); ctx.fillStyle = p.accent; ctx.fillRect(x + 4, y + h - 8, w - 8, 4);
    } else {
      ctx.fillStyle = p.wood; ctx.fillRect(x, y, w, h); ctx.fillStyle = p.floorA; ctx.fillRect(x + 6, y + 4, w - 12, Math.max(10, h * .62)); ctx.fillStyle = p.dark; ctx.fillRect(x + 12, y + 9, Math.min(56, w - 24), Math.min(34, h * .34)); ctx.fillStyle = p.accent; ctx.fillRect(x + 16, y + 13, Math.min(48, w - 32), Math.min(24, h * .25)); ctx.fillStyle = p.dark; ctx.fillRect(x + 14, y + h - 18, w - 28, 6); ctx.fillRect(x + w / 2 - 3, y + h - 12, 6, 12);
      if (kind === 'studentDesk') { ctx.fillStyle = '#d7ae58'; ctx.fillRect(x + w * .62, y + 12, 25, 18); }
      if (kind === 'councilTable' || kind === 'meeting') { ctx.fillStyle = p.accent; ctx.fillRect(x + 16, y + h * .72, w - 32, 6); }
    }
    ctx.strokeStyle = p.dark; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h); ctx.restore();
  }
}
