import { DEFAULT_UNLOCKED_ITEMS, PROFILE_DEFAULTS, STORE_CATEGORIES, STORE_ITEMS, baseGender, getStoreItem } from '../data/customItems.js';
import { composeProfileSprite, normalizeProfileConfig, paintProfilePreview } from '../services/ProfileComposer.js';

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fieldByCategory = { bases: 'baseId', outfits: 'outfitId', hair: 'hairId', weapons: 'weaponId' };
const defaultForGender = (gender) => gender === 'female'
  ? { baseId: 'base_f_adult', outfitId: 'outfit_f_1', hairId: 'hair_f_1' }
  : { baseId: 'base_m_adult', outfitId: 'outfit_m_1', hairId: 'hair_m_1' };

export class ProfileStoreScreens {
  constructor(root, network) {
    this.root = root;
    this.network = network;
    this.category = 'bases';
    this.config = normalizeProfileConfig(network.profile1 || PROFILE_DEFAULTS.profile1);
    this._paintTokens = new WeakMap();
    this.overlay = document.createElement('div');
    this.overlay.className = 'profile-store-overlay hidden';
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.setAttribute('role', 'dialog');
    this.root.appendChild(this.overlay);
  }

  _owned() { return new Set(this.network.unlockedItems || DEFAULT_UNLOCKED_ITEMS); }

  _makeConfigCompatible(config) {
    const owned = this._owned();
    const defaults = defaultForGender(config.gender);
    const next = { ...config };
    const choose = (category, wanted, fallback) => {
      const items = STORE_ITEMS.filter((item) => item.category === category && owned.has(item.id)
        && (category === 'bases' ? item.gender === next.gender : !item.gender || item.gender === 'any' || item.gender === next.gender));
      return items.some((item) => item.id === wanted) ? wanted : items.find((item) => item.id === fallback)?.id || items[0]?.id || fallback;
    };
    next.baseId = choose('bases', next.baseId, defaults.baseId);
    next.outfitId = choose('outfits', next.outfitId, defaults.outfitId);
    next.hairId = choose('hair', next.hairId, defaults.hairId);
    next.weaponId = choose('weapons', next.weaponId, 'weapon_default');
    if (baseGender(next.baseId) !== next.gender) next.gender = baseGender(next.baseId);
    return next;
  }

  mount(menu, onPlay = null) {
    this.menu = menu;
    this.onPlay = onPlay;
    menu.querySelector('.profile-summary')?.remove();
    const picker = menu.querySelector('.class-picker');
    if (!picker) return;
    picker.insertAdjacentHTML('afterend', this._summaryHtml());
    menu.querySelector('.profile-edit-button')?.addEventListener('click', () => this.openEditor());
    menu.querySelector('.profile-store-button')?.addEventListener('click', () => this.openStore());
    menu.querySelector('.profile-play-button')?.addEventListener('click', () => this.onPlay?.());
    void this._paint(menu.querySelector('.profile-summary-preview'), this.network.profile1 || PROFILE_DEFAULTS.profile1);
  }

  _summaryHtml() {
    const profile = normalizeProfileConfig(this.network.profile1 || PROFILE_DEFAULTS.profile1);
    const base = getStoreItem(profile.baseId), outfit = getStoreItem(profile.outfitId), hair = getStoreItem(profile.hairId);
    return `<section class="profile-summary" aria-label="Perfil de personagem customizado">
      <canvas class="profile-summary-preview" width="64" height="96" aria-label="Prévia do Profile 1"></canvas>
      <div class="profile-summary-copy"><span class="profile-summary-kicker">PERSONAGEM CUSTOMIZADO</span><h3>Profile 1</h3><p>${esc(base?.name || 'Adulto')} · ${esc(outfit?.name || 'Casual')} · ${esc(hair?.name || 'Cabelo curto')}</p><small>Visual e arma salvos na sua conta</small></div>
      <div class="profile-summary-actions"><button type="button" class="btn small profile-edit-button">Editar Visual</button><button type="button" class="btn small profile-play-button">Jogar com Profile 1</button><button type="button" class="btn small primary profile-store-button">Grocery Store <span>🪙 ${Number(this.network.coins || 0).toLocaleString('pt-BR')}</span></button></div>
    </section>`;
  }

  async _paint(canvas, config) {
    if (!canvas) return;
    const token = (this._paintTokens.get(canvas) || 0) + 1;
    this._paintTokens.set(canvas, token);
    try {
      const sprite = await composeProfileSprite(config);
      if (this._paintTokens.get(canvas) === token) paintProfilePreview(canvas, sprite);
    } catch {
      if (this._paintTokens.get(canvas) === token) {
        const ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
  }

  _show(html) {
    this.overlay.innerHTML = html;
    this.overlay.classList.remove('hidden');
    this.overlay.querySelectorAll('[data-close-profile]').forEach((button) => button.addEventListener('click', () => this.close()));
    this.overlay.onclick = (event) => { if (event.target === this.overlay) this.close(); };
  }

  close() {
    this.overlay.classList.add('hidden');
    this.overlay.innerHTML = '';
  }

  _pickerItems(category) {
    const owned = this._owned();
    return STORE_ITEMS.filter((item) => item.category === category && owned.has(item.id)
      && (category === 'bases' ? item.gender === this.config.gender : !item.gender || item.gender === 'any' || item.gender === this.config.gender));
  }

  _editorHtml() {
    return `<div class="profile-modal-shell"><section class="panel profile-editor-panel">
      <header class="profile-modal-heading"><div><span class="profile-summary-kicker">AVATAR MODULAR · PROFILE 1</span><h2>Editar Visual</h2><p>Escolha entre os itens já desbloqueados.</p></div><button type="button" class="profile-modal-close" data-close-profile aria-label="Fechar">×</button></header>
      <div class="profile-editor-layout"><div class="profile-preview-frame"><div class="profile-preview-stage"><canvas class="profile-editor-preview" width="64" height="96" aria-label="Prévia do personagem"></canvas></div><small>PREVIEW · PIXEL ART · 4×</small></div>
      <form class="profile-editor-form"><div class="profile-picker-list">
        <div class="profile-picker-group"><label>Gênero</label><div class="profile-picker-controls"><button type="button" class="profile-cycle" data-cycle-field="gender" data-direction="-1" aria-label="Gênero anterior">◀</button><output data-picker-value="gender"></output><button type="button" class="profile-cycle" data-cycle-field="gender" data-direction="1" aria-label="Próximo gênero">▶</button></div></div>
        <div class="profile-picker-group"><label>Silhueta / Base</label><div class="profile-picker-controls"><button type="button" class="profile-cycle" data-cycle-field="baseId" data-direction="-1" aria-label="Base anterior">◀</button><output data-picker-value="baseId"></output><button type="button" class="profile-cycle" data-cycle-field="baseId" data-direction="1" aria-label="Próxima base">▶</button></div></div>
        <div class="profile-picker-group"><label>Roupa / Traje</label><div class="profile-picker-controls"><button type="button" class="profile-cycle" data-cycle-field="outfitId" data-direction="-1" aria-label="Roupa anterior">◀</button><output data-picker-value="outfitId"></output><button type="button" class="profile-cycle" data-cycle-field="outfitId" data-direction="1" aria-label="Próxima roupa">▶</button></div></div>
        <div class="profile-picker-group"><label>Cabelo / Acessório</label><div class="profile-picker-controls"><button type="button" class="profile-cycle" data-cycle-field="hairId" data-direction="-1" aria-label="Cabelo ou acessório anterior">◀</button><output data-picker-value="hairId"></output><button type="button" class="profile-cycle" data-cycle-field="hairId" data-direction="1" aria-label="Próximo cabelo ou acessório">▶</button></div></div>
        <div class="profile-picker-group"><label>Arma base</label><div class="profile-picker-controls"><button type="button" class="profile-cycle" data-cycle-field="weaponId" data-direction="-1" aria-label="Arma anterior">◀</button><output data-picker-value="weaponId"></output><button type="button" class="profile-cycle" data-cycle-field="weaponId" data-direction="1" aria-label="Próxima arma">▶</button></div></div>
      </div><p class="profile-modal-status" aria-live="polite"></p><div class="profile-modal-actions"><button type="button" class="btn" data-close-profile>Cancelar</button><button type="submit" class="btn primary profile-save-button">Salvar Profile 1</button></div></form></div>
    </section></div>`;
  }

  openEditor() {
    this.config = this._makeConfigCompatible(normalizeProfileConfig(this.network.profile1 || PROFILE_DEFAULTS.profile1));
    this._show(this._editorHtml());
    const form = this.overlay.querySelector('.profile-editor-form');
    const status = this.overlay.querySelector('.profile-modal-status');
    const preview = this.overlay.querySelector('.profile-editor-preview');
    const updateFields = () => {
      const labels = {
        gender: this.config.gender === 'female' ? 'Feminino' : 'Masculino',
        baseId: getStoreItem(this.config.baseId)?.name || 'Base',
        outfitId: getStoreItem(this.config.outfitId)?.name || 'Roupa',
        hairId: getStoreItem(this.config.hairId)?.name || 'Cabelo / acessório',
        weaponId: getStoreItem(this.config.weaponId)?.name || 'Arma base',
      };
      for (const output of form.querySelectorAll('[data-picker-value]')) {
        output.textContent = labels[output.dataset.pickerValue] || '';
      }
      for (const button of form.querySelectorAll('[data-cycle-field]')) {
        const field = button.dataset.cycleField;
        const items = field === 'gender' ? ['male', 'female'] : this._pickerItems(fieldByCategory[field]);
        button.disabled = items.length < 2;
      }
      void this._paint(preview, this.config);
    };
    const cycleField = (field, direction) => {
      status.textContent = '';
      status.classList.remove('error');
      if (field === 'gender') {
        this.config.gender = this.config.gender === 'male' ? 'female' : 'male';
        this.config = this._makeConfigCompatible({ ...this.config, ...defaultForGender(this.config.gender) });
      } else {
        const category = fieldByCategory[field];
        const items = this._pickerItems(category);
        if (!items.length) return;
        const currentIndex = items.findIndex((item) => item.id === this.config[field]);
        const nextIndex = (Math.max(0, currentIndex) + direction + items.length) % items.length;
        this.config[field] = items[nextIndex].id;
        if (field === 'baseId') this.config.gender = baseGender(this.config.baseId);
        this.config = this._makeConfigCompatible(this.config);
      }
      updateFields();
    };
    form.querySelectorAll('[data-cycle-field]').forEach((button) => {
      button.onclick = () => cycleField(button.dataset.cycleField, Number(button.dataset.direction) || 1);
    });
    updateFields();
    form.onsubmit = async (event) => {
      event.preventDefault();
      const button = form.querySelector('.profile-save-button'); button.disabled = true; status.textContent = 'Salvando no servidor…';
      const result = await this.network.saveProfile(this.config, 'profile1');
      button.disabled = false;
      if (!result.ok) { status.textContent = result.message || 'Não foi possível salvar.'; status.classList.add('error'); return; }
      this.config = normalizeProfileConfig(this.network.profile1);
      this.close(); this._refreshSummary();
    };
  }

  _refreshSummary() {
    const menu = this.root.querySelector('.menu-screen');
    if (!menu) return;
    const old = menu.querySelector('.profile-summary');
    const picker = menu.querySelector('.class-picker');
    if (!picker) return;
    old?.remove(); picker.insertAdjacentHTML('afterend', this._summaryHtml());
    menu.querySelector('.profile-edit-button')?.addEventListener('click', () => this.openEditor());
    menu.querySelector('.profile-store-button')?.addEventListener('click', () => this.openStore());
    menu.querySelector('.profile-play-button')?.addEventListener('click', () => this.onPlay?.());
    void this._paint(menu.querySelector('.profile-summary-preview'), this.network.profile1 || PROFILE_DEFAULTS.profile1);
  }

  openStore() {
    this.category = 'bases';
    this.config = this._makeConfigCompatible(normalizeProfileConfig(this.network.profile1 || PROFILE_DEFAULTS.profile1));
    this._show(`<div class="profile-modal-shell"><section class="panel grocery-store-panel">
      <header class="profile-modal-heading"><div><span class="profile-summary-kicker">GROCERY STORE</span><h2>Loja de Moedas</h2><p>Desbloqueie itens e equipe-os no Profile 1.</p></div><div class="store-heading-actions"><strong class="store-balance">🪙 ${Number(this.network.coins || 0).toLocaleString('pt-BR')}</strong><button type="button" class="profile-modal-close" data-close-profile aria-label="Fechar">×</button></div></header>
      <nav class="store-tabs" aria-label="Categorias da loja">${STORE_CATEGORIES.map((item) => `<button type="button" class="store-tab ${item.id === this.category ? 'active' : ''}" data-store-category="${item.id}">${esc(item.label)}</button>`).join('')}</nav>
      <p class="store-status" aria-live="polite">Itens de perfil são compartilhados entre as runs.</p><div class="store-grid"></div>
    </section></div>`);
    this.overlay.querySelectorAll('[data-store-category]').forEach((button) => button.addEventListener('click', () => {
      this.category = button.dataset.storeCategory;
      this.overlay.querySelectorAll('[data-store-category]').forEach((tab) => tab.classList.toggle('active', tab === button));
      this._renderStoreCards();
    }));
    this._renderStoreCards();
  }

  _renderStoreCards() {
    const grid = this.overlay.querySelector('.store-grid');
    if (!grid) return;
    const owned = this._owned();
    const items = STORE_ITEMS.filter((item) => item.category === this.category);
    const config = normalizeProfileConfig(this.network.profile1 || PROFILE_DEFAULTS.profile1);
    grid.innerHTML = items.map((item) => {
      const isOwned = owned.has(item.id);
      const isEquipped = config[fieldByCategory[item.category]] === item.id;
      const preview = item.preview || '';
      const action = isOwned
        ? `<button type="button" class="btn small ${isEquipped ? 'is-equipped' : ''}" data-store-action="equip" data-item-id="${esc(item.id)}" ${isEquipped ? 'disabled' : ''}>${isEquipped ? 'Equipado' : 'Equipar'}</button>`
        : `<button type="button" class="btn small primary" data-store-action="buy" data-item-id="${esc(item.id)}" ${Number(this.network.coins || 0) < item.price ? 'disabled' : ''}>Comprar · 🪙 ${Number(item.price).toLocaleString('pt-BR')}</button>`;
      return `<article class="store-item-card ${item.legendary ? 'legendary' : ''}"><div class="store-item-preview">${preview ? `<img src="${esc(preview)}" alt="Prévia: ${esc(item.name)}" loading="lazy">` : '<span class="store-weapon-mark">✦</span>'}</div><div class="store-item-copy"><h3>${esc(item.name)}</h3><small>${item.legendary ? 'TRAJE LENDÁRIO' : esc(item.gender === 'male' ? 'Masculino' : item.gender === 'female' ? 'Feminino' : 'Unissex')}</small><p>${isOwned ? 'Desbloqueado na conta' : `Preço: 🪙 ${Number(item.price).toLocaleString('pt-BR')}`}</p>${action}</div></article>`;
    }).join('');
    grid.querySelectorAll('[data-store-action]').forEach((button) => button.addEventListener('click', () => { void this._storeAction(button); }));
  }

  async _storeAction(button) {
    const status = this.overlay.querySelector('.store-status');
    const id = button.dataset.itemId, item = getStoreItem(id), action = button.dataset.storeAction;
    if (!item) return;
    button.disabled = true;
    status.classList.remove('error');
    if (action === 'buy') {
      status.textContent = `Comprando ${item.name}…`;
      const result = await this.network.buyItem(id);
      if (!result.ok) { status.textContent = result.message || 'Compra não concluída.'; status.classList.add('error'); button.disabled = false; return; }
      status.textContent = `${item.name} desbloqueado.`;
      this._renderStoreCards(); this._refreshSummary();
      const balance = this.overlay.querySelector('.store-balance'); if (balance) balance.textContent = `🪙 ${Number(this.network.coins || 0).toLocaleString('pt-BR')}`;
      return;
    }
    const field = fieldByCategory[item.category];
    if (item.category === 'bases') {
      this.config.gender = item.gender;
      this.config = this._makeConfigCompatible({ ...this.config, baseId: item.id, ...defaultForGender(item.gender) });
      this.config.baseId = item.id;
    } else this.config[field] = item.id;
    status.textContent = 'Equipando e salvando Profile 1…';
    const result = await this.network.saveProfile(this.config, 'profile1');
    if (!result.ok) { status.textContent = result.message || 'Não foi possível equipar o item.'; status.classList.add('error'); button.disabled = false; return; }
    this.config = normalizeProfileConfig(this.network.profile1);
    status.textContent = `${item.name} equipado no Profile 1.`;
    this._renderStoreCards(); this._refreshSummary();
  }
}
