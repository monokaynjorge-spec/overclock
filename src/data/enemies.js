export const ENEMIES = {
  triangle: { id: 'triangle', name: 'Triângulo', shape: 'triangle', color: '#ff2bd6', fill: '#ff2bd633', hp: 14, speed: 125, radius: 11, damage: 8, xp: 1, knock: 1.0 },
  square: { id: 'square', name: 'Quadrado', shape: 'square', color: '#ff9a1f', fill: '#ff9a1f33', hp: 70, speed: 58, radius: 18, damage: 16, xp: 5, knock: 0.35 },
  sprinter: { id: 'sprinter', name: 'Corredor', shape: 'diamond', color: '#17bfe8', fill: '#17bfe833', hp: 34, speed: 155, radius: 13, damage: 11, xp: 3, knock: 0.78 },
  brute: { id: 'brute', name: 'Brutamontes', shape: 'hexagon', color: '#8c58d8', fill: '#8c58d833', hp: 180, speed: 46, radius: 23, damage: 25, xp: 9, knock: 0.24, elite: true },
};

/** Cada marco de dez waves é um boss; a progressão segue indefinidamente após a vitória. */
export const isBossWave = (wave) => Number.isFinite(Number(wave)) && Number(wave) >= 10 && Number(wave) % 10 === 0;

/** Quantidade total de inimigos comuns a eliminar na wave, com picos graduais e controlados. */
export function waveQuota(wave) {
  const stage = Math.max(1, Math.floor(wave));
  return isBossWave(stage) ? 1 : 20 + (stage - 1) * 5 + Math.floor(Math.pow(Math.max(0, stage - 1), 1.35) * 0.55);
}

/** Limite de inimigos simultâneos, separado da quota total para manter espaço de leitura. */
export function maxAliveForWave(wave) {
  return Math.min(46, 14 + Math.floor(Math.max(1, wave) * 2.4));
}

export function spawnIntervalForWave(wave) {
  const stage = Math.max(1, Math.floor(wave));
  const regular = Math.max(0.22, 0.86 - Math.max(0, stage - 1) * 0.08);
  // A partir da wave 20 a cadência continua apertando, sem virar uma
  // torrente impossível de ler ou processar.
  return Math.max(0.14, regular - Math.max(0, stage - 19) * 0.012);
}

/** Compatibilidade para telas/testes antigos; a simulação atual avança por limpeza de wave. */
export function waveFor(t, level = 1) {
  const byTime = Math.floor(Math.max(0, t) / 90) + 1;
  const byLevel = Math.floor(Math.max(0, level - 1) / 3) + 1;
  return Math.max(1, byTime, byLevel);
}

/** Novas silhuetas entram em ondas sucessivas; a massa inicial continua legível. */
export function spawnWeights(t, wave = 1) {
  const stage = Math.max(1, Math.floor(wave));
  const weights = [['triangle', Math.max(3.2, 12 - (stage - 1) * 0.82)]];
  if (stage >= 2) weights.push(['square', Math.min(8, 1.2 + Math.max(0, stage - 2) * 0.68)]);
  if (stage >= 3) weights.push(['sprinter', Math.min(7, 1.1 + (stage - 3) * 0.62)]);
  if (stage >= 5) weights.push(['brute', Math.min(5, 0.8 + (stage - 5) * 0.42)]);
  return weights;
}

/** Alias do limite simultâneo mantido para consumidores legados. */
export function targetCount(_time, wave = 1) { return maxAliveForWave(wave); }

/**
 * Curva de combate: cresce suavemente até a wave 14 e acelera a partir da
 * 15/20. O nível médio evita que uma sala que evolui muito rápido transforme
 * a horda em alvo parado. O quarto fator é consumido pelo Enemy para reduzir
 * knockback, sem alterar o dano das armas do jogador.
 */
export function scaling(t, wave = 1, averageLevel = 1) {
  const time = Math.max(0, t), stage = Math.max(0, Math.floor(wave) - 1);
  const level = Math.max(1, Number(averageLevel) || 1);
  const levelDelta = Math.max(0, level - 1);
  const levelHpDmg = 1 + Math.min(0.82, levelDelta * 0.032);
  const levelSpeed = 1 + Math.min(0.16, levelDelta * 0.009);
  const earlyHp = 1 + Math.min(1.65, stage * 0.12);
  const earlyDmg = 1 + Math.min(1.08, stage * 0.078);
  const post15 = Math.max(0, stage - 14);
  const post20 = Math.max(0, stage - 19);
  return {
    hp: (earlyHp + Math.min(0.25, time / 2400)) * Math.pow(1.055, post15) * Math.pow(1.035, post20) * levelHpDmg,
    dmg: (earlyDmg + Math.min(0.18, time / 4200)) * Math.pow(1.065, post15) * Math.pow(1.045, post20) * levelHpDmg,
    // A velocidade também acelera após as waves 15 e 20, mas com teto jogável.
    speed: Math.min(1.92, (1 + Math.min(0.38, stage * 0.026)) * Math.pow(1.018, post15) * Math.pow(1.026, post20) * levelSpeed),
    // Wave 20 já passa de 75%; waves 22+ chegam ao soft cap de 85%.
    knockbackResistance: Math.min(0.85, 0.05 + stage * 0.038),
  };
}

/** Bosses recebem HP/dano crescentes por ciclo e velocidade suficiente para ameaçar builds evoluídas. */
export function bossDefinition(wave) {
  const tier = Math.max(1, Math.floor(wave / 10));
  const variant = (tier - 1) % 3;
  const palette = [
    { name: 'CHEFE DO SETOR', color: '#ff6048', fill: '#ff604833' },
    { name: 'DIRETORIA FINAL', color: '#b44cff', fill: '#b44cff33' },
    { name: 'ANOMALIA DA REBUNDACIA', color: '#20d4e8', fill: '#20d4e833' },
  ][variant];
  const hp = Math.round(1500 * Math.pow(1.42, tier - 1));
  return {
    id: `boss-wave-${wave}`, name: `${palette.name} · WAVE ${wave}`, shape: 'boss',
    color: palette.color, fill: palette.fill, hp, speed: Math.min(196, 84 + tier * 12),
    radius: Math.min(62, 38 + Math.min(24, tier * 2)), damage: Math.min(88, 20 + tier * 6),
    xp: 32 + Math.max(0, tier - 1) * 18, knock: 0.12, boss: true,
    bossLevel: wave, bossTier: tier, bossVariant: variant + 1,
  };
}
