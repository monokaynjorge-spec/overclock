import { WEAPONS } from './weapons.js';

export const BODY_TYPES = Object.freeze(['young_m', 'adult_m', 'muscular_m', 'old_m', 'young_f', 'adult_f', 'muscular_f', 'old_f']);
export const DEFAULT_BODY_TYPE = 'adult_m';
export const PROFILE_DEFAULTS = Object.freeze({
  profile1: Object.freeze({ bodyType: DEFAULT_BODY_TYPE, outfitId: 'outfit_default', hairId: 'hair_default', accessoryId: 'accessory_none', weaponId: 'insulina' }),
});
export const CUSTOM_OUTFIT_IDS = Object.freeze(['outfit_default', 'outfit_goku', 'outfit_shinigami', 'outfit_cyber']);
export const CUSTOM_HAIR_IDS = Object.freeze(['hair_default', 'hair_goku', 'hair_ichigo', 'hair_visor']);
export const ACCESSORY_IDS = Object.freeze(['accessory_none', 'accessory_visor', 'accessory_goggles']);
export const PRIMARY_WEAPON_IDS = Object.freeze(['insulina', 'cigarros_noia', 'sentada', 'arremesso_aleatorio', 'muito_na_pouca', 'console_log']);
export const DEFAULT_UNLOCKED_ITEMS = Object.freeze(['outfit_default', 'hair_default', 'insulina', ...ACCESSORY_IDS]);
export const ALL_CUSTOM_ITEM_IDS = Object.freeze([...CUSTOM_OUTFIT_IDS, ...CUSTOM_HAIR_IDS, ...ACCESSORY_IDS, ...PRIMARY_WEAPON_IDS]);

const bodyLabel = (bodyType) => ({ young_m: 'Jovem · Masculino', adult_m: 'Adulto · Masculino', muscular_m: 'Musculoso · Masculino', old_m: 'Velho · Masculino', young_f: 'Jovem · Feminino', adult_f: 'Adulto · Feminino', muscular_f: 'Musculoso · Feminino', old_f: 'Velho · Feminino' }[bodyType] || bodyType);
const customAsset = (_kind, id, bodyType) => `/assets/custom/${id}_${bodyType}.png`;
const item = (id, name, category, price, kind) => ({
  id, name, category, price,
  assets: Object.fromEntries(BODY_TYPES.map((bodyType) => [bodyType, customAsset(kind, id, bodyType)])),
  preview: customAsset(kind, id, DEFAULT_BODY_TYPE),
});

export const STORE_ITEMS = Object.freeze([
  ...CUSTOM_OUTFIT_IDS.map((id, index) => item(id, { outfit_default: 'Traje Default', outfit_goku: 'Traje Goku', outfit_shinigami: 'Traje Shinigami', outfit_cyber: 'Traje Cyber' }[id], 'outfits', index === 0 ? 0 : [700, 750, 650][index - 1], 'outfit')),
  ...CUSTOM_HAIR_IDS.map((id, index) => item(id, { hair_default: 'Cabelo Default', hair_goku: 'Cabelo Goku', hair_ichigo: 'Cabelo Ichigo', hair_visor: 'Visor Cyber' }[id], 'hair', index === 0 ? 0 : [160, 180, 220][index - 1], 'hair')),
  ...ACCESSORY_IDS.map((id, index) => ({ id, name: { accessory_none: 'Sem acessório', accessory_visor: 'Óculos visor ciano', accessory_goggles: 'Óculos pixel duplo' }[id], category: 'accessories', price: 0, preview: '' })),
  // Insulina permanece gratuita; Cigarros fica logo abaixo da arma mais cara.
  ...PRIMARY_WEAPON_IDS.map((id, index) => ({ id, name: WEAPONS[id].name, category: 'primary_weapons', price: index === 0 ? 0 : [640, 480, 540, 600, 680][index - 1], preview: WEAPONS[id].iconImage || WEAPONS[id].sprite || '' })),
]);
export const STORE_CATEGORIES = Object.freeze([{ id: 'outfits', label: 'Roupas & Trajes' }, { id: 'hair', label: 'Cabelos & Visores' }, { id: 'accessories', label: 'Acessórios' }, { id: 'primary_weapons', label: 'Armas Principais' }]);
export const STORE_ITEM_BY_ID = Object.freeze(Object.fromEntries(STORE_ITEMS.map((entry) => [entry.id, entry])));
export const STORE_ITEM_IDS = Object.freeze(new Set(STORE_ITEMS.map((entry) => entry.id)));
export const getStoreItem = (id) => STORE_ITEM_BY_ID[String(id || '')] || null;
export const storeItemsFor = (category) => STORE_ITEMS.filter((entry) => entry.category === category);
export const bodyTypeLabel = bodyLabel;
export const weaponForProfile = (weaponId) => PRIMARY_WEAPON_IDS.includes(String(weaponId || '')) ? String(weaponId) : 'insulina';
