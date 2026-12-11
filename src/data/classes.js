/** Progressão balanceável da Ultimate em cadeia do Noia. */
export const NOIA_ULTIMATE_LEVELS = Object.freeze([
  { name: 'SUPER NOIAJIN', damageMult: 1.00, speedMult: 1.32, fireRateMult: 1.60, hair: '#f6d35f', hairDark: '#8b4b22', hairLight: '#fff0a1', aura: ['#ffad18', '#ffe34d', '#fff4ad'] },
  { name: 'SUPER NOIAJIN 2', damageMult: 1.06, speedMult: 1.36, fireRateMult: 1.68, hair: '#f6d35f', hairDark: '#8b4b22', hairLight: '#fff6b8', aura: ['#55cfff', '#b9f4ff', '#fff7d6'], lightning: true },
  { name: 'SUPER NOIAJIN 3', damageMult: 1.12, speedMult: 1.40, fireRateMult: 1.76, hair: '#f6d35f', hairDark: '#8b4b22', hairLight: '#fff6b8', aura: ['#ff9e18', '#ffe34d', '#fff4ad'], lightning: true, longHair: true },
  { name: 'SUPER NOIAJIN 4', damageMult: 1.18, speedMult: 1.44, fireRateMult: 1.84, hair: '#17131d', hairDark: '#08080d', hairLight: '#51404c', aura: ['#8e1d3c', '#d82f42', '#ff7a54'], fur: '#a8323c', tail: '#612234', wild: true },
  { name: 'SUPER NOIAJIN DEUS', damageMult: 1.24, speedMult: 1.48, fireRateMult: 1.92, hair: '#d9273f', hairDark: '#79172e', hairLight: '#ff7463', aura: ['#df2436', '#ff5438', '#ffba56'], flame: true },
  { name: 'SUPER NOIAJIN AZUL', damageMult: 1.30, speedMult: 1.52, fireRateMult: 2.00, hair: '#31c9f3', hairDark: '#1766bc', hairLight: '#c8fbff', aura: ['#148bff', '#42dcff', '#c5f8ff'], lightning: true },
  { name: 'ULTRA LOMBRA SUPERIOR', damageMult: 1.36, speedMult: 1.56, fireRateMult: 2.08, hair: '#e8efff', hairDark: '#7772ad', hairLight: '#ffffff', aura: ['#c7d9ff', '#f3f7ff', '#9c81ff'], lightning: true, wild: true },
].map((form) => Object.freeze(form)));

/** Catálogo oficial de personagens jogáveis. Mantido separado dos sistemas para facilitar balanceamento. */
export const PLAYABLE_CLASSES = {
  diabetico: {
    id: 'diabetico', name: 'DIABÉTICO', color: '#ff5c8a',
    sprite: '/assets/characters/diabetico-pixel.png', iconImage: '/assets/weapons/insulina-pixel.png',
    defaultFacing: 1,
    splash: '/assets/characters/diabetico-splash.png',
    desc: 'Gestão de Glicemia e Caneta de Insulina.',
    role: 'Gestão de Glicemia', weaponName: 'Caneta de Insulina',
    hp: 100, speed: 250, dashCd: 1.0, dashTime: 0.17, dashSpeed: 980,
    critBase: 0.05, critMult: 2, startWeapon: 'insulina',
    ultimate: 'Pico de Insulina', visual: { splash: '#ff5c8a' },
    special: { ultimateType: 'insulinSpike', ultimateDuration: 5.5, ultimateText: 'PICO DE INSULINA', insulinSpeedMult: 1.38, insulinHealRatio: 0.35 },
    gameOverLines: [],
  },
  noia: {
    id: 'noia', name: 'NOIA', color: '#a76cff',
    sprite: '/assets/characters/noia-pixel.png',
    defaultFacing: -1,
    splash: '/assets/characters/noia-splash.png',
    desc: 'Cigarros teleguiados e transformação SuperNoiajin.',
    role: 'Velocidade / Esquiva / Cigarros teleguiados', weaponName: 'Cigarros Incendiários',
    hp: 90, speed: 285, dashCd: 0.8, dashTime: 0.18, dashSpeed: 1050,
    critBase: 0.08, critMult: 2.2, startWeapon: 'cigarros_noia',
    ultimate: 'SuperNoiajin',
    special: {
      ultimateType: 'superNoiajin', ultimateDuration: 7, ultimateText: 'SUPERNOIAJIN',
      superSpeedMult: 1.32, superFireRateMult: 1.6,
      superSprite: '/assets/characters/noia-supernoiajin-pixel.png',
    },
    gameOverLines: [],
  },
  cavado: {
    id: 'cavado', name: 'CAVADO', color: '#ff9f43',
    sprite: '/assets/characters/cavado-pixel.png',
    defaultFacing: -1,
    splash: '/assets/characters/cavado-splash.png',
    desc: 'Tanque com amortecedor traseiro e spring physics.',
    role: 'Tanque / Amortecedor traseiro com spring physics', weaponName: 'Anel de Calcinhas Cavadas',
    hp: 155, speed: 205, dashCd: 1.25, dashTime: 0.2, dashSpeed: 850,
    critBase: 0.03, critMult: 2, startWeapon: 'sentada',
    ultimate: 'Ônibus do Cavado',
    special: {
      ultimateType: 'cavadoBus', ultimateDuration: 8, ultimateText: 'ÔNIBUS DO CAVADO',
      busSpeedMult: 1.25, busDamage: 145,
    },
    gameOverLines: [],
  },
  travequeiro: {
    id: 'travequeiro', name: 'TRAVEQUEIRO', color: '#d7ff28',
    sprite: '/assets/characters/travequeiro-pixel.png',
    defaultFacing: 1,
    splash: '/assets/characters/travequeiro-splash.png',
    desc: 'Núcleo assimétrico, sorte de principiante e decisões questionáveis.',
    role: 'HP 120 · Velocidade normal · +45% de dano base', weaponName: 'Arremesso Aleatório',
    hp: 120, speed: 250, dashCd: 1.0, dashTime: 0.17, dashSpeed: 980,
    critBase: 0.05, critMult: 2, damageMult: 1.45, startWeapon: 'arremesso_aleatorio',
    ultimate: 'ComeGay',
    special: {
      beginnerLuck: true, shotSpreadDegrees: 25, extraBounces: 2,
      stumbleChance: 0.2, stumbleInvulnerability: 0.6,
      ultimateType: 'comegay', ultimateDuration: 4, ultimateText: 'ComeGay', berserkSpeed: 1320,
    },
    visual: {
      shape: 'asymmetric-lime-core', eyes: 'opposite-directions-different-sizes', particles: '?',
    },
    gameOverLines: [
      'Esqueceu como respira no meio do expediente.',
      'Confundiu o botão de Dash com o de desligar o PC.',
    ],
  },
  alejandro: {
    id: 'alejandro', name: 'Alejandro', color: '#d87945',
    sprite: '/assets/characters/diretor-pixel.png',
    defaultFacing: -1,
    splash: '/assets/characters/diretor-splash.png',
    desc: 'Telhas arremessadas e uma onda de energia sem paciência.',
    role: 'Líder / Área / Dano escalonado', weaponName: 'Muito na Pouca',
    hp: 110, speed: 225, dashCd: 1.05, dashTime: 0.18, dashSpeed: 960,
    critBase: 0.06, critMult: 2.1, damageMult: 1.1, startWeapon: 'muito_na_pouca',
    ultimate: 'Não dá mais irmão',
    special: { ultimateType: 'directorWave', ultimateDuration: 0.65, ultimateText: 'NÃO DÁ MAIS IRMÃO' },
    gameOverLines: ['A reunião podia ter sido um e-mail.', 'O expediente acabou, mas a horda não.'],
  },
  truedev: {
    id: 'truedev', name: 'TRUEDEV', color: '#56f0ae',
    sprite: '/assets/characters/truedev-pixel.png',
    defaultFacing: 1,
    splash: '/assets/characters/truedev-splash.png',
    desc: 'Loop Infinito, blocos de código perfurantes e erros fatais em cadeia.',
    role: 'Dano em cadeia / Controle de multidão', weaponName: 'Console.log / Print',
    hp: 110, speed: 255, dashCd: 0.95, dashTime: 0.17, dashSpeed: 980,
    critBase: 0.06, critMult: 2.05, startWeapon: 'console_log',
    ultimate: 'Stack Overflow',
    special: { ultimateType: 'stackOverflow', ultimateDuration: 8, ultimateText: 'STACK OVERFLOW', fatalErrorsPerKill: 4 },
    gameOverLines: ['O código compilou; a horda, não.', 'Fim do loop. Reinicie a run.'],
  },
  be12: {
    id: 'be12', name: 'BÊ12', color: '#bd64ff',
    sprite: '/assets/characters/be12-pixel.png', iconImage: '/assets/weapons/vitamina-b12-pixel.png',
    defaultFacing: 1, splash: '/assets/characters/be12-splash.png',
    desc: 'Dispara rajadas de cápsulas de vitamina B12; ganha +1 projétil por nível e a cabeça cresce conforme a Ultimate carrega.',
    role: 'Controle / Mobilidade', weaponName: 'Projéteis de Vitamina B12',
    hp: 112, speed: 250, dashCd: 1.0, dashTime: 0.17, dashSpeed: 980,
    critBase: 0.055, critMult: 2.05, startWeapon: 'vitamina_b12',
    ultimate: 'Deu Branco!',
    special: { ultimateType: 'b12Forget', ultimateDuration: 3.8, ultimateText: 'DEU BRANCO!', b12StunSeconds: 3, b12SpeedMult: 1.5 },
    gameOverLines: ['A memória voltou depois da wave.', 'Bê12 precisa de uma pausa para lembrar.'],
  },
};

// Conteúdo legado preservado para compatibilidade/assets, mas não exposto como jogável.
export const LEGACY_CLASSES = {
  chefe: {
    id: 'chefe', name: 'O CHEFE', color: '#e6c76b',
    sprite: '/assets/characters/chefe-pixel.png', splash: '/assets/characters/chefe-splash.png',
    desc: 'Comando de campo, rajadas de AK-47 e cargas de C4 temporizadas.',
    role: 'Controle de grupos / Dano explosivo', weaponName: 'AK-47',
    hp: 125, speed: 235, dashCd: 1.05, dashTime: 0.18, dashSpeed: 960,
    critBase: 0.055, critMult: 2.05, damageMult: 1.02, startWeapon: 'ak47',
    ultimate: 'Prefiro algo mais letal',
    special: { ultimateType: 'c4Area', ultimateDuration: 1.35, ultimateText: 'PREFIRO ALGO MAIS LETAL', c4Count: 3, c4Delay: 1.05, c4Radius: 155, c4Damage: 118 },
    gameOverLines: ['O plano era simples. A horda discordou.', 'Reunião encerrada à força.'],
  },
};

export const CLASSES = PLAYABLE_CLASSES;
export const CLASS_LIST = Object.values(PLAYABLE_CLASSES);
