const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class MobileControls {
  constructor(input, getState) {
    this.input = input;
    this.getState = getState;
    this.root = document.getElementById('mobile-controls');
    this.canvas = document.getElementById('game');
    this.joystick = this.root?.querySelector('[data-mobile-joystick]');
    this.stick = this.root?.querySelector('[data-mobile-stick]');
    this.dash = this.root?.querySelector('[data-mobile-action="dash"]');
    this.ultimate = this.root?.querySelector('[data-mobile-action="ultimate"]');
    this.pause = document.querySelector('[data-mobile-action="pause"]');
    this.pointerId = null;
    this.origin = { x: 0, y: 0 };
    this.radius = 48;
    if (!this.root || !this.joystick || !this.canvas) return;
    this.canvas.addEventListener('pointerdown', (event) => this._startJoystick(event));
    this.canvas.addEventListener('pointermove', (event) => this._moveJoystick(event));
    this.canvas.addEventListener('pointerup', (event) => this._endJoystick(event));
    this.canvas.addEventListener('pointercancel', (event) => this._endJoystick(event));
    this.canvas.addEventListener('lostpointercapture', (event) => this._endJoystick(event));
    this._bindAction(this.dash, 'dash');
    this._bindAction(this.ultimate, 'ultimate');
    this._bindAction(this.pause, 'pause');
  }

  _bindAction(button, action) {
    if (!button) return;
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault(); event.stopPropagation();
      button.setPointerCapture?.(event.pointerId);
      this.input.press(action);
      button.classList.add('is-pressed');
    });
    const release = (event) => {
      event.preventDefault(); event.stopPropagation();
      button.classList.remove('is-pressed');
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
  }

  _isBlockedPoint(x, y) {
    const blockers = [
      '#xpbar', '.hud-top', '.bar.hp', '.meta', '.hud-right', '.hud-run-counters',
      '#timer', '#ultimate-timer', '#coin-counter', '#score-counter',
      '.hud-bottom', '#build-panel', '.mobile-actions', '.mobile-pause', '#btn-mute',
    ];
    for (const selector of blockers) {
      for (const element of document.querySelectorAll(selector)) {
        const rect = element.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return true;
      }
    }
    return false;
  }

  _startJoystick(event) {
    if (event.pointerType === 'mouse' || this.pointerId !== null || !this.getState().active || this._isBlockedPoint(event.clientX, event.clientY)) return;
    event.preventDefault(); event.stopPropagation();
    this.pointerId = event.pointerId;
    this.origin.x = event.clientX;
    this.origin.y = event.clientY;
    this.joystick.style.left = `${event.clientX}px`;
    this.joystick.style.top = `${event.clientY}px`;
    this.joystick.classList.add('is-active');
    const rect = this.joystick.getBoundingClientRect();
    this.radius = Math.max(20, rect.width / 2 - 18);
    this.canvas.setPointerCapture?.(event.pointerId);
    this._moveJoystick(event);
  }

  _moveJoystick(event) {
    if (event.pointerId !== this.pointerId || !this.getState().active) return;
    event.preventDefault();
    const dx = event.clientX - this.origin.x;
    const dy = event.clientY - this.origin.y;
    const distance = Math.hypot(dx, dy);
    const limited = Math.min(distance, this.radius);
    const nx = distance ? dx / distance : 0;
    const ny = distance ? dy / distance : 0;
    const deadzone = 0.16;
    const magnitude = limited / this.radius;
    const normalized = magnitude <= deadzone ? 0 : clamp((magnitude - deadzone) / (1 - deadzone), 0, 1);
    this.input.setMobileAxis(nx * normalized, ny * normalized);
    if (this.stick) this.stick.style.transform = `translate(${nx * limited}px, ${ny * limited}px)`;
  }

  _endJoystick(event) {
    if (event.pointerId !== this.pointerId) return;
    if (event.cancelable) event.preventDefault();
    this.pointerId = null;
    this.input.setMobileAxis(0, 0);
    this.joystick.classList.remove('is-active');
    if (this.stick) this.stick.style.transform = 'translate(0, 0)';
    this.joystick.style.left = '';
    this.joystick.style.top = '';
  }

  update() {
    if (!this.root) return;
    const { active, player } = this.getState();
    this.root.classList.toggle('is-visible', Boolean(active));
    if (!active) {
      if (this.pointerId !== null) {
        const pointerId = this.pointerId;
        this.pointerId = null;
        if (this.canvas?.hasPointerCapture?.(pointerId)) this.canvas.releasePointerCapture(pointerId);
        this.input.setMobileAxis(0, 0);
        this.joystick?.classList.remove('is-active');
        if (this.joystick) { this.joystick.style.left = ''; this.joystick.style.top = ''; }
        if (this.stick) this.stick.style.transform = 'translate(0, 0)';
      }
      this.dash?.classList.remove('is-pressed');
      this.ultimate?.classList.remove('is-pressed');
      this.pause?.classList.remove('is-pressed');
    }
    if (!player) return;
    const dashReady = player.dashCd <= 0 && !player.dead;
    const ultimateReady = player.ult >= 1 && !player.dead;
    this.dash?.classList.toggle('is-ready', dashReady);
    this.ultimate?.classList.toggle('is-ready', ultimateReady);
    if (this.dash) this.dash.style.setProperty('--cooldown', `${Math.max(0, Math.min(1, player.dashCd / Math.max(0.01, player.dashCdMax)))}`);
    if (this.ultimate) this.ultimate.style.setProperty('--charge', `${Math.max(0, Math.min(1, player.ult))}`);
  }
}
