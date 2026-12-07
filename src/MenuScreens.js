import { NetworkProfile, formatPlaytime } from '../services/NetworkProfile.js';
import { ProfileStoreScreens } from './ProfileStoreScreens.js';
import { WEAPONS, MAX_WEAPON_LEVEL } from '../data/weapons.js';
import { PASSIVES } from '../data/passives.js';
import { pixelIconImage } from './Icons.js';
import { mountAdminPanel } from './AdminPanel.js';

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (value) => `${Math.round(Number(value || 0) * 100)}%`;
const shotsPerSecond = (cooldown) => cooldown > 0 ? (1 / cooldown).toFixed(1) : '—';
const characterName = (value) => String(value ?? '').toUpperCase();

function currentWeaponStats(weapon) {
  const s = weapon.stats || {};
  const values = [];
  if (s.damage !== undefined) values.push(`${s.damage} dano`);
  if (s.cooldown !== undefined) values.push(`${shotsPerSecond(s.cooldown)} proj/s`);
  if (s.count > 1) values.push(`${s.count} proj.`);
  if (s.range !== undefined) values.push(`${s.range}px alcance`);
  if (s.pierce > 0) values.push(`perfura ${s.pierce}`);
  if (s.radius !== undefined) values.push(`${s.radius}px área`);
  if (s.jumps !== undefined) values.push(`${s.jumps} saltos`);
  return values.join(' · ') || 'Efeito ativo';
}

function currentPassiveStats(id, player) {
  const level = player.passives[id] || 0;
  if (id === 'dano') return `+${Math.round((player.damageMult - 1) * 100)}% dano global`;
  if (id === 'cadencia') return `+${Math.round(player.fireRateBase * 100)}% cadência`;
  if (id === 'velocidade') return `+${Math.round((player.speedMult - 1) * 100)}% movimento · Dash ${player.dashCdMax.toFixed(2)}s`;
  if (id === 'vida') return `${Math.round(player.maxHp)} HP máximo`;
  if (id === 'ima') return `${Math.round(player.magnet)}px coleta de XP`;
  if (id === 'critico') return `${player.regenRate.toFixed(2)} HP/s regenerado`;
  if (id === 'dash') return `Dash recarrega em ${player.dashCdMax.toFixed(2)}s`;
  return `Nível ${level}`;
}

function ultimateDescription(core) {
  const special = core.special || {};
  if (special.ultimateType === 'b12Forget') return `Paralisa os inimigos por ${special.b12StunSeconds || 3}s, concede ${Math.round(((special.b12SpeedMult || 1) - 1) * 100)}% de velocidade e regenera ${special.b12Heal || 50} HP gradualmente. A cabeça cresce enquanto a barra carrega.`;
  if (special.ultimateType === 'insulinSpike') return `Cura ${pct(special.insulinHealRatio)} da vida actual, limitada ao HP máximo, e concede ${pct((special.insulinSpeedMult || 1) - 1)} de velocidade durante ${special.ultimateDuration}s.`;
  if (special.ultimateType === 'c4Area') return `Posiciona ${special.c4Count} cargas de C4; cada uma detona após ${special.c4Delay}s numa área de ${special.c4Radius}px e causa até ${special.c4Damage} de dano.`;
  if (special.ultimateType === 'superNoiajin') return `Activa a transformação durante ${special.ultimateDuration}s, com ${pct((special.superSpeedMult || 1) - 1)} de velocidade e ${pct((special.superFireRateMult || 1) - 1)} de cadência.`;
  if (special.ultimateType === 'cavadoBus') return `Conduz o autocarro durante ${special.ultimateDuration}s, com multiplicador de velocidade ${special.busSpeedMult} e ${special.busDamage} de dano por impacto.`;
  if (special.ultimateType === 'directorWave') return `Liberta uma onda de área durante ${special.ultimateDuration}s, expandindo e atingindo inimigos próximos.`;
  if (special.ultimateType === 'stackOverflow') return `Durante ${special.ultimateDuration}s, cada abate pode gerar ${special.fatalErrorsPerKill} erros fatais que ricocheteiam pela arena.`;
  if (special.ultimateType === 'comegay') return `Entra em investida automática durante ${special.ultimateDuration}s, perseguindo alvos e causando dano de contacto.`;
  return 'Efeito configurado no catálogo do personagem.';
}

function weaponEffect(stats, previous = null) {
  const effects = [];
  if (stats.count > 1) effects.push(`${stats.count} projécteis`);
  if (stats.pierce > 0) effects.push(`perfura ${stats.pierce}`);
  if (stats.speed) effects.push(`${stats.speed} velocidade`);
  if (stats.knock) effects.push(`recuo ${stats.knock}`);
  if (stats.loopEvery) effects.push(`loop a cada ${stats.loopEvery}`);
  if (stats.ricochets) effects.push(`${stats.ricochets} ricochetes`);
  if (previous && stats.cooldown < previous.cooldown) effects.push('cadência ↑');
  return effects.join(' · ') || 'Efeito base';
}

export class MenuScreens {
  constructor(root, audio, save, cores, input = null, music = null, onDeviceModeChange = null) {
    this.root = root;
    this.audio = audio;
    this.save = save;
    this.cores = cores;
    this.input = input;
    this.music = music;
    this.onDeviceModeChange = onDeviceModeChange;
    this.selectedId = Object.keys(cores)[0];
    this.profileOpen = false;
    this._menuPlay = null;
    this._onProfileKeydown = (event) => {
      if (event.key !== 'Escape' || !this.profileOpen || this.menu.classList.contains('hidden')) return;
      event.preventDefault();
      this.profileOpen = false;
      this.showMenu(this._menuPlay);
    };
    window.addEventListener('keydown', this._onProfileKeydown);
    this.network = NetworkProfile;
    this.auth = this._make();
    this.menu = this._make();
    this.pause = this._make();
    this.over = this._make();
    this.profileStore = new ProfileStoreScreens(root, this.network);
    if (this.music) {
      this.music.onChange = () => this._syncMusic();
      void this.music.load();
    }
    void this.network.restoreSession().then(() => { if (this.network.authenticated) this.showMenu(this._menuPlay); else this.showAuth(); });
  }

  _make() {
    const el = document.createElement('div');
    el.className = 'screen hidden';
    this.root.appendChild(el);
    return el;
  }

  hideAll() { [this.auth, this.menu, this.pause, this.over].forEach((el) => el.classList.add('hidden')); this.profileStore?.close(); }

  _audioHtml() {
    const settings = this.save.data.settings;
    const sfx = Math.round((settings.sfxVolume ?? settings.volume ?? 0.5) * 100);
    const music = Math.round((settings.musicVolume ?? 0.55) * 100);
    return `<div class="audio audio-mixer"><label>Volume da Música <input type="range" class="music-volume" min="0" max="100" value="${music}"><output>${music}%</output></label><label>Volume dos Efeitos Sonoros (SFX) <input type="range" class="sfx-volume" min="0" max="100" value="${sfx}"><output>${sfx}%</output></label><button class="btn small mute">${settings.muted ? '🔇 Mudo' : '🔊 Som'}</button></div>`;
  }

  _bindAudio(el) {
    const musicVolume = el.querySelector('.music-volume'), sfxVolume = el.querySelector('.sfx-volume'), mute = el.querySelector('.mute');
    if (musicVolume) musicVolume.oninput = () => {
      const value = Number(musicVolume.value) / 100;
      this.audio.setMusicVolume(value); this.save.data.settings.musicVolume = value; this.save.save();
      musicVolume.nextElementSibling.value = `${musicVolume.value}%`;
      this.syncAudio();
    };
    if (sfxVolume) sfxVolume.oninput = () => {
      const value = Number(sfxVolume.value) / 100;
      this.audio.setSfxVolume(value); this.save.data.settings.sfxVolume = value; this.save.data.settings.volume = value; this.save.save();
      sfxVolume.nextElementSibling.value = `${sfxVolume.value}%`;
      this.syncAudio();
    };
    if (mute) mute.onclick = () => {
      this.audio.toggleMute();
      this.save.data.settings.muted = this.audio.muted;
      this.save.save();
      this.syncAudio();
    };
  }

  syncAudio() {
    const muted = this.save.data.settings.muted;
    this.root.querySelectorAll('.mute').forEach((button) => { button.textContent = muted ? '🔇 Mudo' : '🔊 Som'; });
    this.root.querySelectorAll('.music-volume').forEach((slider) => {
      const value = Math.round((this.save.data.settings.musicVolume ?? 0.55) * 100);
      slider.value = String(value); slider.nextElementSibling.value = `${value}%`;
    });
    this.root.querySelectorAll('.sfx-volume').forEach((slider) => {
      const value = Math.round((this.save.data.settings.sfxVolume ?? this.save.data.settings.volume ?? 0.5) * 100);
      slider.value = String(value); slider.nextElementSibling.value = `${value}%`;
    });
  }

  _musicHtml() {
    const tracks = this.music?.tracks || [];
    const options = tracks.length
      ? tracks.map((track, index) => `<option value="${index}" ${index === this.music.currentIndex ? 'selected' : ''}>${esc(track.title || `Faixa ${index + 1}`)}</option>`).join('')
      : '<option value="0">Carregando playlist…</option>';
    const mode = this.music?.mode === 'sequence' ? 'sequence' : 'single';
    return `<section class="music-player" aria-label="Player de música tema">
      <div class="music-heading"><h3>Música tema</h3><small>Escolha a trilha da gameplay</small></div>
      <div class="music-controls">
        <button type="button" class="btn small music-prev" aria-label="Faixa anterior" title="Faixa anterior">◀ Anterior</button>
        <select class="music-track" aria-label="Selecionar faixa" ${tracks.length ? '' : 'disabled'}>${options}</select>
        <button type="button" class="btn small music-next" aria-label="Próxima faixa" title="Próxima faixa">Próxima ▶</button>
        <button type="button" class="btn small music-toggle">${this.music?.playing ? 'Pausar' : 'Ouvir'}</button>
        <label class="repeat-label">Repetição
          <select class="music-mode" aria-label="Modo de repetição">
            <option value="single" ${mode === 'single' ? 'selected' : ''}>Repetir faixa atual (Loop único)</option>
            <option value="sequence" ${mode === 'sequence' ? 'selected' : ''}>Em sequência (Ordem)</option>
          </select>
        </label>
      </div>
      <p class="music-status" aria-live="polite">${esc(this.music?.status || 'Preparando playlist…')}</p>
    </section>`;
  }

  _syncMusic() {
    if (!this.music) return;
    const tracks = this.music.tracks;
    this.root.querySelectorAll('.music-player').forEach((player) => {
      const select = player.querySelector('.music-track');
      if (tracks.length) {
        select.innerHTML = tracks.map((track, index) => `<option value="${index}">${esc(track.title || `Faixa ${index + 1}`)}</option>`).join('');
        select.value = String(this.music.currentIndex); select.disabled = false;
      } else { select.innerHTML = '<option value="0">Playlist indisponível</option>'; select.disabled = true; }
      const mode = player.querySelector('.music-mode'); if (mode) mode.value = this.music.mode;
      const toggle = player.querySelector('.music-toggle'); if (toggle) toggle.textContent = this.music.playing ? 'Pausar' : 'Ouvir';
      const status = player.querySelector('.music-status'); if (status) status.textContent = this.music.status;
    });
  }

  _bindMusic(el) {
    if (!this.music) return;
    el.querySelector('.music-prev').onclick = () => { void this.music.stepTrack(-1); };
    el.querySelector('.music-next').onclick = () => { void this.music.stepTrack(1); };
    el.querySelector('.music-track').onchange = (event) => { void this.music.selectTrack(Number(event.currentTarget.value)); };
    el.querySelector('.music-mode').onchange = (event) => { void this.music.setMode(event.currentTarget.value); };
    el.querySelector('.music-toggle').onclick = () => { void this.music.toggle(); };
    this._syncMusic();
  }

  _networkHtml() {
    return `<section class="network-box"><h3>Conta autenticada</h3><p class="sub">👤 <b>${esc(this.network.username)}</b> · esta conta é usada para vincular suas pontuações.</p><p class="sub">⏱ Tempo total jogado: <b>${formatPlaytime(this.network.totalPlaytimeSeconds)}</b></p><button type="button" class="btn small logout">Sair</button></section>`;
  }

  _authHtml() {
    return `<main class="panel auth-panel"><div class="auth-kicker">SISTEMA DE ACESSO · OVERCLOCK</div><h1 class="logo">A REBUNDÂNCIA</h1><p class="sub">Entre ou crie sua conta para liberar a seleção de personagem e o ranking.</p><aside class="epilepsy-warning" role="note"><h2>AVISO DE EPILEPSIA FOTOSSENSÍVEL</h2><p>Uma pequena parcela das pessoas pode apresentar crises convulsivas ou outros sintomas ao ser exposta a certas imagens visuais, incluindo luzes piscando, flashes ou padrões de alto contraste presentes neste jogo. Isso pode ocorrer mesmo em quem não tem histórico de epilepsia ou convulsões.</p><p>Se você ou alguém da sua família tiver histórico de epilepsia ou convulsões, consulte um médico antes de jogar. Interrompa o jogo imediatamente e procure atendimento médico se sentir tontura, visão alterada, espasmos nos olhos ou no rosto, tremores, desorientação, perda momentânea de consciência ou convulsão.</p></aside><div class="auth-tabs"><button type="button" class="auth-tab active" data-auth-mode="login">Entrar</button><button type="button" class="auth-tab" data-auth-mode="register">Criar Conta</button></div><form class="auth-form"><label>Username<input name="username" maxlength="16" autocomplete="username" required pattern="[A-Za-z0-9_]{3,16}" placeholder="3–16 caracteres"></label><label>Senha <small>(mín. 8 caracteres)</small><input name="password" type="password" minlength="8" autocomplete="current-password" required placeholder="Sua senha"></label><p class="auth-status" aria-live="polite"></p><button class="btn primary auth-submit" type="submit">Entrar</button></form></main>`;
  }

  showAuth() {
    this.hideAll(); this.auth.innerHTML = this._authHtml(); this.auth.classList.add('auth-screen'); this.auth.classList.remove('hidden');
    let mode = 'login'; const form = this.auth.querySelector('.auth-form'); const status = this.auth.querySelector('.auth-status'); const submit = this.auth.querySelector('.auth-submit');
    const setMode = (next) => { mode = next; this.auth.querySelectorAll('.auth-tab').forEach((tab) => tab.classList.toggle('active', tab.dataset.authMode === mode)); submit.textContent = mode === 'login' ? 'Entrar' : 'Criar conta'; form.querySelector('[name="password"]').autocomplete = mode === 'login' ? 'current-password' : 'new-password'; status.textContent = ''; status.classList.remove('error'); };
    this.auth.querySelectorAll('[data-auth-mode]').forEach((tab) => { tab.onclick = () => setMode(tab.dataset.authMode); });
    form.onsubmit = async (event) => { event.preventDefault(); submit.disabled = true; status.textContent = 'Conectando…'; status.classList.remove('error'); const out = await this.network.authenticate(mode, new FormData(form).get('username'), new FormData(form).get('password')); submit.disabled = false; if (!out.ok) { status.textContent = out.message; status.classList.add('error'); return; } this.showMenu(this._menuPlay); };
  }

  _bindControlMode(el) {
    const radios = el.querySelectorAll('input[name="control-mode"]');
    radios.forEach((radio) => {
      radio.onchange = () => {
        if (!radio.checked) return;
        const mode = radio.value === 'cursor' ? 'cursor' : 'keyboard';
        this.save.data.settings.controlMode = mode;
        this.save.save();
        this.input?.setControlMode(mode);
        el.querySelectorAll('.control-option').forEach((label) => label.classList.toggle('selected', Boolean(label.querySelector('input')?.checked)));
        const key = el.querySelector('.movement-key'), hint = el.querySelector('.movement-hint');
        if (key) key.textContent = mode === 'cursor' ? 'Mouse' : 'WASD / Setas';
        if (hint) hint.textContent = mode === 'cursor' ? 'Mover seguindo o cursor' : 'Mover';
      };
    });
  }

  _bindDeviceMode(el) {
    const radios = el.querySelectorAll('input[name="device-mode"]');
    radios.forEach((radio) => {
      radio.onchange = () => {
        if (!radio.checked) return;
        const mode = ['desktop', 'mobile'].includes(radio.value) ? radio.value : 'auto';
        this.save.data.settings.deviceMode = mode;
        this.save.save();
        el.querySelectorAll('.device-mode .control-option').forEach((label) => label.classList.toggle('selected', Boolean(label.querySelector('input')?.checked)));
        this.onDeviceModeChange?.(mode);
      };
    });
  }

  async _refreshRanking() {
    await Promise.all([this.network.loadRanking(), this.network.loadPlaytimeRanking()]);
    const content = this.root.querySelector('.ranking-content');
    if (content) content.innerHTML = this.network.rankingHtml();
    const playtime = this.root.querySelector('.playtime-ranking-content');
    if (playtime) playtime.innerHTML = this.network.playtimeRankingHtml();
  }

  _rankingHtml() { return `<section class="ranking"><h3>Ranking online</h3><div class="ranking-content">${this.network.rankingHtml()}</div><h3 class="ranking-playtime-title">Ranking de tempo jogado</h3><div class="playtime-ranking-content">${this.network.playtimeRankingHtml()}</div></section>`; }

  _runBuildHtml(player) {
    if (!player) return '';
    const weapons = player.weapons.map((weapon) => {
      const def = WEAPONS[weapon.id];
      if (!def) return '';
      return `<article class="pause-upgrade-card" style="--c:${def.color}"><div class="pause-upgrade-art">${pixelIconImage(def.iconImage)}</div><div class="pause-upgrade-copy"><div class="pause-upgrade-kicker">ARMA · NÍVEL ${weapon.level}${weapon.level >= MAX_WEAPON_LEVEL ? ' · MAX' : ''}</div><h3>${esc(def.name)}</h3><p>${esc(def.desc)}</p><strong>${esc(currentWeaponStats(weapon))}</strong></div></article>`;
    }).join('');
    const passives = Object.entries(player.passives).filter(([, level]) => level > 0).map(([id, level]) => {
      const def = PASSIVES[id];
      if (!def) return '';
      return `<article class="pause-upgrade-card" style="--c:${def.color}"><div class="pause-upgrade-art">${pixelIconImage(def.iconImage)}</div><div class="pause-upgrade-copy"><div class="pause-upgrade-kicker">PASSIVA · NÍVEL ${level}/${def.max}</div><h3>${esc(def.name)}</h3><p>${esc(def.desc)}</p><strong>${esc(currentPassiveStats(id, player))}</strong></div></article>`;
    }).join('');
    return `<section class="pause-build" aria-label="Aprimoramentos atuais da run"><div class="pause-build-heading"><div><span class="profile-kicker">RUN ATUAL</span><h3>Aprimoramentos</h3></div><small>${player.weapons.length + Object.keys(player.passives).length} itens equipados · nível ${player.level}</small></div><div class="pause-build-grid">${weapons}${passives || '<p class="pause-build-empty">Nenhum passivo adquirido ainda.</p>'}</div></section>`;
  }

  _profileHtml(core) {
    const weapon = WEAPONS[core.startWeapon];
    const levels = weapon?.levels || [];
    const baseWeapon = levels[0] || {};
    const stats = [
      ['HP máximo', core.hp], ['Velocidade', `${core.speed} px/s`], ['Dash', `${core.dashCd}s · ${core.dashSpeed} px/s`],
      ['Crítico', pct(core.critBase)], ['Multiplicador crítico', `${core.critMult}x`], ['Dano global', `${pct(core.damageMult || 1)}`],
    ];
    const name = characterName(core.name);
    return `<section class="profile-inspector ${this.profileOpen ? '' : 'hidden'}" aria-label="Perfil de ${esc(name)}">
      <div class="profile-heading"><div><span class="profile-kicker">FICHA DE PERSONAGEM</span><h2 class="character-name">${esc(name)}</h2><p>${esc(core.role)}</p></div><div class="profile-heading-actions"><span class="profile-badge" style="--profile-color:${core.color}">${esc(core.ultimate)}</span><button type="button" class="profile-close" id="profile-close" aria-label="Fechar perfil" title="Fechar perfil">×</button></div></div>
      <div class="profile-visuals"><figure><img src="${esc(core.splash || core.sprite)}" alt="Splashart de ${esc(core.name)}"><figcaption>SplashArt</figcaption></figure><figure><img src="${esc(core.sprite)}" alt="Sprite de ${esc(core.name)}"><figcaption>Sprite de gameplay</figcaption></figure><div class="profile-concept"><b>Conceito</b><p>${esc(core.desc)}</p><b>Arma inicial</b><p>${esc(core.weaponName)}${weapon ? ` · ${esc(weapon.tag)}` : ''}</p></div></div>
      <div class="profile-grid"><section><h3>Atributos base</h3><dl>${stats.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl></section><section><h3>Habilidades</h3><p><b>Mecânica principal</b><br>${esc(core.desc)}</p><p><b>Ultimate · ${esc(core.ultimate)}</b><br>${esc(ultimateDescription(core))}</p></section><section class="profile-lore"><h3>Lore</h3><p>Em breve...</p></section></div>
      <section class="profile-weapon"><div class="profile-section-title"><div><h3>Arma inicial &amp; progressão</h3><p>${esc(weapon?.desc || 'Dados da arma indisponíveis.')}</p></div><span class="profile-weapon-name">${esc(core.weaponName)}</span></div>
        ${weapon ? `<div class="weapon-base"><span>Dano base <b>${baseWeapon.damage ?? '—'}</b></span><span>Cadência <b>${shotsPerSecond(baseWeapon.cooldown)} proj/s</b></span><span>Alcance <b>${baseWeapon.range ?? '—'}px</b></span><span>Efeito <b>${esc(weaponEffect(baseWeapon))}</b></span></div><div class="weapon-levels">${levels.map((level, index) => `<div class="weapon-level ${index === 0 ? 'base' : ''}"><b>Nível ${index + 1}</b><span>${level.damage ?? '—'} dano</span><span>${shotsPerSecond(level.cooldown)} proj/s</span><span>${level.range ?? '—'}px</span><em>${esc(index === 0 ? weaponEffect(level) : (level.up || weaponEffect(level, levels[index - 1])))}</em></div>`).join('')}</div>` : ''}
      </section>
    </section>`;
  }

  showMenu(onPlay) {
    this._menuPlay = onPlay;
    if (!this.network.authenticated) { this.showAuth(); return; }
    const core = this.cores[this.selectedId] || Object.values(this.cores)[0];
    const stats = this.save.data.stats;
    const controlMode = this.save.data.settings.controlMode === 'cursor' ? 'cursor' : 'keyboard';
    const deviceMode = ['desktop', 'mobile'].includes(this.save.data.settings.deviceMode) ? this.save.data.settings.deviceMode : 'auto';
    this.input?.setControlMode(controlMode);
    this.hideAll();
    this.menu.classList.add('menu-screen');
    this.menu.innerHTML = `<main class="panel menu-panel">
      <div class="account-badge">👤 <b>${esc(this.network.username)}</b></div><h1 class="logo">A REBUNDACIA</h1>
      <p class="sub menu-intro">Sobreviva à horda. Passe raspando nos inimigos durante o Dash para ativar o Overclock.</p>
      <section class="overclock-explainer"><h2>O que é o Overclock?</h2><p>É o multiplicador de combate da run: ao acertar um inimigo de raspão durante o Dash, você ativa o Overclock, zera a recarga do Dash, carrega parte da Ultimate e recebe um multiplicador de cadência, dano crítico e efeitos visuais enquanto a carga estiver ativa. Encadeie novas raspadas antes do fim para aumentar o combo até <b>x6</b>.</p></section>
      <p class="menu-warning" role="note">Este jogo não contem imagens ou identidades de pessoas reais ou que não conscentiram o uso da mesma para INSPIRAÇÃO e nada além disso!</p>
      <div class="class-picker">${Object.values(this.cores).map((item) => { const name = characterName(item.name); return `<div class="core-card-wrap"><button class="core-card ${item.id === core.id ? 'selected' : ''}" data-core="${item.id}" style="--c:${item.color}">${item.splash ? `<img class="core-splash" src="${item.splash}" alt="Splashart de ${esc(name)}">` : ''}<div class="core-copy"><strong class="character-name">${esc(name)}</strong><small>${esc(item.role)}</small><span class="character-weapon">${esc(item.weaponName)} · Ultimate: ${esc(item.ultimate)}</span></div></button>${item.id === core.id ? `<button type="button" class="profile-expand ${this.profileOpen ? 'is-open' : ''}" id="btn-profile" aria-expanded="${this.profileOpen ? 'true' : 'false'}" aria-label="${this.profileOpen ? 'Fechar perfil' : 'Expandir perfil'}" title="${this.profileOpen ? 'Fechar perfil' : 'Expandir perfil'}">⤢</button>` : ''}</div>`; }).join('')}</div>
      ${this._profileHtml(core)}
      <div class="menu-options">
        <div class="menu-control-stack">
          <fieldset class="control-mode device-mode"><legend>Controle</legend>
            <label class="control-option ${deviceMode === 'auto' ? 'selected' : ''}"><input type="radio" name="device-mode" value="auto" ${deviceMode === 'auto' ? 'checked' : ''}><span><b>Auto</b></span></label>
            <label class="control-option ${deviceMode === 'desktop' ? 'selected' : ''}"><input type="radio" name="device-mode" value="desktop" ${deviceMode === 'desktop' ? 'checked' : ''}><span><b>Desktop</b></span></label>
            <label class="control-option ${deviceMode === 'mobile' ? 'selected' : ''}"><input type="radio" name="device-mode" value="mobile" ${deviceMode === 'mobile' ? 'checked' : ''}><span><b>Mobile</b></span></label>
          </fieldset>
          <fieldset class="control-mode movement-mode"><legend>Movimento</legend>
            <label class="control-option ${controlMode === 'keyboard' ? 'selected' : ''}"><input type="radio" name="control-mode" value="keyboard" ${controlMode === 'keyboard' ? 'checked' : ''}><span><b>Teclado</b><small>WASD / Setas</small></span></label>
            <label class="control-option ${controlMode === 'cursor' ? 'selected' : ''}"><input type="radio" name="control-mode" value="cursor" ${controlMode === 'cursor' ? 'checked' : ''}><span><b>Cursor</b><small>Mouse</small></span></label>
          </fieldset>
        </div>
        ${this._musicHtml()}
      </div>
      <div class="menu-actions"><button class="btn primary" id="btn-play">Iniciar run <kbd>Enter</kbd></button>${this.network.player?.role === 'admin' ? '<button type="button" class="btn admin-panel-trigger" id="btn-admin-panel" aria-expanded="false">Admin Panel</button>' : ''}</div>
      ${this.network.player?.role === 'admin' ? '<section id="admin-panel" class="admin-panel-shell hidden" aria-label="Admin Panel"></section>' : ''}
      <div class="controls"><b class="movement-key">${controlMode === 'cursor' ? 'Mouse' : 'WASD / Setas'}</b><span class="movement-hint">${controlMode === 'cursor' ? 'Mover seguindo o cursor' : 'Mover'}</span><b>Espaço / Shift</b><span>Dash (invulnerável; raspar em inimigos ativa o Overclock)</span><b>Q / E</b><span>Ultimate</span><b>Esc / P</b><span>Pausar</span><b>M</b><span>Mudo</span></div>
      <p class="sub control-note">No modo Cursor, o teclado também continua ativo para Dash, Ultimate, pausa e mudo.</p>
      <div class="menu-info-grid">${this._networkHtml()}${this._rankingHtml()}</div>
      ${this._audioHtml()}
      <p class="sub menu-record">Recorde: ${fmt(stats.bestTime)} · nível ${stats.bestLevel} · ${stats.bestKills} abates · ${stats.runs} runs</p>
    </main>`;
    if (this.network.player?.role === 'admin') mountAdminPanel(this.menu, this.network);
    if (this.network.authenticated) this.profileStore.mount(this.menu, () => onPlay({ customProfile: true, core: this.cores[this.selectedId] || core }));
    this.menu.querySelectorAll('[data-core]').forEach((button) => {
      button.onclick = () => { this.selectedId = button.dataset.core; this.showMenu(onPlay); };
    });
    this.menu.querySelector('#btn-profile').onclick = () => {
      this.profileOpen = !this.profileOpen;
      this.showMenu(onPlay);
    };
    this.menu.querySelector('#profile-close')?.addEventListener('click', () => {
      this.profileOpen = false;
      this.showMenu(onPlay);
    });
    this.menu.querySelector('#btn-play').onclick = () => { this.audio.click(); onPlay(this.cores[this.selectedId]); };
    this._bindAudio(this.menu);
    this._bindMusic(this.menu);
    this.menu.querySelectorAll('.logout').forEach((button) => button.addEventListener('click', () => { this.network.logout(); this.showAuth(); }));
    this._bindControlMode(this.menu);
    this._bindDeviceMode(this.menu);
    this.menu.classList.remove('hidden');
    this.onDeviceModeChange?.(deviceMode);
  }

  showPause(onResume, onMenu, player = null) {
    this.pause.innerHTML = `<div class="panel pause-panel"><h2>Pausado</h2><p class="sub">A run está congelada.</p><button class="btn primary" id="btn-resume">Continuar <kbd>Esc</kbd></button><button class="btn" id="btn-quit">Abandonar run</button>${this._runBuildHtml(player)}${this._musicHtml()}${this._audioHtml()}</div>`;
    this.pause.querySelector('#btn-resume').onclick = onResume;
    this.pause.querySelector('#btn-quit').onclick = onMenu;
    this._bindAudio(this.pause);
    this._bindMusic(this.pause);
    this.pause.classList.remove('hidden');
  }

  showGameOver(result, onRetry, onMenu) {
    const ending = result.reason === 'abandon' ? 'Run encerrada' : 'Núcleo destruído';
    const scoreMessage = result.submitted ? 'Pontuação enviada para o ranking.' : 'A pontuação será mantida apenas se superar seu recorde anterior.';
    const coinMessage = result.coinsClaimError ? `Moedas não confirmadas: ${result.coinsClaimError}` : `Moedas creditadas: ${Number(result.coinsCredited || 0).toLocaleString('pt-BR')}`;
    const resultCharacter = characterName(result.character || '');
    this.over.innerHTML = `<div class="panel game-over-panel"><h2 style="color:#ff3b4e">${ending}</h2>${result.record ? '<div class="record">Novo recorde de sobrevivência</div>' : ''}${result.gameOverLine ? `<p class="game-over-line">“${esc(result.gameOverLine)}”</p>` : ''}<div class="stats"><span>Personagem</span><b class="character-name">${esc(resultCharacter)}</b><span>Cenário</span><b>${esc(result.scenario || '—')}</b><span>Tempo</span><b>${fmt(result.time)}</b><span>Wave atingida</span><b>Wave ${result.wave}</b><span>Nível</span><b>${result.level}</b><span>Abates</span><b>${result.kills}</b><span>Moedas coletadas</span><b>${Number(result.coins || 0).toLocaleString('pt-BR')}</b><span>Pontuação</span><b>${Number(result.score || 0).toLocaleString('pt-BR')}</b><span>Melhor tempo</span><b>${fmt(result.best)}</b></div><p class="network-status">${esc(scoreMessage)} · ${esc(coinMessage)}</p>${this._rankingHtml()}<button class="btn primary" id="btn-retry">Reiniciar <kbd>R</kbd></button><button class="btn" id="btn-menu">Menu</button></div>`;
    this.over.querySelector('#btn-retry').onclick = onRetry;
    this.over.querySelector('#btn-menu').onclick = onMenu;
    this.over.classList.remove('hidden');
    this._refreshRanking();
  }
}
