import { xpNeeded } from '../entities/Player.js';
import { WEAPONS, MAX_WEAPON_LEVEL } from '../data/weapons.js';
import { PASSIVES } from '../data/passives.js';
import { pixelIconImage } from './Icons.js';
import { NOIA_ULTIMATE_LEVELS } from '../data/classes.js';

export class HUD {
  constructor(onMute) {
    const $ = (id) => document.getElementById(id);
    this.root = $('hud'); this.hpfill = $('hpfill'); this.hptext = $('hptext'); this.xpfill = $('xpfill');
    this.lvl = $('lvl'); this.kills = $('kills'); this.wave = $('wave'); this.timer = $('timer'); this.score = $('score'); this.ultimateTimer = $('ultimate-timer'); this.warning = $('ultimate-warning'); this.debug = $('debug');
    this.coins = $('coins');
    this.dash = $('dashfill'); this.oc = $('ocfill'); this.ocx = $('ocx'); this.ult = $('ultfill');
    this.toastEl = $('toast'); this.mute = $('btn-mute'); this.buildEl = $('build-panel');
    this.cache = {}; this.toastT = 0;
    this.mute.addEventListener('click', () => onMute());
    this.buildEl?.addEventListener('click', (event) => {
      const heading = event.target.closest?.('.build-heading');
      if (!heading) return;
      const expanded = this.buildEl.classList.toggle('is-expanded');
      heading.setAttribute('aria-expanded', String(expanded));
      heading.setAttribute('aria-label', expanded ? 'Fechar painel de aprimoramentos' : 'Abrir painel de aprimoramentos');
    });
  }
  show(v) { this.root.classList.toggle('hidden', !v); }
  resetCache() { this.cache = {}; this.buildSignature = ''; }
  setMuted(m) { this.mute.textContent = m ? '🔇' : '🔊'; }
  _txt(key, el, val) { if (this.cache[key] !== val) { this.cache[key] = val; el.textContent = val; } }
  updateBuild(p) {
    if (!this.buildEl) return;
    const weapons = p.weapons.map((w) => ({ id: w.id, level: w.level, def: WEAPONS[w.id] })).filter((w) => w.def);
    const passives = Object.entries(p.passives).map(([id, level]) => ({ id, level, def: PASSIVES[id] })).filter((item) => item.def && item.level > 0);
    const signature = `${weapons.map((w) => `${w.id}:${w.level}`).join('|')}::${passives.map((s) => `${s.id}:${s.level}`).join('|')}`;
    if (signature === this.buildSignature) return;
    this.buildSignature = signature;
    const slot = (item, icon) => `<div class="build-slot" style="--c:${item.def.color}" title="${item.def.name} · nível ${item.level}"><span class="build-icon">${icon}</span><span class="build-level">${item.level >= (item.def.max || MAX_WEAPON_LEVEL) ? 'MAX' : `Lv.${item.level}`}</span></div>`;
    const weaponSlots = weapons.map((item) => slot(item, pixelIconImage(item.def.iconImage))).join('') || '<span class="build-empty">Nenhuma</span>';
    const passiveSlots = passives.map((item) => slot(item, pixelIconImage(item.def.iconImage))).join('') || '<span class="build-empty">Nenhuma</span>';
    const expanded = this.buildEl.classList.contains('is-expanded');
    this.buildEl.innerHTML = `<button type="button" class="build-heading" aria-expanded="${expanded}" aria-label="${expanded ? 'Fechar' : 'Abrir'} painel de aprimoramentos"><span>BUILD</span><small>${weapons.length + passives.length} itens</small></button><section><b>ARMAS</b><div class="build-slots">${weaponSlots}</div></section><section><b>PASSIVOS</b><div class="build-slots">${passiveSlots}</div></section>`;
  }
  toast(text, duration = 900) {
    this.toastEl.textContent = text; this.toastEl.classList.add('show');
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => this.toastEl.classList.remove('show'), duration);
  }
  update(world, fps) {
    const p = world.player; if (!p) return;
    const sx = (el, v) => { el.style.transform = `scaleX(${Math.min(1, Math.max(0, v)).toFixed(3)})`; };
    sx(this.hpfill, p.hp / p.maxHp);
    this._txt('hp', this.hptext, `${Math.max(0, Math.ceil(p.hp))} / ${p.maxHp}`);
    sx(this.xpfill, p.xp / xpNeeded(p.level));
    this._txt('lvl', this.lvl, String(p.level));
    this._txt('kills', this.kills, String(world.kills));
    this._txt('coins', this.coins, String(Math.max(0, Math.floor(Number(world.runCoins) || 0))));
    this._txt('score', this.score, Math.max(0, Math.floor(Number(world.score) || 0)).toLocaleString('pt-BR'));
    const part = Math.max(1, world.unlockedPart || 1);
    const scenarioName = world.office?.scenario?.name || 'Cenário';
    const waveProgress = world.runComplete ? 'CONCLUÍDA' : (world.activeBossLevel !== null ? 'BOSS' : `${world.waveKills || 0}/${world.waveQuota || 0}`);
    const characterName = String(p.core?.name || '').toUpperCase();
    this._txt('wave', this.wave, `${characterName} · Fase ${part}/10 · ${scenarioName} · Wave ${world.wave || 1} · ${waveProgress}`);
    const t = Math.floor(world.time), mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
    this._txt('time', this.timer, `${mm}:${ss}`);
    const remaining = Math.max(0, p.activeUltimateT || 0);
    const noiaForm = p.core.id === 'noia' && p.superNoiajinT > 0
      ? NOIA_ULTIMATE_LEVELS[Math.max(0, Math.min(NOIA_ULTIMATE_LEVELS.length - 1, p.noiaEvolutionLevel - 1))]
      : null;
    const ultimateText = remaining > 0 && !p.dead ? `${noiaForm?.name || p.core.special?.ultimateText || p.core.ultimate} · ${remaining.toFixed(1)}s` : '';
    this._txt('ultimateTimer', this.ultimateTimer, ultimateText);
    this.ultimateTimer.classList.toggle('hidden', !ultimateText);
    const warning = remaining > 0 && remaining <= 3 && !p.dead;
    this.warning.classList.toggle('active', warning);
    this.warning.style.opacity = warning ? String(0.045 + (0.5 + 0.5 * Math.sin(world.time * 8)) * 0.045) : '0';
    this.ultimateTimer.classList.toggle('ending', warning);
    const ready = p.dashCd <= 0;
    sx(this.dash, ready ? 1 : 1 - p.dashCd / p.dashCdMax);
    this.dash.classList.toggle('ready', ready);
    sx(this.oc, p.oc / 3);
    this._txt('ocx', this.ocx, p.oc > 0 ? `x${p.combo}` : '');
    sx(this.ult, p.ult);
    this.updateBuild(p);
    this._txt('dbg', this.debug, `${Math.round(fps)} FPS · ${world.enemies.length} inimigos`);
  }
}
