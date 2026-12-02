export function pixelIconImage(path) {
  if (!path) return '';
  return `<img class="pixel-icon" src="${path}" alt="" width="64" height="64" decoding="async" loading="eager" style="object-fit:contain;aspect-ratio:1 / 1;flex-shrink:0;image-rendering:pixelated">`;
}
