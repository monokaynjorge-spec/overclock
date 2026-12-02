import { pixelIconImage } from './Icons.js';

export class LevelUpModal {
  constructor(root) {
    this.el = document.createElement('div');
    this.el.className = 'screen hidden';
    root.appendChild(this.el);
    this.cb = null; this.count = 0; this.readyAt = 0;
    this._onKey = (e) => { const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code); if (i >= 0 && i < this.count) this._pick(i); };
  }
  show(level, cards, cb) {
    this.cb = cb; this.count = cards.length; this.readyAt = performance.now() + 350;
    this.el.innerHTML = `<div class="panel level-panel"><h2>Nível ${level}</h2><p class="sub">Escolha uma melhoria <span class="sub-key">1 · 2 · 3</span></p><div class="cards">${cards.map((c, i) => `
      <button class="card level-card" data-i="${i}" style="--c:${c.color}" aria-label="${c.name}: ${c.gain || c.desc}">
        <span class="card-top"><span class="tag">${c.tag}</span><span class="level-badge">${c.level || 'MELHORIA'}</span></span>
        <span class="icon-frame"><span class="icon">${pixelIconImage(c.iconImage)}</span></span>
        <strong>${c.name}</strong><span class="card-gain">${c.gain || 'Efeito aprimorado'}</span><em>${c.desc}</em><kbd>${i + 1}</kbd>
      </button>`).join('')}</div></div>`;
    this.el.querySelectorAll('.card').forEach((b) => b.addEventListener('click', () => this._pick(+b.dataset.i)));
    this.el.classList.remove('hidden'); window.addEventListener('keydown', this._onKey);
    this.el.querySelector('.card')?.focus({ preventScroll: true });
  }
  _pick(i) { if (performance.now() < this.readyAt || !this.cb) return; const cb = this.cb; this.cb = null; this.hide(); cb(i); }
  hide() { this.el.classList.add('hidden'); window.removeEventListener('keydown', this._onKey); }
}
