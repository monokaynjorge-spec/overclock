import { WEAPONS } from './weapons.js';

export const PROFILE_DEFAULTS = Object.freeze({
  profile1: Object.freeze({
    gender: 'male',
    baseId: 'base_m_adult',
    outfitId: 'outfit_m_1',
    hairId: 'hair_m_1',
    weaponId: 'weapon_default',
  }),
});

export const DEFAULT_UNLOCKED_ITEMS = Object.freeze([
  'base_m_adult', 'base_f_adult', 'hair_m_1', 'hair_f_1',
  'outfit_m_1', 'outfit_f_1', 'weapon_default',
]);

export const BODY_ANCHORS = Object.freeze({
  young: Object.freeze({ outfit: Object.freeze({ x: 32, y: 18, w: 41, h: 77 }), head: Object.freeze({ x: 32, y: 12, w: 34, h: 27 }) }),
  adult: Object.freeze({ outfit: Object.freeze({ x: 32, y: 17, w: 45, h: 79 }), head: Object.freeze({ x: 32, y: 12, w: 36, h: 28 }) }),
  muscular: Object.freeze({ outfit: Object.freeze({ x: 32, y: 17, w: 52, h: 79 }), head: Object.freeze({ x: 32, y: 11, w: 38, h: 29 }) }),
  old: Object.freeze({ outfit: Object.freeze({ x: 32, y: 18, w: 48, h: 77 }), head: Object.freeze({ x: 32, y: 11, w: 36, h: 29 }) }),
});

const base = (id, name, gender, bodyType, price, asset) => ({
  id, name, category: 'bases', gender, bodyType, price,
  asset: `/assets/custom/bases/${asset}.png`,
  preview: `/assets/custom/bases/${asset}.png`,
});
const outfit = (id, name, price, maleAsset, femaleAsset = maleAsset, legendary = false) => ({
  id, name, category: 'outfits', gender: 'any', price, legendary,
  assets: Object.fromEntries(['male', 'female'].map((gender) => [gender,
    Object.fromEntries(['young', 'adult', 'muscular', 'old'].map((bodyType) => [
      bodyType, `/assets/custom/layers/${gender === 'male' ? maleAsset : femaleAsset}_${bodyType}.png`,
    ])),
  ])),
  preview: `/assets/custom/layers/${maleAsset}.png`,
});
const hair = (id, name, gender, price, asset) => ({
  id, name, category: 'hair', gender, price,
  asset: `/assets/custom/layers/${asset}.png`,
  assets: Object.fromEntries(['young', 'adult', 'muscular', 'old'].map((bodyType) => [
    bodyType, `/assets/custom/layers/${asset}_${bodyType}.png`,
  ])),
  preview: `/assets/custom/layers/${asset}.png`,
});
const weapon = (id, name, weaponId, price) => ({
  id, name, category: 'weapons', gender: 'any', weaponId, price,
  preview: WEAPONS[weaponId]?.iconImage || WEAPONS[weaponId]?.sprite || '',
});

export const STORE_ITEMS = Object.freeze([
  base('base_m_young', 'Jovem · Masculino', 'male', 'young', 180, 'base-m-young'),
  base('base_m_adult', 'Adulto · Masculino', 'male', 'adult', 0, 'base-m-adult'),
  base('base_m_muscular', 'Musculoso · Masculino', 'male', 'muscular', 240, 'base-m-muscular'),
  base('base_m_old', 'Velho · Masculino', 'male', 'old', 280, 'base-m-old'),
  base('base_f_young', 'Jovem · Feminino', 'female', 'young', 180, 'base-f-young'),
  base('base_f_adult', 'Adulto · Feminino', 'female', 'adult', 0, 'base-f-adult'),
  base('base_f_muscular', 'Musculoso · Feminino', 'female', 'muscular', 250, 'base-f-muscular'),
  base('base_f_old', 'Velho · Feminino', 'female', 'old', 280, 'base-f-old'),

  outfit('outfit_m_1', 'Casual · Masculino', 0, 'outfit-default-m', 'outfit-default-f'),
  outfit('outfit_f_1', 'Casual · Feminino', 0, 'outfit-default-f', 'outfit-default-f'),
  outfit('outfit_yellow_hoodie', 'Capuz Amarelo Neon', 280, 'outfit-yellow-hoodie-m', 'outfit-yellow-hoodie-f'),
  outfit('outfit_tech_purple', 'Jaqueta Tech Roxa/Branca', 340, 'outfit-tech-purple-m', 'outfit-tech-purple-f'),
  outfit('outfit_cyan_cyber', 'Conjunto Ciano Cyberpunk', 320, 'outfit-cyan-cyber-m', 'outfit-cyan-cyber-f'),
  outfit('outfit_red_armor', 'Traje Vermelho Blindado', 380, 'outfit-red-armor-m', 'outfit-silver-armor-f'),
  outfit('outfit_white_cropped', 'Jaqueta Branca Cropped', 300, 'outfit-white-cropped-m', 'outfit-silver-armor-f'),
  outfit('outfit_goku_gi', 'Gi Lendário · Goku', 700, 'outfit-goku-gi-m', 'outfit-goku-gi-m', true),
  outfit('outfit_shinigami', 'Shihakusho · Shinigami', 750, 'outfit-shinigami-m', 'outfit-shinigami-m', true),
  outfit('outfit_magenta_tech', 'Conjunto Magenta/Verde', 350, 'outfit-tech-purple-m', 'outfit-magenta-tech-f'),
  outfit('outfit_navy_tactical', 'Conjunto Tático Ciano', 330, 'outfit-cyan-cyber-m', 'outfit-navy-tactical-f'),
  outfit('outfit_silver_armor', 'Armadura Tech Prateada', 360, 'outfit-white-cropped-m', 'outfit-silver-armor-f'),
  outfit('outfit_dark_cyber', 'Conjunto Cyber Grafite', 380, 'outfit-cyan-cyber-m', 'outfit-dark-cyber-f'),

  hair('hair_m_1', 'Cabelo Curto · Masculino', 'male', 0, 'hair-short-m'),
  hair('hair_f_1', 'Cabelo Curto · Feminino', 'female', 0, 'hair-short-f'),
  hair('hair_m_2', 'Cabelo Espetado · Goku', 'male', 160, 'hair-goku-spikes'),
  hair('hair_m_3', 'Cabelo Espetado · Ichigo', 'male', 180, 'hair-ichigo-spikes'),
  hair('hair_m_4', 'Cabelo Castanho Curto', 'male', 150, 'hair-brown-m'),
  hair('hair_m_5', 'Cabelo Prateado', 'male', 210, 'hair-silver-m'),
  hair('hair_f_2', 'Cabelo Longo Violeta', 'female', 180, 'hair-violet-long-f'),
  hair('hair_f_3', 'Undercut Turquesa', 'female', 170, 'hair-teal-undercut-f'),
  hair('hair_f_4', 'Cabelo Prateado', 'female', 210, 'hair-silver-f'),
  hair('hair_f_5', 'Cabelo Magenta/Verde', 'female', 180, 'hair-magenta-green'),
  hair('head_yellow_hood', 'Capuz Tech Amarelo', 'any', 220, 'head-yellow-hood'),
  hair('head_cyan_visor', 'Visor Ciano', 'any', 160, 'head-cyan-visor'),
  hair('head_tactical_mask', 'Máscara Tática', 'any', 140, 'head-tactical-mask'),
  hair('head_future_glasses', 'Óculos Futuristas', 'any', 120, 'head-future-glasses'),
  hair('head_tech_ears', 'Orelhas Tech', 'any', 240, 'head-tech-ears'),
  hair('head_cyan_headset', 'Headset Ciano', 'any', 200, 'head-cyan-headset'),

  weapon('weapon_default', 'Caneta de Insulina · Padrão', 'insulina', 0),
  weapon('weapon_cigarros_noia', 'Cigarros Incendiários', 'cigarros_noia', 480),
  weapon('weapon_sentada', 'Anel de Calcinhas Cavadas', 'sentada', 420),
  weapon('weapon_arremesso_aleatorio', 'Arremesso Aleatório', 'arremesso_aleatorio', 520),
  weapon('weapon_muito_na_pouca', 'Muito na Pouca', 'muito_na_pouca', 500),
  weapon('weapon_console_log', 'Console.log / Print', 'console_log', 560),
  weapon('weapon_ak47', 'AK-47', 'ak47', 600),
  weapon('weapon_pulso', 'Pulso Linear', 'pulso', 400),
  weapon('weapon_cooler_rgb', 'Cooler RGB', 'cooler_rgb', 440),
  weapon('weapon_roteador_wifi6', 'Roteador Wi-Fi 6', 'roteador_wifi6', 460),
  weapon('weapon_pasta_termica', 'Pasta Térmica', 'pasta_termica', 430),
  weapon('weapon_cabo_rj45', 'Cabo de Rede RJ45', 'cabo_rj45', 470),
]);

export const STORE_CATEGORIES = Object.freeze([
  { id: 'bases', label: 'Bases' },
  { id: 'outfits', label: 'Roupas & Trajes' },
  { id: 'hair', label: 'Cabelos & Acessórios' },
  { id: 'weapons', label: 'Armas Base' },
]);

export const STORE_ITEM_BY_ID = Object.freeze(Object.fromEntries(STORE_ITEMS.map((item) => [item.id, item])));
export const STORE_ITEM_IDS = Object.freeze(new Set(STORE_ITEMS.map((item) => item.id)));
export const getStoreItem = (id) => STORE_ITEM_BY_ID[String(id || '')] || null;
export const storeItemsFor = (category, gender = null) => STORE_ITEMS.filter((item) => item.category === category && (!gender || item.gender === 'any' || item.gender === gender));
export const baseBodyType = (baseId) => STORE_ITEM_BY_ID[baseId]?.bodyType || 'adult';
export const baseGender = (baseId) => STORE_ITEM_BY_ID[baseId]?.gender || 'male';
export const weaponForProfile = (weaponId) => STORE_ITEM_BY_ID[weaponId]?.weaponId || WEAPONS.insulina?.id || 'insulina';
