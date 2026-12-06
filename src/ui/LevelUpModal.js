import { pixelIconImage } from './Icons.js';



export class LevelUpModal {
  
  constructor(root) {
    
    this.el = document.createElement('div');
    
    this.el.className = 'screen hidden';
    
    root.appendChild(this.el);
    
    this.cb = null; this.rerollCb = null; this.cards = []; this.rerolls = []; this.count = 0; this.readyAt = 0;
    
    this._onKey = (e) => { const i = ['Digit1', 'Digit2', 'Digit3'].indexOf(e.code); if (i >= 0 && i < this.count) this._pick(i); };
    
  }
  
  show(level, cards, cb, rerollCb = null) {
    
    this.cb = cb; this.rerollCb = rerollCb; this.cards = cards.slice(); this.rerolls = cards.map(() => true); this.count = cards.length; this.readyAt = performance.now() + 350;
    
    this.el.innerHTML = `<div class="panel level-panel"><h2>Nível ${level}</h2><p class="sub">Escolha uma melhoria <span class="sub-key">1 · 2 · 3</span></p><div class="cards"></div></div>`;
    
    this._renderCards();
    
    this.el.classList.remove('hidden'); window.addEventListener('keydown', this._onKey);
    
    this.el.querySelector('.card')?.focus({ preventScroll: true });
    
  }
  
  _cardMarkup(c, i) {
    
    return `<div class="level-card-slot"><button class="card level-card" data-i="${i}" style="--c:${c.color}" aria-label="${c.name}: ${c.gain || c.desc}">
    
      <span class="card-top"><span class="tag">${c.tag}</span><span class="level-badge">${c.level || 'MELHORIA'}</span></span>
      
      <span class="icon-frame"><span class="icon">${pixelIconImage(c.iconImage)}</span></span>
      
      <strong>${c.name}</strong><span class="card-gain">${c.gain || 'Efeito aprimorado'}</span><em>${c.desc}</em><kbd>${i + 1}</kbd>
      
    </button><button class="reroll-button${this.rerolls[i] ? '' : ' is-used'}" data-reroll-i="${i}" type="button" ${this.rerolls[i] ? '' : 'disabled'} aria-label="Sortear novamente a carta ${i + 1}"><span aria-hidden="true">↻</span><span>RE-ROLL</span></button></div>`;
    
  }
  
  _renderCards() {
    
    const cardsEl = this.el.querySelector('.cards');
    
    if (!cardsEl) return;
    
    cardsEl.innerHTML = this.cards.map((c, i) => this._cardMarkup(c, i)).join('');
    
    cardsEl.querySelectorAll('.card').forEach((b) => b.addEventListener('click', () => this._pick(+b.dataset.i)));
    
    cardsEl.querySelectorAll('[data-reroll-i]').forEach((b) => b.addEventListener('click', (e) => this._reroll(e, +b.dataset.rerollI)));
    
  }
  
  _reroll(e, i) {
    
    e.stopPropagation();
    
    if (!this.rerolls[i] || !this.rerollCb || !this.cb) return;
    
    const replacement = this.rerollCb(i, this.cards[i]);
    
    if (replacement) this.cards[i] = replacement;
    
    this.rerolls[i] = false;
    
    this._renderCards();
    
  }
  
  _pick(i) { if (performance.now() < this.readyAt || !this.cb) return; const cb = this.cb; this.cb = null; this.hide(); cb(i); }
  
  hide() { this.el.classList.add('hidden'); window.removeEventListener('keydown', this._onKey); }
  
}








































