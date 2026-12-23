import { bearing, clamp, lerp, lerpAngle, smoothstep } from './geo';
import { indexAt, type Track } from './track';

export type CameraMode = 'follow' | 'cinematic' | 'orbit' | 'overhead';

export interface CameraSettings {
  mode: CameraMode;
  /** 0 = close, 1 = far. */
  distance: number;
  /** Pitch in degrees: 0 looks straight down. */
  tilt: number;
}

export interface Camera {
  lon: number;
  lat: number;
  zoom: number;
  pitch: number;
  bearing: number;
}

const STEP = 10; // metres between heading samples

/** Smoothed direction of travel every STEP metres, so the camera never snaps round corners. */
export function headings(track: Track, lookahead: number, smoothing: number): Float64Array {
  const count = Math.floor(track.totalDist / STEP) + 1;
  const pos = (d: number): [number, number] => {
    const x = clamp(d, 0, track.totalDist);
    const i = Math.min(indexAt(track.dist, x), track.n - 2);
    const span = track.dist[i + 1] - track.dist[i];
    const f = span > 0 ? (x - track.dist[i]) / span : 0;
    return [lerp(track.lon[i], track.lon[i + 1], f), lerp(track.lat[i], track.lat[i + 1], f)];
  };
  // Average unit vectors rather than angles.
  const sx = new Float64Array(count + 1);
  const sy = new Float64Array(count + 1);
  for (let k = 0; k < count; k++) {
    const d = k * STEP;
    const start = Math.min(d - lookahead / 3, track.totalDist - lookahead);
    const a = pos(start);
    const b = pos(Math.max(d + lookahead, lookahead));
    const rad = (bearing(a[0], a[1], b[0], b[1]) * Math.PI) / 180;
    sx[k + 1] = sx[k] + Math.sin(rad);
    sy[k + 1] = sy[k] + Math.cos(rad);
  }
  const r = Math.round(smoothing / STEP);
  return Float64Array.from({ length: count }, (_, k) => {
    const lo = Math.max(0, k - r);
    const hi = Math.min(count, k + r + 1);
    return ((Math.atan2(sx[hi] - sx[lo], sy[hi] - sy[lo]) * 180) / Math.PI + 360) % 360;
  });
}

export function headingAt(h: Float64Array, dist: number): number {
  const s = clamp(dist / STEP, 0, h.length - 1);
  const i = Math.floor(s);
  return lerpAngle(h[i], h[Math.min(i + 1, h.length - 1)], s - i);
}

export interface Timeline {
  /** Seconds of video in total. */
  total: number;
  /** Seconds spent flying in from the overview, and holding it at the end. */
  intro: number;
  outro: number;
  /** Moving time of the run shown at video second v. */
  runTime(v: number): number;
  /** 0 = overview of the whole route, 1 = tracking the runner. */
  blend(v: number): number;
}

/** `length` is the whole video, so a 15 s setting exports exactly 15 s. */
export function timeline(runSeconds: number, length: number): Timeline {
  const intro = Math.min(2.5, length * 0.15);
  const outro = Math.min(3.5, length * 0.2);
  const running = length - intro - outro;
  return {
    total: length,
    intro,
    outro,
    runTime: (v) => clamp((v - intro) / running, 0, 1) * runSeconds,
    blend: (v) => {
      if (v < intro) return smoothstep(v / intro);
      const after = v - intro - running;
      return after > 0 ? 1 - smoothstep(after / (outro * 0.7)) : 1;
    },
  };
}

export function mixCamera(a: Camera, b: Camera, t: number): Camera {
  return {
    lon: lerp(a.lon, b.lon, t),
    lat: lerp(a.lat, b.lat, t),
    zoom: lerp(a.zoom, b.zoom, t),
    pitch: lerp(a.pitch, b.pitch, t),
    bearing: lerpAngle(a.bearing, b.bearing, t),
  };
}

/** Zoom level for a stage whose shorter side is `short` CSS pixels. */
export const trackingZoom = (distance: number, short: number) =>
  lerp(17, 13.2, clamp(distance, 0, 1)) + Math.log2(Math.max(short, 100) / 700);
