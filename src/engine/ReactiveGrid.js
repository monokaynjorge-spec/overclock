const TAU = Math.PI * 2;

/** Grade de fundo com física de ondas: impulsos de explosões/dashes se propagam como ondulações. */
export class ReactiveGrid {
  constructor(w, h, spacing = 64) {
    this.w = w; this.h = h; this.s = spacing;
    this.cols = Math.floor(w / spacing) + 1;
    this.rows = Math.floor(h / spacing) + 1;
    const n = this.cols * this.rows;
    this.dx = new Float32Array(n); this.dy = new Float32Array(n);
    this.vx = new Float32Array(n); this.vy = new Float32Array(n);
    this.minor = 'rgba(70,105,125,0.10)';
    this.major = 'rgba(45,90,115,0.18)';
    this.border = '#607080';
  }
  reset() { this.dx.fill(0); this.dy.fill(0); this.vx.fill(0); this.vy.fill(0); }

  /** Empurra os pontos para fora do centro (force > 0) ou para dentro (force < 0). */
  impulse(x, y, radius, force) {
    const s = this.s, { cols, rows, vx, vy } = this;
    const i0 = Math.max(0, Math.floor((x - radius) / s)), i1 = Math.min(cols - 1, Math.ceil((x + radius) / s));
    const j0 = Math.max(0, Math.floor((y - radius) / s)), j1 = Math.min(rows - 1, Math.ceil((y + radius) / s));
    const r2 = radius * radius;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const ddx = i * s - x, ddy = j * s - y, d2 = ddx * ddx + ddy * ddy;
        if (d2 > r2 || d2 < 1e-4) continue;
        const d = Math.sqrt(d2), k = (force * (1 - d / radius)) / d, idx = j * cols + i;
        vx[idx] += ddx * k; vy[idx] += ddy * k;
      }
    }
  }

  update() {
    const { cols, rows, dx, dy, vx, vy } = this;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const lx = i > 0 ? dx[k - 1] : 0, rx = i < cols - 1 ? dx[k + 1] : 0;
        const ux = j > 0 ? dx[k - cols] : 0, bx = j < rows - 1 ? dx[k + cols] : 0;
        const ly = i > 0 ? dy[k - 1] : 0, ry = i < cols - 1 ? dy[k + 1] : 0;
        const uy = j > 0 ? dy[k - cols] : 0, by = j < rows - 1 ? dy[k + cols] : 0;
        vx[k] = (vx[k] + ((lx + rx + ux + bx) * 0.25 - dx[k]) * 0.14 - dx[k] * 0.012) * 0.94;
        vy[k] = (vy[k] + ((ly + ry + uy + by) * 0.25 - dy[k]) * 0.14 - dy[k] * 0.012) * 0.94;
      }
    }
    for (let k = 0; k < dx.length; k++) { dx[k] += vx[k]; dy[k] += vy[k]; }
  }

  draw(ctx, cam) {
    const { cols, rows, s, dx, dy } = this;
    const i0 = Math.max(0, Math.floor(cam.left / s) - 1), i1 = Math.min(cols - 1, Math.ceil(cam.right / s) + 1);
    const j0 = Math.max(0, Math.floor(cam.top / s) - 1), j1 = Math.min(rows - 1, Math.ceil(cam.bottom / s) + 1);
    if (i1 >= i0 && j1 >= j0) {
      ctx.lineWidth = 1;
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? this.major : this.minor;
        ctx.beginPath();
        for (let j = j0; j <= j1; j++) {
          if ((j % 4 === 0) !== (pass === 1)) continue;
          for (let i = i0; i <= i1; i++) {
            const k = j * cols + i, x = i * s + dx[k], y = j * s + dy[k];
            if (i === i0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
        }
        for (let i = i0; i <= i1; i++) {
          if ((i % 4 === 0) !== (pass === 1)) continue;
          for (let j = j0; j <= j1; j++) {
            const k = j * cols + i, x = i * s + dx[k], y = j * s + dy[k];
            if (j === j0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
        }
        ctx.stroke();
      }
    }
    ctx.strokeStyle = this.border;
    ctx.globalAlpha = 0.25; ctx.lineWidth = 12; ctx.strokeRect(0, 0, this.w, this.h);
    ctx.globalAlpha = 1; ctx.lineWidth = 3; ctx.strokeRect(0, 0, this.w, this.h);
  }
}
