const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class MobileControls {
  constructor(input, getState) {
    this.input = input;
    this.getState = getState;
    this.root = document.getElementById('mobile-controls');
    this.joystick = this.root?.querySelector('[data-mobile-joystick]');
    this.stick = this.root?.querySelector('[data-mobile-stick]');
    this.dash = this.root?.querySelector('[data-mobile-action="dash"]');
    this.ultimate = this.root?.querySelector('[data-mobile-action="ultimate"]');
    this.pause = this.root?.querySelector('[data-mobile-action="pause"]');
    this.pointerId = null;
    this.origin = { x: 0, y: 0 };
    this.radius = 48;
    if (!this.root || !this.joystick) return;
    this.joystick.addEventListener('pointerdown', (event) => this._startJoystick(event));
    this.joystick.addEventListener('pointermove', (event) => this._moveJoystick(event));
    this.joystick.addEventListener('pointerup', (event) => this._endJoystick(event));
    this.joystick.addEventListener('pointercancel', (event) => this._endJoystick(event));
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

  _startJoystick(event) {
    if (this.pointerId !== null) return;
    event.preventDefault(); event.stopPropagation();
    this.pointerId = event.pointerId;
    this.joystick.setPointerCapture?.(event.pointerId);
    const rect = this.joystick.getBoundingClientRect();
    this.origin.x = rect.left + rect.width / 2;
    this.origin.y = rect.top + rect.height / 2;
    this._moveJoystick(event);
  }

  _moveJoystick(event) {
    if (event.pointerId !== this.pointerId) return;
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
    this.joystick.classList.toggle('is-active', normalized > 0);
  }

  _endJoystick(event) {
    if (event.pointerId !== this.pointerId) return;
    event.preventDefault();
    this.pointerId = null;
    this.input.setMobileAxis(0, 0);
    this.joystick.classList.remove('is-active');
    if (this.stick) this.stick.style.transform = 'translate(0, 0)';
  }

  update() {
    if (!this.root) return;
    const { active, player } = this.getState();
    this.root.classList.toggle('is-visible', Boolean(active));
    if (!active) {
      if (this.pointerId !== null) {
        this.pointerId = null;
        this.input.setMobileAxis(0, 0);
        this.joystick?.classList.remove('is-active');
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
