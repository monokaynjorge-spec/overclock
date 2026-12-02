export const STEP = 1 / 60;

/** Passo fixo de 60 Hz com acumulador, hitstop e câmera lenta (em tempo real). */
export class GameLoop {
  constructor(update, render) {
    this.update = update;
    this.render = render;
    this.acc = 0;
    this.last = 0;
    this.fps = 60;
    this.timeScale = 1;
    this.hitstopT = 0;
    this.slowT = 0;
    this.running = false;
    this._frame = this._frame.bind(this);
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this._frame);
  }
  hitstop(sec) { this.hitstopT = Math.max(this.hitstopT, sec); }
  slowmo(scale, sec) { this.timeScale = scale; this.slowT = sec; }

  _frame(now) {
    requestAnimationFrame(this._frame);
    const real = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (real > 0) this.fps += (1 / real - this.fps) * 0.05;

    let sim = real;
    if (this.hitstopT > 0) { this.hitstopT -= real; sim = 0; }
    else if (this.slowT > 0) {
      this.slowT -= real;
      if (this.slowT <= 0) { this.slowT = 0; this.timeScale = 1; }
    }
    this.acc += sim * this.timeScale;
    let n = 0;
    while (this.acc >= STEP && n < 5) { this.update(STEP); this.acc -= STEP; n++; }
    if (n === 5) this.acc = 0;
    this.render(real);
  }
}
