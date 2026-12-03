export const ENEMIES = {
  triangle: { id: 'triangle', name: 'Triângulo', shape: 'triangle', color: '#ff2bd6', fill: '#ff2bd633', hp: 14, speed: 125, radius: 11, damage: 6, xp: 1, knock: 1.0 },
  square: { id: 'square', name: 'Quadrado', shape: 'square', color: '#ff9a1f', fill: '#ff9a1f33', hp: 70, speed: 58, radius: 18, damage: 11, xp: 5, knock: 0.35 },
  sprinter: { id: 'sprinter', name: 'Corredor', shape: 'diamond', color: '#17bfe8', fill: '#17bfe833', hp: 34, speed: 155, radius: 13, damage: 8, xp: 3, knock: 0.78 },
  brute: { id: 'brute', name: 'Brutamontes', shape: 'hexagon', color: '#8c58d8', fill: '#8c58d833', hp: 180, speed: 46, radius: 23, damage: 17, xp: 9, knock: 0.24, elite: true },
  atirador: {
    id: 'atirador', name: 'Atirador', shape: 'diamond', color: '#66d9ff', fill: '#66d9ff33', hp: 48, speed: 72, radius: 14, damage: 8, xp: 6, knock: 0.62,
    ranged: { preferredRange: 470, cooldown: 3.2, telegraph: 0.72, speed: 420, range: 760, radius: 7, damage: 10, color: '#66d9ff', projectile: 'bolt' },
  },
  artilheiro: {
    id: 'artilheiro', name: 'Artilheiro', shape: 'hexagon', color: '#ffad45', fill: '#ffad4533', hp: 118, speed: 42, radius: 20, damage: 14, xp: 11, knock: 0.35,
    ranged: { preferredRange: 620, cooldown: 4.4, telegraph: 1.05, speed: 275, range: 920, radius: 15, damage: 18, color: '#ffad45', projectile: 'shell', splash: 42 },
  },
  conjurador: {
    id: 'conjurador', name: 'Conjurador', shape: 'triangle', color: '#d38cff', fill: '#d38cff33', hp: 82, speed: 58, radius: 16, damage: 11, xp: 10, knock: 0.48,
    ranged: { preferredRange: 540, cooldown: 3.8, telegraph: 0.9, speed: 340, range: 680, radius: 10, damage: 14, color: '#d38cff', projectile: 'orb', spread: 0.1 },
  },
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
  return Math.max(0.14, regular - Math.max(0, stage - 19) * 0.012);
}

export function waveFor(t, level = 1) {
  const byTime = Math.floor(Math.max(0, t) / 90) + 1;
  const byLevel = Math.floor(Math.max(0, level - 1) / 3) + 1;
  return Math.max(1, byTime, byLevel);
}

/** Inimigos ranged entram gradualmente para telegráficos não dominarem as primeiras waves. */
export function spawnWeights(_t, wave = 1) {
  const stage = Math.max(1, Math.floor(wave));
  const weights = [['triangle', Math.max(3.2, 12 - (stage - 1) * 0.82)]];
  if (stage >= 2) weights.push(['square', Math.min(8, 1.2 + Math.max(0, stage - 2) * 0.68)]);
  if (stage >= 3) weights.push(['sprinter', Math.min(7, 1.1 + (stage - 3) * 0.62)]);
  if (stage >= 11) weights.push(['atirador', Math.min(3.5, 0.8 + (stage - 11) * 0.34)]);
  if (stage >= 5) weights.push(['brute', Math.min(5, 0.8 + (stage - 5) * 0.42)]);
  if (stage >= 11) weights.push(['artilheiro', Math.min(2.8, 0.55 + (stage - 11) * 0.24)]);
  if (stage >= 12) weights.push(['conjurador', Math.min(2.4, 0.45 + (stage - 12) * 0.2)]);
  // Defesa adicional para qualquer variante futura marcada como ranged.
  return weights.filter(([id]) => stage > 10 || !ENEMIES[id]?.ranged);
}

export function targetCount(_time, wave = 1) { return maxAliveForWave(wave); }

export function scaling(t, wave = 1, averageLevel = 1) {
  const time = Math.max(0, t), stage = Math.max(0, Math.floor(wave) - 1);
  const level = Math.max(1, Number(averageLevel) || 1);
  const levelDelta = Math.max(0, level - 1);
  const levelHpDmg = 1 + Math.min(0.82, levelDelta * 0.032);
  const levelDmg = 1 + Math.min(0.42, levelDelta * 0.018);
  const levelSpeed = 1 + Math.min(0.16, levelDelta * 0.009);
  const earlyHp = 1 + Math.min(1.65, stage * 0.12);
  const earlyDmg = 1 + Math.min(0.62, stage * 0.045);
  const post15 = Math.max(0, stage - 14);
  const post20 = Math.max(0, stage - 19);
  return {
    hp: (earlyHp + Math.min(0.25, time / 2400)) * Math.pow(1.055, post15) * Math.pow(1.035, post20) * levelHpDmg,
    // Dano cresce mais devagar que HP e tem teto para evitar hitkill nas waves longas.
    dmg: Math.min(2.35, (earlyDmg + Math.min(0.08, time / 7200)) * Math.pow(1.028, post15) * Math.pow(1.018, post20) * levelDmg),
    speed: Math.min(1.92, (1 + Math.min(0.38, stage * 0.026)) * Math.pow(1.018, post15) * Math.pow(1.026, post20) * levelSpeed),
    knockbackResistance: Math.min(0.85, 0.05 + stage * 0.038),
  };
}

export function bossDefinition(wave) {
  const tier = Math.max(1, Math.floor(wave / 10));
  const variant = (tier - 1) % 3;
  const palette = [
    { name: 'CHEFE DO SETOR', color: '#ff6048', fill: '#ff604833' },
    { name: 'DIRETORIA FINAL', color: '#b44cff', fill: '#b44cff33' },
    { name: 'ANOMALIA DA REBUNDACIA', color: '#20d4e8', fill: '#20d4e833' },
  ][variant];
  // Cada marco de 10 waves aumenta a pressão do boss, sem depender apenas do dano.
  const hp = Math.round(1700 * Math.pow(1.46, tier - 1));
  return {
    id: `boss-wave-${wave}`, name: `${palette.name} · WAVE ${wave}`, shape: 'boss',
    color: palette.color, fill: palette.fill, hp, speed: Math.min(196, 84 + tier * 12),
    radius: Math.min(62, 38 + Math.min(24, tier * 2)), damage: Math.min(52, 18 + tier * 5),
    xp: 32 + Math.max(0, tier - 1) * 18, knock: 0.12, boss: true,
    bossLevel: wave, bossTier: tier, bossVariant: variant + 1,
  };
}
