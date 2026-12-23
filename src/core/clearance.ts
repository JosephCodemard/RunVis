/**
 * Keeps the camera out of the hills. The whole camera path is planned before playback from terrain heights,
 * so it is smooth, repeatable and identical in the exported video.
 */
import { clamp, lerp, lerpAngle } from './geo';
import { indexAt, type Track } from './track';

/** Terrain height in metres, or NaN where unknown. */
export type Elevation = (lon: number, lat: number) => number;

export interface Terrain {
  elevation: Elevation;
  exaggeration: number;
}

const RAD = Math.PI / 180;
const SAMPLES = 32;
/** Height the sight line must keep above ground, as a share of the distance along it. */
const MARGIN = 0.08;

/** True if nothing blocks the line from a camera `range` metres away down to the target. */
export function isClear(terrain: Terrain, lon: number, lat: number, bearing: number, pitch: number, range: number): boolean {
  const ground = terrain.elevation(lon, lat);
  if (Number.isNaN(ground)) return true;
  const horizontal = range * Math.sin(pitch * RAD);
  const vertical = range * Math.cos(pitch * RAD);
  // The camera sits behind the target, opposite to the way it faces.
  const east = -Math.sin(bearing * RAD) / (111320 * Math.cos(lat * RAD));
  const north = -Math.cos(bearing * RAD) / 111320;
  for (let k = 1; k <= SAMPLES; k++) {
    const f = k / SAMPLES;
    const height = terrain.elevation(lon + east * horizontal * f, lat + north * horizontal * f);
    if ((height - ground) * terrain.exaggeration + f * range * MARGIN > f * vertical) return false;
  }
  return true;
}

/** The pitch closest to `wanted` with a clear view. Looking straight down (0) is always clear. */
export function clearPitch(terrain: Terrain, lon: number, lat: number, bearing: number, wanted: number, range: number): number {
  if (isClear(terrain, lon, lat, bearing, wanted, range)) return wanted;
  let lo = 0;
  let hi = wanted;
  for (let i = 0; i < 9; i++) {
    const mid = (lo + hi) / 2;
    if (isClear(terrain, lon, lat, bearing, mid, range)) lo = mid;
    else hi = mid;
  }
  return lo;
}

const filter = (values: number[], radius: number, combine: (window: number[]) => number) =>
  values.map((_, i) => combine(values.slice(Math.max(0, i - radius), i + radius + 1)));
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

export interface Shot {
  step: number;
  bearing: number[];
  pitch: number[];
}

export interface ShotOptions {
  heading: (dist: number) => number;
  tilt: number;
  range: number;
  /** Also swing the camera round to find an open view, not just tip it down. */
  smart: boolean;
}

const OFFSETS = [-120, -90, -60, -30, 0, 30, 60, 90, 120];

/** Best sequence of swing angles: open views preferred, sudden swings penalised (dynamic programming). */
function chooseOffsets(cost: number[][]): number[] {
  let total = cost[0].slice();
  const from = cost.map(() => new Array<number>(OFFSETS.length).fill(0));
  for (let i = 1; i < cost.length; i++) {
    total = OFFSETS.map((offset, k) => {
      let best = Infinity;
      for (let j = Math.max(0, k - 1); j <= Math.min(OFFSETS.length - 1, k + 1); j++) {
        const value = total[j] + Math.abs(offset - OFFSETS[j]) / 10;
        if (value < best) {
          best = value;
          from[i][k] = j;
        }
      }
      return best + cost[i][k];
    });
  }
  let k = total.indexOf(Math.min(...total));
  const out = new Array<number>(cost.length);
  for (let i = cost.length - 1; i >= 0; i--) {
    out[i] = OFFSETS[k];
    k = from[i][k];
  }
  return out;
}

export function planShot(track: Track, terrain: Terrain | null, options: ShotOptions): Shot {
  const { heading, tilt, range, smart } = options;
  const step = Math.max(20, track.totalDist / 1200);
  const count = Math.floor(track.totalDist / step) + 1;
  const places = Array.from({ length: count }, (_, k) => {
    const dist = k * step;
    const i = Math.min(indexAt(track.dist, dist), track.n - 2);
    const span = track.dist[i + 1] - track.dist[i];
    const f = span > 0 ? clamp((dist - track.dist[i]) / span, 0, 1) : 0;
    return { dist, lon: lerp(track.lon[i], track.lon[i + 1], f), lat: lerp(track.lat[i], track.lat[i + 1], f) };
  });
  const radius = Math.max(1, Math.round(160 / step));

  let offsets = new Array<number>(count).fill(0);
  if (smart) {
    // A slow, gentle pan even where the ground is flat.
    const drift = places.map((p) => 25 * Math.sin((p.dist / 1500) * 2 * Math.PI));
    if (terrain) {
      const cost = places.map((p, i) =>
        OFFSETS.map((offset) => {
          const pitch = clearPitch(terrain, p.lon, p.lat, heading(p.dist) + offset, tilt, range);
          return (tilt - pitch) / 4 + Math.abs(offset - drift[i]) / 60;
        }),
      );
      offsets = filter(chooseOffsets(cost), radius * 2, mean);
    } else offsets = drift;
  }

  const bearing = places.map((p, i) => (heading(p.dist) + offsets[i] + 360) % 360);
  const raw = places.map((p, i) => (terrain ? clearPitch(terrain, p.lon, p.lat, bearing[i], tilt, range) : tilt));
  // Smallest nearby value, then averaged: smooth, and never above what was clear at that spot.
  const pitch = filter(filter(raw, radius, (w) => Math.min(...w)), radius, mean);
  return { step, bearing, pitch };
}

export function shotAt(shot: Shot, dist: number): { bearing: number; pitch: number } {
  const last = shot.pitch.length - 1;
  const s = clamp(dist / shot.step, 0, last);
  const i = Math.floor(s);
  const j = Math.min(i + 1, last);
  return { bearing: lerpAngle(shot.bearing[i], shot.bearing[j], s - i), pitch: lerp(shot.pitch[i], shot.pitch[j], s - i) };
}
