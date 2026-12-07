const ACTIONS = {
  dash: ['Space', 'ShiftLeft', 'ShiftRight'],
  ultimate: ['KeyQ', 'KeyE'],
  pause: ['Escape', 'KeyP'],
  mute: ['KeyM'],
};
const BLOCK = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const MOVE_CODES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class Input {
  constructor(target = window, canvas = document.getElementById('game'), isGameplayActive = () => false) {
    this.down = new Set();
    this.pressed = new Set();
    this._ax = { x: 0, y: 0 };
    this._mobileAxis = { x: 0, y: 0 };
    this.controlMode = 'keyboard';
    this.canvas = canvas;
    this.isGameplayActive = isGameplayActive;
    this.cursor = { x: 0, y: 0, inside: false, hasPosition: false };
    this._cursorWaypoint = null;
    this._routeTarget = null;
    this._routeTimer = 0;
    this._waypointClose = false;

    target.addEventListener('keydown', (e) => {
      if (BLOCK.includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        for (const [action, codes] of Object.entries(ACTIONS)) {
          if (codes.includes(e.code)) this.pressed.add(action);
        }
      }
      this.down.add(e.code);
    });
    target.addEventListener('keyup', (e) => this.down.delete(e.code));
    target.addEventListener('blur', () => {
      this.down.clear();
      this.cursor.inside = false;
    });
    target.addEventListener('pointermove', (e) => {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      this.cursor.x = e.clientX - rect.left;
      this.cursor.y = e.clientY - rect.top;
      this.cursor.inside = this.cursor.x >= 0 && this.cursor.y >= 0 && this.cursor.x <= rect.width && this.cursor.y <= rect.height;
      this.cursor.hasPosition = true;
    }, { passive: true });

    if (this.canvas) {
      const handleCanvasMouse = (event) => {
        if (!this.isGameplayActive()) return;
        event.preventDefault();
        if (event.type !== 'mousedown' || this.controlMode !== 'cursor') return;
        if (event.button === 0) this.press('dash');
        else if (event.button === 2) this.press('ultimate');
      };
      for (const type of ['mousedown', 'click', 'dblclick', 'contextmenu']) {
        this.canvas.addEventListener(type, handleCanvasMouse);
      }
    }

    const doc = target.document || document;
    const preventGameplayZoom = (event) => {
      if (event.target?.closest?.('#game, #hud, #mobile-controls')) event.preventDefault();
    };
    for (const type of ['gesturestart', 'gesturechange', 'dblclick']) {
      doc.addEventListener(type, preventGameplayZoom, { capture: true, passive: false });
    }
  }

  setControlMode(mode) {
    this.controlMode = mode === 'cursor' ? 'cursor' : 'keyboard';
    this._cursorWaypoint = null;
    this._routeTarget = null;
    this._routeTimer = 0;
    this._waypointClose = false;
    for (const code of MOVE_CODES) this.down.delete(code);
  }

  setMobileAxis(x, y) {
    this._mobileAxis.x = clamp(Number(x) || 0, -1, 1);
    this._mobileAxis.y = clamp(Number(y) || 0, -1, 1);
  }

  press(action) { if (ACTIONS[action]) this.pressed.add(action); }

  isDown(...codes) { return codes.some((c) => this.down.has(c)); }

  axis(player = null, camera = null, office = null, dt = 1 / 60) {
    if (Math.abs(this._mobileAxis.x) > 0.001 || Math.abs(this._mobileAxis.y) > 0.001) {
      this._ax.x = this._mobileAxis.x; this._ax.y = this._mobileAxis.y;
      return this._ax;
    }
    if (this.controlMode !== 'cursor') {
      let x = 0, y = 0;
      if (this.isDown('KeyA', 'ArrowLeft')) x -= 1;
      if (this.isDown('KeyD', 'ArrowRight')) x += 1;
      if (this.isDown('KeyW', 'ArrowUp')) y -= 1;
      if (this.isDown('KeyS', 'ArrowDown')) y += 1;
      if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      this._ax.x = x; this._ax.y = y;
      return this._ax;
    }

    if (!player || !camera || !this.cursor.hasPosition || !this.cursor.inside) {
      this._ax.x = 0; this._ax.y = 0;
      this._cursorWaypoint = null;
      this._routeTarget = null;
      this._waypointClose = false;
      return this._ax;
    }

    const routeRadius = player.routeRadius || player.r;
    const edgeMargin = Math.max(routeRadius, player.visualExtent || 0);
    const maxX = office ? office.w - edgeMargin : Infinity;
    const maxY = office ? office.h - edgeMargin : Infinity;
    const target = camera.screenToWorld(this.cursor.x, this.cursor.y);
    const targetX = clamp(target.x, edgeMargin, maxX);
    const targetY = clamp(target.y, edgeMargin, maxY);
    const waypointDistance = this._cursorWaypoint ? Math.hypot(this._cursorWaypoint.x - player.x, this._cursorWaypoint.y - player.y) : Infinity;
    const targetMoved = !this._routeTarget || Math.hypot(targetX - this._routeTarget.x, targetY - this._routeTarget.y) > 32;
    this._routeTimer -= dt;
    const waypointReach = this._cursorWaypoint?.final === false ? 4 : 8;
    const waypointReached = waypointDistance <= waypointReach;

    if (!this._cursorWaypoint || targetMoved || (waypointReached && !this._waypointClose) || this._routeTimer <= 0) {
      const point = office?.cursorWaypoint
        ? office.cursorWaypoint(player.x, player.y, targetX, targetY, routeRadius)
        : { x: targetX, y: targetY, final: true };
      this._cursorWaypoint = point || { x: targetX, y: targetY, final: true };
      this._routeTarget = { x: targetX, y: targetY };
      this._routeTimer = 0.12;
      const reach = this._cursorWaypoint.final === false ? 4 : 8;
      this._waypointClose = Math.hypot(this._cursorWaypoint.x - player.x, this._cursorWaypoint.y - player.y) <= reach;
    } else if (!waypointReached) this._waypointClose = false;

    const dx = this._cursorWaypoint.x - player.x, dy = this._cursorWaypoint.y - player.y;
    const distance = Math.hypot(dx, dy);
    const deadZone = this._cursorWaypoint.final === false ? 2 : 8;
    if (distance <= deadZone) {
      this._ax.x = 0; this._ax.y = 0;
      return this._ax;
    }

    // Reduz a velocidade progressivamente perto do alvo para evitar ultrapassagens e jitter.
    const strength = Math.min(1, (distance - deadZone) / 38);
    this._ax.x = (dx / distance) * strength;
    this._ax.y = (dy / distance) * strength;
    return this._ax;
  }

  /** Retorna true uma única vez por pressionamento. */
  consume(action) { return this.pressed.delete(action); }
  flush() { this.pressed.clear(); }
}
