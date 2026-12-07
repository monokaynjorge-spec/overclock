export class Camera {
  constructor() {
    this.x = 0; this.y = 0; this.w = 800; this.h = 600;
    this.zoom = 1;
    this.trauma = 0; this.ox = 0; this.oy = 0; this.bounds = null;
  }
  resize(w, h, zoom = this.zoom) { this.w = w; this.h = h; this.zoom = Math.max(0.01, Number(zoom) || 1); this._clamp(); }
  setZoom(zoom) { this.zoom = Math.max(0.01, Number(zoom) || 1); this._clamp(); }
  setBounds(x0, y0, x1, y1) { this.bounds = { x0, y0, x1, y1 }; }
  _clamp() {
    const b = this.bounds; if (!b) return;
    const hw = this.worldW / 2, hh = this.worldH / 2;
    this.x = (b.x1 - b.x0 <= this.worldW) ? (b.x0 + b.x1) / 2 : Math.min(Math.max(this.x, b.x0 + hw), b.x1 - hw);
    this.y = (b.y1 - b.y0 <= this.worldH) ? (b.y0 + b.y1) / 2 : Math.min(Math.max(this.y, b.y0 + hh), b.y1 - hh);
  }
  snap(x, y) { this.x = x; this.y = y; this._clamp(); }
  follow(x, y, dt) {
    const k = 1 - Math.exp(-9 * dt);
    this.x += (x - this.x) * k; this.y += (y - this.y) * k;
    this._clamp();
  }
  shake(amount) { this.trauma = Math.min(1, this.trauma + amount); }
  update(dt) {
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const s = this.trauma * this.trauma * 22;
    this.ox = (Math.random() * 2 - 1) * s;
    this.oy = (Math.random() * 2 - 1) * s;
  }
  begin(ctx) {
    ctx.save();
    if (this.zoom === 1) {
      ctx.translate(Math.round(this.w / 2 - this.x + this.ox), Math.round(this.h / 2 - this.y + this.oy));
      return;
    }
    ctx.translate(this.w / 2 + (this.ox - this.x) * this.zoom, this.h / 2 + (this.oy - this.y) * this.zoom);
    ctx.scale(this.zoom, this.zoom);
  }
  end(ctx) { ctx.restore(); }
  worldToScreen(x, y) { return { x: this.w / 2 + (x - this.x + this.ox) * this.zoom, y: this.h / 2 + (y - this.y + this.oy) * this.zoom }; }
  screenToWorld(x, y) { return { x: this.x + (x - this.w / 2) / this.zoom - this.ox, y: this.y + (y - this.h / 2) / this.zoom - this.oy }; }
  get worldW() { return this.w / this.zoom; }
  get worldH() { return this.h / this.zoom; }
  get left() { return this.x - this.worldW / 2; }
  get right() { return this.x + this.worldW / 2; }
  get top() { return this.y - this.worldH / 2; }
  get bottom() { return this.y + this.worldH / 2; }
  inView(x, y, m = 0) { return x > this.left - m && x < this.right + m && y > this.top - m && y < this.bottom + m; }
}
