const N = 1800, NT = 80, TAU = Math.PI * 2;

/** Pool fixo de partículas vetoriais (faíscas, anéis, pontos) e textos flutuantes. */
export class ParticleSystem {
  constructor() {
    this.p = [];
    for (let i = 0; i < N; i++) this.p.push({ a: false, kind: 0, t: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, size: 2, color: '#fff', r0: 0, r1: 0 });
    this.cursor = 0;
    this.texts = [];
    for (let i = 0; i < NT; i++) this.texts.push({ a: false, t: 0, max: 0.8, x: 0, y: 0, str: '', color: '#fff', size: 14 });
    this.tc = 0;
  }
  clear() { for (const p of this.p) p.a = false; for (const t of this.texts) t.a = false; }
  _alloc() {
    const p = this.p;
    for (let n = 0; n < N; n++) {
      const i = (this.cursor + n) % N;
      if (!p[i].a) { this.cursor = (i + 1) % N; return p[i]; }
    }
    const q = p[this.cursor]; this.cursor = (this.cursor + 1) % N; return q;
  }
  burst(x, y, color, count, speed, life, size = 2) {
    for (let i = 0; i < count; i++) {
      const q = this._alloc(), a = Math.random() * TAU, s = speed * (0.25 + Math.random() * 0.75);
      q.a = true; q.kind = 0; q.t = 0; q.max = life * (0.6 + Math.random() * 0.6);
      q.x = x; q.y = y; q.vx = Math.cos(a) * s; q.vy = Math.sin(a) * s; q.size = size; q.color = color;
    }
  }
  ring(x, y, color, r1, life, width = 3) {
    const q = this._alloc();
    q.a = true; q.kind = 1; q.t = 0; q.max = life; q.x = x; q.y = y; q.r0 = 4; q.r1 = r1; q.size = width; q.color = color;
  }
  trail(x, y, color, size, life = 0.3) {
    const q = this._alloc();
    q.a = true; q.kind = 2; q.t = 0; q.max = life; q.x = x; q.y = y; q.vx = 0; q.vy = 0; q.size = size; q.color = color;
  }
  text(x, y, str, color = '#fff', size = 14) {
    const t = this.texts[this.tc]; this.tc = (this.tc + 1) % NT;
    t.a = true; t.t = 0; t.max = 0.8; t.x = x + (Math.random() - 0.5) * 14; t.y = y; t.str = str; t.color = color; t.size = size;
  }
  update(dt) {
    const drag = Math.exp(-3.2 * dt);
    for (const p of this.p) {
      if (!p.a) continue;
      p.t += dt;
      if (p.t >= p.max) { p.a = false; continue; }
      if (p.kind === 0) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= drag; p.vy *= drag; }
    }
    for (const t of this.texts) {
      if (!t.a) continue;
      t.t += dt; t.y -= 38 * dt;
      if (t.t >= t.max) t.a = false;
    }
  }
  draw(ctx, cam) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const p of this.p) {
      if (!p.a) continue;
      if (!cam.inView(p.x, p.y, p.kind === 1 ? p.r1 : 20)) continue;
      const k = p.t / p.max;
      if (p.kind === 0) {
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = p.color; ctx.lineWidth = p.size;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); ctx.stroke();
      } else if (p.kind === 1) {
        const e = 1 - (1 - k) * (1 - k), r = p.r0 + (p.r1 - p.r0) * e;
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = p.color; ctx.lineWidth = p.size * (1 - k) + 0.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
      } else {
        ctx.globalAlpha = (1 - k) * 0.8; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, p.size * (1 - k * 0.7)), 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
    ctx.save();
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      if (!t.a || !cam.inView(t.x, t.y, 40)) continue;
      const k = t.t / t.max;
      ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      ctx.font = `700 ${t.size}px ui-monospace, Consolas, monospace`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(t.str, t.x, t.y);
      ctx.fillStyle = t.color; ctx.fillText(t.str, t.x, t.y);
    }
    ctx.restore();
  }
}
