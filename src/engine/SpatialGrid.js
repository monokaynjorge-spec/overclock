/** Hash espacial uniforme. query() devolve um array reutilizado: não aninhe consultas. */
export class SpatialGrid {
  constructor(cell = 96) {
    this.cell = cell;
    this.cells = new Map();
    this.pool = [];
    this.out = [];
  }
  _key(cx, cy) { return (cx + 512) * 2048 + (cy + 512); }
  clear() {
    for (const a of this.cells.values()) { a.length = 0; this.pool.push(a); }
    this.cells.clear();
  }
  insert(e) {
    const c = this.cell;
    const k = this._key(Math.floor(e.x / c), Math.floor(e.y / c));
    let a = this.cells.get(k);
    if (!a) { a = this.pool.pop() || []; this.cells.set(k, a); }
    a.push(e);
  }
  query(x, y, r) {
    const out = this.out; out.length = 0;
    const c = this.cell;
    const x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c);
    const y0 = Math.floor((y - r) / c), y1 = Math.floor((y + r) / c);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        const a = this.cells.get(this._key(cx, cy));
        if (a) for (let i = 0; i < a.length; i++) out.push(a[i]);
      }
    }
    return out;
  }
}
