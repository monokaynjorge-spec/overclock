import { BODY_ANCHORS, baseBodyType, getStoreItem } from '../data/customItems.js';

const SPRITE_WIDTH = 64;
const SPRITE_HEIGHT = 96;
const imageCache = new Map();
const composedCache = new Map();

function loadImage(src) {
  if (!src) return Promise.reject(new Error('asset_path_missing'));
  if (imageCache.has(src)) return imageCache.get(src);
  const promise = new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`asset_load_failed:${src}`));
    image.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

export function normalizeProfileConfig(config = {}) {
  const gender = config.gender === 'female' ? 'female' : 'male';
  const defaults = gender === 'female'
    ? { baseId: 'base_f_adult', outfitId: 'outfit_f_1', hairId: 'hair_f_1' }
    : { baseId: 'base_m_adult', outfitId: 'outfit_m_1', hairId: 'hair_m_1' };
  return {
    gender,
    baseId: String(config.baseId || defaults.baseId),
    outfitId: String(config.outfitId || defaults.outfitId),
    hairId: String(config.hairId || defaults.hairId),
    weaponId: String(config.weaponId || 'weapon_default'),
  };
}

export async function composeProfileSprite(inputConfig) {
  const config = normalizeProfileConfig(inputConfig);
  const key = [config.gender, config.baseId, config.outfitId, config.hairId].join('|');
  if (composedCache.has(key)) return composedCache.get(key);
  const promise = (async () => {
    const base = getStoreItem(config.baseId);
    const outfit = getStoreItem(config.outfitId);
    const head = getStoreItem(config.hairId);
    if (!base || base.category !== 'bases' || !outfit || outfit.category !== 'outfits' || !head || head.category !== 'hair') {
      throw new Error('profile_config_invalid');
    }
    const bodyType = baseBodyType(config.baseId);
    const anchors = BODY_ANCHORS[bodyType] || BODY_ANCHORS.adult;
    const baseImage = await loadImage(base.asset);
    const outfitPath = outfit.assets?.[config.gender]?.[bodyType] || outfit.assets?.[config.gender] || outfit.assets?.male;
    const outfitImage = await loadImage(outfitPath);
    const headImage = await loadImage(head.assets?.[bodyType] || head.asset);
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_WIDTH;
    canvas.height = SPRITE_HEIGHT;
    const ctx = canvas.getContext('2d', { alpha: true });
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    ctx.drawImage(baseImage, 0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    // As variantes já ocupam a grade 64×96 e foram compostas pixel-a-pixel
    // nas âncoras específicas do biotipo pelo pipeline Pillow.
    ctx.drawImage(outfitImage, 0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    ctx.drawImage(headImage, 0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    return canvas;
  })();
  composedCache.set(key, promise);
  try {
    return await promise;
  } catch (error) {
    composedCache.delete(key);
    throw error;
  }
}

export function paintProfilePreview(canvas, sprite) {
  if (!canvas || !sprite) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
}

export function clearProfileSpriteCache() {
  composedCache.clear();
}
