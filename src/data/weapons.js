// Cada nível é um conjunto completo de stats; "up" descreve o que muda ao chegar nele.
export const WEAPONS = {
  vitamina_b12: {
    id: 'vitamina_b12', name: 'Vitamina B12', kind: 'linear', tag: 'Vitaminas', color: '#d86cff', iconImage: '/assets/weapons/vitamina-b12-pixel.png', sprite: '/assets/weapons/vitamina-b12-pixel.png', projectileStyle: 'vitaminB12',
    desc: 'Dispara uma rajada crescente de cápsulas de B12 em pixel art: +1 projétil por nível, com leque controlado.',
    levels: [
      { damage: 8, cooldown: 0.70, count: 1, speed: 700, pierce: 0, spread: 0.00, range: 620, life: 0.92, projectileRadius: 7 },
      { damage: 8, cooldown: 0.70, count: 2, speed: 700, pierce: 0, spread: 0.035, range: 620, life: 0.92, projectileRadius: 7, up: '+1 projétil' },
      { damage: 8, cooldown: 0.70, count: 3, speed: 700, pierce: 0, spread: 0.055, range: 620, life: 0.92, projectileRadius: 7, up: '+1 projétil' },
      { damage: 8, cooldown: 0.70, count: 4, speed: 700, pierce: 0, spread: 0.075, range: 620, life: 0.92, projectileRadius: 7, up: '+1 projétil' },
      { damage: 8, cooldown: 0.70, count: 5, speed: 700, pierce: 0, spread: 0.095, range: 620, life: 0.92, projectileRadius: 7, up: '+1 projétil' },
      { damage: 8, cooldown: 0.70, count: 6, speed: 700, pierce: 0, spread: 0.115, range: 620, life: 0.92, projectileRadius: 7, up: '+1 projétil' },
      { damage: 8, cooldown: 0.70, count: 7, speed: 700, pierce: 0, spread: 0.135, range: 620, life: 0.92, projectileRadius: 7, up: '+1 projétil · leque máximo' },
    ],
  },
  insulina: {
    id: 'insulina', name: 'Caneta de Insulina', kind: 'linear', tag: 'Glicemia', color: '#ff5c8a', iconImage: '/assets/weapons/insulina-pixel.png', projectileStyle: 'needle',
    desc: 'Agulhas de glicemia fiéis ao aplicador, rápidas e perfurantes.',
    levels: [
      { damage: 12, cooldown: 0.55, count: 1, speed: 680, pierce: 0, spread: 0.04, range: 560, life: 0.9 },
      { damage: 12, cooldown: 0.45, count: 1, speed: 700, pierce: 0, spread: 0.04, range: 580, life: 0.9, up: '+20% de cadência' },
      { damage: 15, cooldown: 0.45, count: 2, speed: 700, pierce: 0, spread: 0.06, range: 600, life: 0.95, up: '+1 agulha' },
      { damage: 18, cooldown: 0.4, count: 2, speed: 720, pierce: 1, spread: 0.06, range: 620, life: 1, up: 'Perfura 1 inimigo' },
      { damage: 20, cooldown: 0.32, count: 3, speed: 740, pierce: 1, spread: 0.08, range: 640, life: 1, up: '+1 agulha e dano' },
    ],
  },
  cigarros_noia: {
    id: 'cigarros_noia', name: 'Cigarros Incendiários', sprite: '/assets/weapons-maconheiro-pixel.png', kind: 'linear', tag: 'Paranoia', color: '#b66cff', iconImage: '/assets/weapons-maconheiro-pixel.png', projectileStyle: 'cigarette',
    desc: 'Arremessa cigarros de ervas teleguiados que curvam até os inimigos próximos.',
    levels: [
      { damage: 14, cooldown: 0.58, count: 1, speed: 650, pierce: 0, spread: 0.03, range: 600, life: 1.15 },
      { damage: 15, cooldown: 0.48, count: 1, speed: 680, pierce: 0, spread: 0.04, range: 620, life: 1.18, up: '+cadência' },
      { damage: 17, cooldown: 0.48, count: 2, speed: 680, pierce: 0, spread: 0.08, range: 630, life: 1.2, up: '+1 cigarro' },
      { damage: 20, cooldown: 0.4, count: 2, speed: 720, pierce: 1, spread: 0.08, range: 670, life: 1.23, up: 'Cigarros perfurantes' },
      { damage: 26, cooldown: 0.32, count: 3, speed: 750, pierce: 1, spread: 0.1, range: 700, life: 1.25, up: 'Rajada de cigarros' },
    ],
  },
  console_log: {
    id: 'console_log', name: 'Console.log / Print', kind: 'linear', tag: 'Código', color: '#56f0ae', iconImage: '/assets/weapons/console-log-pixel.png', projectileStyle: 'codeBlock',
    desc: 'Blocos de código miram no inimigo mais próximo e ricocheteiam em alvos distintos; a cada X ataques, executa cinco disparos em loop.',
    levels: [
      { damage: 9, cooldown: 0.82, count: 1, speed: 520, pierce: 0, spread: 0, range: 520, life: 1.05, knock: 36, projectileRadius: 4, projectileScale: 0.5, ricochets: 1, bounceRange: 220, loopEvery: 5, loopBurst: 5 },
      { damage: 10, cooldown: 0.76, count: 1, speed: 550, pierce: 0, spread: 0, range: 570, life: 1.07, knock: 38, projectileRadius: 4, projectileScale: 0.5, ricochets: 2, bounceRange: 240, loopEvery: 5, loopBurst: 5, up: '+dano, velocidade, alcance e +1 ricochete' },
      { damage: 11, cooldown: 0.72, count: 2, speed: 580, pierce: 0, spread: 0.02, range: 620, life: 1.1, knock: 40, projectileRadius: 4, projectileScale: 0.5, ricochets: 3, bounceRange: 260, loopEvery: 4, loopBurst: 5, up: '+1 bloco, ricochete e loop a cada 4 ataques' },
      { damage: 11, cooldown: 0.70, count: 2, speed: 600, pierce: 0, spread: 0.025, range: 650, life: 1.1, knock: 40, projectileRadius: 4, projectileScale: 0.5, ricochets: 3, bounceRange: 270, loopEvery: 4, loopBurst: 4, up: '+alcance e estabilidade' },
      { damage: 12, cooldown: 0.68, count: 2, speed: 620, pierce: 0, spread: 0.03, range: 680, life: 1.12, knock: 42, projectileRadius: 4, projectileScale: 0.5, ricochets: 4, bounceRange: 290, loopEvery: 4, loopBurst: 4, up: '+alcance e ricochete controlado' },
    ],
  },
  sentada: {
    id: 'sentada', name: 'Anel de Calcinhas Cavadas', sprite: '/assets/weapons-cavado-pixel.png', kind: 'orbit', tag: 'Amortecedor', color: '#ff3f55', iconImage: '/assets/weapons-cavado-pixel.png', projectileStyle: 'underwear',
    desc: 'Cuecas cavadas orbitam o personagem; cada upgrade fecha o anel e aumenta o dano.',
    levels: [
      { damage: 18, count: 1, radius: 42, spin: 2.2, size: 12, hitCd: 0.55, knock: 420 },
      { damage: 18, count: 1, radius: 48, spin: 2.5, size: 13, hitCd: 0.5, knock: 460, up: '+amortecimento' },
      { damage: 24, count: 2, radius: 54, spin: 2.6, size: 13, hitCd: 0.48, knock: 480, up: '+1 impacto' },
      { damage: 28, count: 2, radius: 62, spin: 2.9, size: 14, hitCd: 0.42, knock: 540, up: '+dano e raio' },
      { damage: 36, count: 3, radius: 70, spin: 3.2, size: 15, hitCd: 0.36, knock: 620, up: 'Sentada colossal' },
    ],
  },
  arremesso_aleatorio: {
    id: 'arremesso_aleatorio', name: 'Bandeiras LGBT Aleatórias', sprite: '/assets/weapons-travequeiro-pixel.png', kind: 'random', tag: 'Sorte de Principiante', color: '#d7ff28', iconImage: '/assets/weapons-travequeiro-pixel.png', projectileStyle: 'rainbowFlag',
    desc: 'Arremessa bandeiras LGBT com faixas horizontais nítidas e os itens aleatórios da habilidade.',
    levels: [
      { damage: 17, cooldown: 0.62, count: 1, speed: 590, pierce: 0, spread: 0, range: 600, life: 1.1 },
      { damage: 18, cooldown: 0.52, count: 1, speed: 620, pierce: 0, spread: 0, range: 620, life: 1.1, up: '+cadência' },
      { damage: 21, cooldown: 0.5, count: 2, speed: 640, pierce: 1, spread: 0, range: 640, life: 1.15, up: '+1 item e perfuração' },
      { damage: 25, cooldown: 0.44, count: 2, speed: 680, pierce: 1, spread: 0, range: 680, life: 1.2, up: '+dano' },
      { damage: 30, cooldown: 0.35, count: 3, speed: 720, pierce: 2, spread: 0, range: 720, life: 1.3, up: 'Desastre no Setor: rajada dos 3 itens' },
    ],
  },
  muito_na_pouca: {
    id: 'muito_na_pouca', name: 'Muito na Pouca', sprite: '/assets/weapons/telha-pixel.png', kind: 'linear', tag: 'Telhas', color: '#d87945', iconImage: '/assets/weapons/telha-pixel.png', projectileStyle: 'tile',
    desc: 'Retira telhas da cabeça e arremessa uma sequência de telhas em pixel art.',
    levels: [
      { damage: 22, cooldown: 0.68, count: 1, speed: 620, pierce: 0, spread: 0.02, range: 620, life: 1.05 },
      { damage: 24, cooldown: 0.58, count: 1, speed: 660, pierce: 0, spread: 0.03, range: 650, life: 1.05, up: '+cadência e velocidade' },
      { damage: 27, cooldown: 0.54, count: 2, speed: 680, pierce: 0, spread: 0.07, range: 680, life: 1.1, up: '+1 telha' },
      { damage: 32, cooldown: 0.46, count: 2, speed: 720, pierce: 1, spread: 0.08, range: 710, life: 1.15, up: 'Telhas perfurantes' },
      { damage: 40, cooldown: 0.36, count: 3, speed: 760, pierce: 1, spread: 0.1, range: 760, life: 1.2, up: 'Rajada de telhas' },
    ],
  },
  ak47: {
    id: 'ak47', name: 'AK-47', sprite: '/assets/weapons/ak47-chefe-pixel.png', kind: 'linear', tag: 'Comando', color: '#f0c45b', iconImage: '/assets/weapons/ak47-chefe-pixel.png', projectileStyle: 'akBullet',
    desc: 'Rajadas balísticas rápidas, consistentes e com recuo controlável.',
    levels: [
      { damage: 18, cooldown: 0.25, count: 1, speed: 940, pierce: 0, spread: 0.018, range: 720, life: 0.78, knock: 90 },
      { damage: 19, cooldown: 0.22, count: 1, speed: 980, pierce: 0, spread: 0.015, range: 750, life: 0.8, knock: 95, up: '+cadência e velocidade' },
      { damage: 22, cooldown: 0.22, count: 2, speed: 980, pierce: 0, spread: 0.045, range: 760, life: 0.82, knock: 100, up: '+1 bala por rajada' },
      { damage: 25, cooldown: 0.19, count: 2, speed: 1040, pierce: 1, spread: 0.04, range: 800, life: 0.84, knock: 110, up: 'Perfura 1 inimigo' },
      { damage: 29, cooldown: 0.16, count: 3, speed: 1080, pierce: 1, spread: 0.065, range: 840, life: 0.86, knock: 120, up: 'Rajada pesada e perfuração' },
    ],
  },
  pulso: {
    id: 'pulso', name: 'Pulso Linear', kind: 'linear', tag: 'Elétrico', color: '#00f0ff', iconImage: '/assets/weapons/pulso-pixel.png',
    desc: 'Dispara rajadas contra o inimigo mais próximo.',
    levels: [
      { damage: 11, cooldown: 0.55, count: 1, speed: 640, pierce: 0, spread: 0.16, range: 560, life: 0.9 },
      { damage: 11, cooldown: 0.45, count: 1, speed: 640, pierce: 0, spread: 0.16, range: 560, life: 0.9, up: '+20% de cadência' },
      { damage: 11, cooldown: 0.45, count: 2, speed: 660, pierce: 0, spread: 0.16, range: 580, life: 0.9, up: '+1 projétil' },
      { damage: 15, cooldown: 0.40, count: 2, speed: 680, pierce: 1, spread: 0.16, range: 600, life: 0.95, up: '+dano e perfura 1 inimigo' },
      { damage: 15, cooldown: 0.36, count: 3, speed: 700, pierce: 2, spread: 0.18, range: 620, life: 1.0, up: '+1 projétil e perfura 2 inimigos' },
    ],
  },

  cooler_rgb: {
    id: 'cooler_rgb', name: 'Cooler RGB', kind: 'orbit', tag: 'Hardware', color: '#38f5ff', sprite: '/assets/weapons/cooler-rgb-pixel.png', iconImage: '/assets/weapons/cooler-rgb-pixel.png', projectileStyle: 'coolerRGB',
    desc: 'Ventoinhas RGB orbitam o jogador, ganhando velocidade e potência enquanto você se move.',
    levels: [
      { damage: 17, count: 1, radius: 58, spin: 4.6, size: 13, hitCd: 0.58, knock: 42 },
      { damage: 18, count: 1, radius: 64, spin: 5.0, size: 13, hitCd: 0.53, knock: 44, up: '+rotação e raio' },
      { damage: 21, count: 2, radius: 70, spin: 5.2, size: 13, hitCd: 0.5, knock: 46, up: '+1 ventoinha' },
      { damage: 24, count: 2, radius: 78, spin: 5.5, size: 14, hitCd: 0.45, knock: 48, up: '+dano e alcance' },
      { damage: 28, count: 3, radius: 86, spin: 5.8, size: 14, hitCd: 0.4, knock: 50, up: '+1 ventoinha' },
    ],
  },
  roteador_wifi6: {
    id: 'roteador_wifi6', name: 'Roteador Wi-Fi 6', kind: 'pulse', tag: 'Controle', color: '#39a7ff', iconImage: '/assets/weapons/wifi-6-pixel.png',
    desc: 'Emite pulsos de sinal a cada 1,2s: dano moderado e lentidão leve em área.',
    levels: [
      { damage: 7, cooldown: 1.2, radius: 150, slow: 0.15, life: 0.48 },
      { damage: 8, cooldown: 1.2, radius: 170, slow: 0.16, life: 0.48, up: '+alcance' },
      { damage: 9, cooldown: 1.15, radius: 190, slow: 0.17, life: 0.5, up: '+dano e alcance' },
      { damage: 11, cooldown: 1.1, radius: 215, slow: 0.18, life: 0.52, up: '+controle' },
      { damage: 12, cooldown: 1.05, radius: 240, slow: 0.2, life: 0.54, up: '+dano e raio' },
    ],
  },
  pasta_termica: {
    id: 'pasta_termica', name: 'Pasta Térmica', kind: 'ground', tag: 'Terreno', color: '#e8edf2', iconImage: '/assets/weapons/seringa-termica-pixel.png',
    desc: 'Cria poças enquanto você anda: inimigos ficam 25% mais lentos e recebem +15% de dano.',
    levels: [
      { damage: 0, cooldown: 0.24, radius: 38, duration: 4, slow: 0.25, amp: 0.15 },
      { damage: 0, cooldown: 0.2, radius: 43, duration: 4, slow: 0.25, amp: 0.15, up: '+poças maiores' },
      { damage: 0, cooldown: 0.18, radius: 48, duration: 4, slow: 0.25, amp: 0.15, up: '+frequência' },
      { damage: 0, cooldown: 0.16, radius: 54, duration: 4, slow: 0.25, amp: 0.15, up: '+área' },
      { damage: 0, cooldown: 0.14, radius: 60, duration: 4, slow: 0.25, amp: 0.15, up: 'Cobertura térmica' },
    ],
  },
  cabo_rj45: {
    id: 'cabo_rj45', name: 'Cabo de Rede RJ45', kind: 'chain', tag: 'Switch', color: '#36a9ff', iconImage: '/assets/weapons/cabo-rj45-pixel.png',
    desc: 'Um arco elétrico azul salta entre até 3 inimigos próximos, com recuo baixo.',
    levels: [
      { damage: 13, cooldown: 0.95, range: 260, jumps: 3, jumpRange: 180, knock: 24 },
      { damage: 14, cooldown: 0.86, range: 275, jumps: 3, jumpRange: 190, knock: 25, up: '+cadência' },
      { damage: 16, cooldown: 0.82, range: 290, jumps: 3, jumpRange: 195, knock: 26, up: '+alcance' },
      { damage: 19, cooldown: 0.76, range: 310, jumps: 3, jumpRange: 210, knock: 27, up: '+alcance e dano' },
      { damage: 22, cooldown: 0.68, range: 330, jumps: 3, jumpRange: 225, knock: 28, up: '+dano' },
    ],
  },
};
export const MAX_WEAPONS = 6;
export const MAX_RANGED_WEAPONS = 2;
export const MAX_WEAPON_LEVEL = 7;
export const isRangedWeapon = (id) => ['linear', 'random'].includes(WEAPONS[id]?.kind);
export function canAddWeapon(equipped, id) {
  if (equipped.length >= MAX_WEAPONS) return false;
  if (!isRangedWeapon(id)) return true;
  return equipped.filter((weapon) => isRangedWeapon(weapon.id)).length < MAX_RANGED_WEAPONS;
}

/**
 * Mantém os níveis 1–3 exatamente como foram definidos no catálogo. A partir
 * do nível 4, somente os incrementos de dano e cadência recebem um fator
 * menor; quantidade, perfuração e efeitos continuam seguindo a progressão
 * normal. Níveis além do catálogo são suportados com incrementos pequenos e
 * cada vez menores, evitando DPS infinito caso o limite seja ampliado.
 */
export function getWeaponStats(id, level = 1) {
  const def = WEAPONS[id];
  if (!def?.levels?.length) return null;
  const target = Math.max(1, Math.floor(Number(level) || 1));
  const raw = def.levels;
  const result = { ...(raw[Math.min(target - 1, raw.length - 1)] || raw[raw.length - 1]) };
  if (target <= 3 || raw.length < 3) return result;

  const anchor = raw[2];
  let damage = Number(anchor.damage || 0);
  let cooldown = Number(anchor.cooldown || 0);
  let previousDamageGain = Infinity;
  let previousCooldownGain = Infinity;
  for (let current = 4; current <= target; current++) {
    const factor = id === 'console_log'
      ? (current === 4 ? 0.45 : current === 5 ? 0.3 : Math.max(0.1, 0.22 * Math.pow(0.82, current - 5)))
      : (current === 4 ? 0.65 : current === 5 ? 0.45 : Math.max(0.18, 0.38 * Math.pow(0.82, current - 5)));
    const previousRaw = raw[current - 2] || raw[raw.length - 1];
    const nextRaw = raw[current - 1];
    if (nextRaw) {
      const rawDamageGain = Number(nextRaw.damage || previousRaw.damage || damage) - Number(previousRaw.damage || damage);
      const damageGain = Math.max(0, Math.min(rawDamageGain * factor, previousDamageGain * 0.8));
      damage += damageGain; previousDamageGain = damageGain || previousDamageGain;
      if (Number.isFinite(nextRaw.cooldown) && Number.isFinite(previousRaw.cooldown)) {
        const rawCooldownGain = previousRaw.cooldown - nextRaw.cooldown;
        const cooldownGain = Math.max(0, Math.min(rawCooldownGain * factor, previousCooldownGain * 0.8));
        cooldown -= cooldownGain; previousCooldownGain = cooldownGain || previousCooldownGain;
      }
    } else {
      const damageGain = Math.min(Math.max(0.5, damage * 0.07) * factor, previousDamageGain * 0.8);
      const cooldownGain = Math.min(cooldown * 0.035 * factor, previousCooldownGain * 0.8);
      damage += damageGain; cooldown -= cooldownGain;
      previousDamageGain = damageGain; previousCooldownGain = cooldownGain;
    }
  }
  if (Number.isFinite(anchor.damage)) result.damage = Math.round(damage * 100) / 100;
  if (Number.isFinite(anchor.cooldown)) result.cooldown = Math.max(0.08, Math.round(cooldown * 1000) / 1000);
  return result;
}
