import { clamp, lerp } from './geo';
import type { Track } from './track';
import type { Metric } from './types';

export const METRIC_LABEL: Record<Metric, string> = {
  pace: 'Pace',
  hr: 'Heart rate',
  elevation: 'Elevation',
  gradient: 'Gradient',
};

/** Low-to-high ramp: blue, teal, yellow, orange, red. */
const STOPS: [number, number, number][] = [
  [56, 132, 255],
  [30, 200, 170],
  [255, 210, 63],
  [255, 122, 47],
  [232, 46, 72],
];
export const NEUTRAL = '#ff6a3d';

export function ramp(x: number): string {
  const s = clamp(x, 0, 1) * (STOPS.length - 1);
  const i = Math.min(Math.floor(s), STOPS.length - 2);
  const [r, g, b] = [0, 1, 2].map((c) => Math.round(lerp(STOPS[i][c], STOPS[i + 1][c], s - i)));
  return `rgb(${r},${g},${b})`;
}

export const RAMP_CSS = `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map(ramp).join(', ')})`;

function values(track: Track, metric: Metric): Float64Array | null {
  if (metric === 'pace') return track.hasTime ? track.speed : null;
  if (metric === 'hr') return track.hr;
  if (!track.hasEle) return null;
  return metric === 'elevation' ? track.ele : track.grade;
}

export interface Scale {
  lo: number;
  hi: number;
  colors: string[];
}

/** One colour per track point, scaled between the 5th and 95th percentile. */
export function colorScale(track: Track, metric: Metric): Scale {
  const v = values(track, metric);
  if (!v) return { lo: 0, hi: 0, colors: new Array(track.n).fill(NEUTRAL) };
  const sorted = Float64Array.from(v).sort();
  const q = (p: number) => sorted[Math.round(p * (sorted.length - 1))];
  let lo = q(0.05);
  let hi = q(0.95);
  if (metric === 'gradient') {
    hi = Math.max(0.04, Math.abs(lo), Math.abs(hi));
    lo = -hi;
  }
  const span = hi - lo;
  // Quantised so consecutive segments can be drawn as one path.
  const colors = Array.from(v, (x) => ramp(span > 1e-6 ? Math.round(((x - lo) / span) * 40) / 40 : 0.5));
  return { lo, hi, colors };
}
