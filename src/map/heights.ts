/** Terrain heights around a route, used to plan the camera. Same tiles the map draws. */
import type { Elevation } from '../core/clearance';

export interface Bounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

const SIZE = 512;
const MAX_TILES = 30;

const tileX = (lon: number, z: number) => ((lon + 180) / 360) * 2 ** z;
const tileY = (lat: number, z: number) => {
  const r = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z;
};

async function loadTile(z: number, x: number, y: number): Promise<Float32Array | null> {
  try {
    const response = await fetch(`https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`);
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const ctx = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(bitmap, 0, 0, SIZE, SIZE);
    const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
    return Float32Array.from({ length: SIZE * SIZE }, (_, i) => data[i * 4] * 256 + data[i * 4 + 1] + data[i * 4 + 2] / 256 - 32768);
  } catch {
    return null;
  }
}

async function load(bounds: Bounds, padding: number): Promise<Elevation | null> {
  const dLat = padding / 111320;
  const dLon = dLat / Math.cos((((bounds.south + bounds.north) / 2) * Math.PI) / 180);
  let z = 12;
  let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  for (; z > 6; z--) {
    x0 = Math.floor(tileX(bounds.west - dLon, z));
    x1 = Math.floor(tileX(bounds.east + dLon, z));
    y0 = Math.floor(tileY(bounds.north + dLat, z));
    y1 = Math.floor(tileY(bounds.south - dLat, z));
    if ((x1 - x0 + 1) * (y1 - y0 + 1) <= MAX_TILES) break;
  }
  const tiles = new Map<string, Float32Array>();
  const jobs: Promise<void>[] = [];
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      jobs.push(loadTile(z, x, y).then((t) => void (t && tiles.set(`${x}/${y}`, t))));
    }
  }
  await Promise.all(jobs);
  if (!tiles.size) return null;

  const pixel = (px: number, py: number) => {
    const tile = tiles.get(`${Math.floor(px / SIZE)}/${Math.floor(py / SIZE)}`);
    return tile ? tile[(py % SIZE) * SIZE + (px % SIZE)] : NaN;
  };
  return (lon, lat) => {
    const px = tileX(lon, z) * SIZE - 0.5;
    const py = tileY(lat, z) * SIZE - 0.5;
    const x = Math.floor(px);
    const y = Math.floor(py);
    const fx = px - x;
    const fy = py - y;
    const top = pixel(x, y) * (1 - fx) + pixel(x + 1, y) * fx;
    const bottom = pixel(x, y + 1) * (1 - fx) + pixel(x + 1, y + 1) * fx;
    return top * (1 - fy) + bottom * fy;
  };
}

const cache = new Map<string, Promise<Elevation | null>>();

/** Cached, so an export does not download the same heights again. */
export function loadHeights(bounds: Bounds, padding = 8000): Promise<Elevation | null> {
  const key = [bounds.west, bounds.south, bounds.east, bounds.north, padding].join();
  let pending = cache.get(key);
  if (!pending) {
    pending = load(bounds, padding).then((result) => {
      if (!result) cache.delete(key);
      return result;
    });
    cache.set(key, pending);
  }
  return pending;
}
