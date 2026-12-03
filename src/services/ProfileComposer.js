import { DEFAULT_BODY_TYPE, getStoreItem } from '../data/customItems.js';

const SPRITE_WIDTH = 128;
const SPRITE_HEIGHT = 256;
const imageCache = new Map();
const composedCache = new Map();

function loadImage(src) {
  if (!src) return Promise.reject(new Error('asset_path_missing'));
  if (imageCache.has(src)) return imageCache.get(src);
  const promise = new Promise((resolve, reject) => {
    const image = new Image(); image.decoding = 'async'; image.onload = () => resolve(image); image.onerror = () => reject(new Error(`asset_load_failed:${src}`)); image.src = src;
  });
  imageCache.set(src, promise); return promise;
}

export function normalizeProfileConfig(config = {}) {
  return {
    bodyType: String(config.bodyType || DEFAULT_BODY_TYPE),
    outfitId: String(config.outfitId || 'outfit_default'),
    hairId: String(config.hairId || 'hair_default'),
    weaponId: String(config.weaponId || 'weapon_default'),
  };
}

export async function composeProfileSprite(inputConfig) {
  const config = normalizeProfileConfig(inputConfig);
  const key = [config.bodyType, config.outfitId, config.hairId].join('|');
  if (composedCache.has(key)) return composedCache.get(key);
  const promise = (async () => {
    const outfit = getStoreItem(config.outfitId), hair = getStoreItem(config.hairId);
    if (!outfit || outfit.category !== 'outfits' || !hair || hair.category !== 'hair') throw new Error('profile_config_invalid');
    const [outfitImage, hairImage] = await Promise.all([loadImage(outfit.assets[config.bodyType]), loadImage(hair.assets[config.bodyType])]);
    const canvas = document.createElement('canvas'); canvas.width = SPRITE_WIDTH; canvas.height = SPRITE_HEIGHT;
    const ctx = canvas.getContext('2d', { alpha: true }); ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    ctx.drawImage(outfitImage, 0, 0, SPRITE_WIDTH, SPRITE_HEIGHT); ctx.drawImage(hairImage, 0, 0, SPRITE_WIDTH, SPRITE_HEIGHT);
    return canvas;
  })();
  composedCache.set(key, promise);
  try { return await promise; } catch (error) { composedCache.delete(key); throw error; }
}

export function paintProfilePreview(canvas, sprite) { if (!canvas || !sprite) return; const ctx = canvas.getContext('2d', { alpha: true }); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.imageSmoothingEnabled = false; ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height); }
export function clearProfileSpriteCache() { composedCache.clear(); }
