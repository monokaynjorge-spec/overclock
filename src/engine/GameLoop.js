// Simulação em 180 Hz: passos menores estabilizam dash, colisões e hordas sem travar o render.
export const STEP = 1 / 180;
const MAX_SUBSTEPS = 45;

/** Loop desacoplado do refresh: renderiza em todo requestAnimationFrame e usa subpassos só para estabilidade da simulação. */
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
    // Limitamos apenas o salto após uma pausa da aba, sem impor teto de FPS nem descartar o acumulador em condições normais.
    const real = Math.min(0.25, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (real > 0) this.fps += (1 / real - this.fps) * Math.min(1, real * 5);

    let sim = real;
    if (this.hitstopT > 0) { this.hitstopT = Math.max(0, this.hitstopT - real); sim = 0; }
    else if (this.slowT > 0) {
      this.slowT -= real;
      if (this.slowT <= 0) { this.slowT = 0; this.timeScale = 1; }
    }
    this.acc += sim * this.timeScale;
    let steps = 0;
    // Até 45 subpassos (0,25 s de simulação) evitam que dash, colisões e hordas percam tempo após um frame lento.
    while (this.acc >= STEP && steps < MAX_SUBSTEPS) { this.update(STEP); this.acc -= STEP; steps++; }
    if (steps === MAX_SUBSTEPS) this.acc = Math.min(this.acc, STEP);
    this.render(real);
  }
}
