const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const number = (value) => Math.max(0, Math.floor(Number(value) || 0));
const dateTime = (value) => value ? new Date(value).toLocaleString('pt-BR') : '—';

function renderOnline(rows = []) {
  if (!rows.length) return '<p class="admin-empty">Nenhuma sessão online nos últimos 45 segundos.</p>';
  return `<div class="admin-table-wrap"><table class="admin-table"><thead><tr><th>Jogador / Estado</th><th>Run atual</th><th>IP da sessão</th><th>Último heartbeat</th></tr></thead><tbody>${rows.map((row) => `<tr><td><b>${esc(row.player_name)}</b><small>${esc(row.game_state)}</small></td><td>${row.game_state !== 'MENU' ? `Cenário ${esc(row.scenario || '—')} · Wave ${number(row.wave)} · Nv ${number(row.level)} · Abates ${number(row.kills)} · Score ${number(row.score).toLocaleString('pt-BR')} · ${number(row.elapsed_seconds)}s` : 'Sem run ativa'}</td><td><code>${esc(row.client_ip || '—')}</code></td><td>${dateTime(row.last_seen_at)}</td></tr>`).join('')}</tbody></table></div>`;
}

function renderPlayers(rows = []) {
  if (!rows.length) return '<p class="admin-empty">Nenhuma conta cadastrada.</p>';
  return `<div class="admin-account-list">${rows.map((row) => `<article class="admin-account" data-player-id="${esc(row.id)}">
    <header><div><b>${esc(row.username)}</b><small>${esc(row.role)} · ${row.is_blocked ? '<strong class="admin-blocked">BLOQUEADA</strong>' : 'ativa'} · ${number(row.coins).toLocaleString('pt-BR')} coins · ${number(row.total_playtime_seconds)}s</small></div>
    <button type="button" class="btn small ${row.is_blocked ? '' : 'danger'}" data-action="block" data-block="${row.is_blocked ? 'false' : 'true'}">${row.is_blocked ? 'Liberar' : 'Bloquear'}</button></header>
    <div class="admin-account-meta"><span>Cadastro IP <code>${esc(row.signup_ip || '—')}</code></span><span>Último IP <code>${esc(row.last_ip || '—')}</code></span><span>Último login ${dateTime(row.last_login_at)}</span></div>
    <div class="admin-account-tools"><label>Cargo<select class="admin-role"><option value="player" ${row.role === 'player' ? 'selected' : ''}>player</option><option value="moderator" ${row.role === 'moderator' ? 'selected' : ''}>moderator</option><option value="admin" ${row.role === 'admin' ? 'selected' : ''}>admin</option></select></label><button type="button" class="btn small" data-action="role">Definir cargo</button>
      <label>Coins<input class="admin-coins" type="number" min="-1000000" max="1000000" step="1" value="0"></label><button type="button" class="btn small" data-action="coins-add">Somar coins</button><button type="button" class="btn small" data-action="coins-set">Definir saldo</button></div>
  </article>`).join('')}</div>`;
}

function renderRunRankings(rows = []) {
  if (!rows.length) return '<p class="admin-empty">Nenhuma linha no ranking de runs.</p>';
  return `<div class="admin-record-list">${rows.map((row) => `<article class="admin-record" data-ranking-id="${esc(row.id)}">
    <header><b>${esc(row.player_name || 'Jogador')}</b><small>${esc(row.character || '—')} · ${esc(row.patch || '—')} · ${dateTime(row.created_at)}</small></header>
    <div class="admin-ranking-fields">
      <label>Jogador<input data-field="playerName" maxlength="64" value="${esc(row.player_name)}"></label>
      <label>Personagem<input data-field="character" maxlength="32" value="${esc(row.character)}"></label>
      <label>Score<input data-field="score" type="number" min="0" max="2000000000" value="${number(row.score)}"></label>
      <label>Wave<input data-field="wave" type="number" min="1" max="100000" value="${number(row.wave) || 1}"></label>
      <label>Tempo (s)<input data-field="timeSeconds" type="number" min="0" max="21600" value="${number(row.time_seconds)}"></label>
      <label>Nível<input data-field="level" type="number" min="1" max="10000" value="${number(row.level) || 1}"></label>
      <label>Abates<input data-field="kills" type="number" min="0" max="500000" value="${number(row.kills)}"></label>
      <label>Cenário<input data-field="scenario" maxlength="64" value="${esc(row.scenario)}"></label>
    </div>
    <div class="admin-row-actions"><button type="button" class="btn small" data-action="ranking-save">Salvar linha</button><button type="button" class="btn small danger" data-action="ranking-delete">Excluir linha</button></div>
  </article>`).join('')}</div>`;
}

function renderPlaytime(rows = []) {
  if (!rows.length) return '<p class="admin-empty">Nenhuma conta disponível para o ranking de tempo.</p>';
  return `<div class="admin-record-list">${rows.map((row) => `<article class="admin-playtime-row" data-player-id="${esc(row.id)}"><b>${esc(row.username)}</b><span>${row.playtime_ranking_hidden ? 'Oculto do ranking' : 'Visível no ranking'}</span><label>Tempo total (s)<input data-field="totalPlaytimeSeconds" type="number" min="0" max="2147483647" value="${number(row.total_playtime_seconds)}"></label><div class="admin-row-actions"><button type="button" class="btn small" data-action="playtime-save">Salvar tempo</button><button type="button" class="btn small danger" data-action="playtime-delete">Excluir do ranking</button></div></article>`).join('')}</div>`;
}

export function mountAdminPanel(root, network) {
  const trigger = root.querySelector('#btn-admin-panel');
  const panel = root.querySelector('#admin-panel');
  if (!trigger || !panel || network.player?.role !== 'admin') return;

  panel.innerHTML = `<div class="admin-panel-heading"><div><span class="auth-kicker">CONTROLE DE ACESSO RESTRITO</span><h2>Admin Panel</h2></div><button type="button" class="btn small" data-action="close">Fechar</button></div>
    <p class="admin-panel-status" aria-live="polite">Pronto.</p>
    <div class="admin-panel-toolbar"><button type="button" class="btn small" data-action="refresh">Atualizar dados</button><button type="button" class="btn small danger" data-action="wipe">RankingWipe</button></div>
    <section><h3>Jogadores Online / Run Atual</h3><div class="admin-online-list"></div></section>
    <section><h3>Contas Cadastradas · Gestão Completa</h3><div class="admin-players-list"></div></section>
    <section><h3>Ranking de Runs · edição/exclusão por linha</h3><div class="admin-runs-list"></div></section>
    <section><h3>Ranking de Tempo Jogado · edição/exclusão por linha</h3><div class="admin-playtime-list"></div></section>`;

  let onlineTimer = null;
  const status = (message, error = false) => { const node = panel.querySelector('.admin-panel-status'); node.textContent = message; node.classList.toggle('error', error); };
  const refreshOnline = async () => {
    const result = await network.adminOnline();
    if (!result.ok) { status(result.message || 'Não foi possível carregar sessões.', true); return; }
    panel.querySelector('.admin-online-list').innerHTML = renderOnline(result.online);
  };
  const refresh = async () => {
    status('Carregando dados administrativos…');
    const data = await network.adminOverview();
    if (!data.ok) { status(data.message || 'Não foi possível carregar os dados.', true); return; }
    panel.querySelector('.admin-online-list').innerHTML = renderOnline(data.online);
    panel.querySelector('.admin-players-list').innerHTML = renderPlayers(data.players);
    panel.querySelector('.admin-runs-list').innerHTML = renderRunRankings(data.rankings);
    panel.querySelector('.admin-playtime-list').innerHTML = renderPlaytime(data.playtime);
    status(`Atualizado ${new Date().toLocaleTimeString('pt-BR')}.`);
  };
  const runAction = async (button) => {
    const action = button.dataset.action;
    if (action === 'close') { panel.classList.add('hidden'); trigger.setAttribute('aria-expanded', 'false'); if (onlineTimer) clearInterval(onlineTimer); onlineTimer = null; return; }
    if (action === 'refresh') { await refresh(); return; }
    if (action === 'wipe') {
      if (!window.confirm('RankingWipe vai apagar todas as runs e zerar o tempo jogado acumulado. Essa ação não pode ser desfeita. Continuar?')) return;
      const result = await network.adminWipeRankings(); status(result.ok ? 'Rankings reiniciados.' : result.message, !result.ok); if (result.ok) await refresh(); return;
    }
    const account = button.closest('.admin-account');
    if (account) {
      const id = account.dataset.playerId;
      if (action === 'block') {
        const result = await network.adminUpdatePlayer(id, { isBlocked: button.dataset.block === 'true' });
        status(result.ok ? 'Estado da conta atualizado.' : result.message, !result.ok); if (result.ok) await refresh(); return;
      }
      if (action === 'role') {
        const result = await network.adminUpdatePlayer(id, { role: account.querySelector('.admin-role').value });
        status(result.ok ? 'Cargo atualizado.' : result.message, !result.ok); if (result.ok) await refresh(); return;
      }
      if (action === 'coins-add' || action === 'coins-set') {
        const amount = Number(account.querySelector('.admin-coins').value);
        if (!Number.isSafeInteger(amount)) { status('Informe um número inteiro de coins.', true); return; }
        const result = await network.adminCoins(id, action === 'coins-set' ? 'set' : 'add', amount);
        status(result.ok ? 'Saldo de coins atualizado.' : result.message, !result.ok); if (result.ok) await refresh(); return;
      }
    }
    const ranking = button.closest('.admin-record');
    if (ranking && action === 'ranking-save') {
      const value = (field) => ranking.querySelector(`[data-field="${field}"]`).value;
      const result = await network.adminUpdateRanking(ranking.dataset.rankingId, { playerName: value('playerName'), character: value('character'), score: Number(value('score')), wave: Number(value('wave')), timeSeconds: Number(value('timeSeconds')), level: Number(value('level')), kills: Number(value('kills')), scenario: value('scenario') });
      status(result.ok ? 'Linha do ranking salva.' : result.message, !result.ok); if (result.ok) await refresh(); return;
    }
    if (ranking && action === 'ranking-delete') {
      if (!window.confirm('Excluir esta linha do ranking de runs?')) return;
      const result = await network.adminDeleteRanking(ranking.dataset.rankingId);
      status(result.ok ? 'Linha de run excluída.' : result.message, !result.ok); if (result.ok) await refresh(); return;
    }
    const playtime = button.closest('.admin-playtime-row');
    if (playtime && action === 'playtime-save') {
      const seconds = Number(playtime.querySelector('[data-field="totalPlaytimeSeconds"]').value);
      if (!Number.isSafeInteger(seconds) || seconds < 0) { status('Informe um tempo inteiro não negativo.', true); return; }
      const result = await network.adminUpdatePlaytime(playtime.dataset.playerId, { totalPlaytimeSeconds: seconds, hidden: false });
      status(result.ok ? 'Tempo jogado atualizado.' : result.message, !result.ok); if (result.ok) await refresh(); return;
    }
    if (playtime && action === 'playtime-delete') {
      if (!window.confirm('Zerar e ocultar este jogador do ranking de tempo jogado?')) return;
      const result = await network.adminDeletePlaytime(playtime.dataset.playerId);
      status(result.ok ? 'Jogador removido do ranking de tempo.' : result.message, !result.ok); if (result.ok) await refresh();
    }
  };

  trigger.onclick = async () => {
    const opening = panel.classList.contains('hidden');
    panel.classList.toggle('hidden', !opening); trigger.setAttribute('aria-expanded', String(opening));
    if (opening) { await refresh(); if (!onlineTimer) onlineTimer = setInterval(() => { if (!panel.classList.contains('hidden')) void refreshOnline(); }, 15000); }
    else if (onlineTimer) { clearInterval(onlineTimer); onlineTimer = null; }
  };
  panel.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action]');
    if (button && panel.contains(button)) void runAction(button);
  });
}
