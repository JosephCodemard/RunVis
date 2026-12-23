/**
 * Terrain tiles with a fallback. Mapterhorn covers the world up to zoom 12 and only some regions beyond,
 * so a missing detailed tile is rebuilt from its zoom-12 ancestor instead of leaving a hole.
 */
import { addProtocol } from 'maplibre-gl';

const HOST = 'https://tiles.mapterhorn.com';
export const WORLD_ZOOM = 12;
export const DEM_TILES = 'dem://{z}/{x}/{y}';

/**
 * Bilinearly enlarge one quadrant-of-a-quadrant of a terrarium-encoded tile. The heights are decoded first:
 * blending the raw colour channels would produce spikes.
 */
export function upsample(rgba: Uint8ClampedArray, size: number, scale: number, col: number, row: number) {
  const height = (x: number, y: number) => {
    const i = (y * size + x) * 4;
    return rgba[i] * 256 + rgba[i + 1] + rgba[i + 2] / 256 - 32768;
  };
  const out = new Uint8ClampedArray(rgba.length);
  const clampIndex = (v: number) => Math.min(size - 1, Math.max(0, v));
  for (let y = 0; y < size; y++) {
    const sy = clampIndex((row * size + y + 0.5) / scale - 0.5);
    const y0 = Math.floor(sy);
    const y1 = clampIndex(y0 + 1);
    for (let x = 0; x < size; x++) {
      const sx = clampIndex((col * size + x + 0.5) / scale - 0.5);
      const x0 = Math.floor(sx);
      const x1 = clampIndex(x0 + 1);
      const top = height(x0, y0) + (height(x1, y0) - height(x0, y0)) * (sx - x0);
      const bottom = height(x0, y1) + (height(x1, y1) - height(x0, y1)) * (sx - x0);
      const v = top + (bottom - top) * (sy - y0) + 32768;
      const i = (y * size + x) * 4;
      out[i] = Math.floor(v / 256);
      out[i + 1] = Math.floor(v % 256);
      out[i + 2] = Math.floor((v % 1) * 256);
      out[i + 3] = 255;
    }
  }
  return out;
}

async function fromAncestor(z: number, x: number, y: number, signal: AbortSignal): Promise<ArrayBuffer> {
  const scale = 2 ** (z - WORLD_ZOOM);
  const response = await fetch(`${HOST}/${WORLD_ZOOM}/${Math.floor(x / scale)}/${Math.floor(y / scale)}.webp`, { signal });
  if (!response.ok) throw new Error(`Terrain tile unavailable (${response.status})`);
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const size = bitmap.width;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  const image = ctx.getImageData(0, 0, size, size);
  image.data.set(upsample(image.data, size, scale, x % scale, y % scale));
  ctx.putImageData(image, 0, 0);
  return (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer();
}

export function registerTerrainProtocol() {
  addProtocol('dem', async ({ url }, abort) => {
    const [z, x, y] = url.replace('dem://', '').split('/').map(Number);
    const response = await fetch(`${HOST}/${z}/${x}/${y}.webp`, { signal: abort.signal });
    if (response.ok) return { data: await response.arrayBuffer() };
    if (z <= WORLD_ZOOM) throw new Error(`Terrain tile unavailable (${response.status})`);
    return { data: await fromAncestor(z, x, y, abort.signal) };
  });
}
