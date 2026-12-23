import { clamp, distance, lerp } from './geo';
import type { Metric, RawActivity, RawPoint } from './types';

export interface Track {
  name: string;
  n: number;
  lon: Float64Array;
  lat: Float64Array;
  /** Smoothed elevation in metres (zeros when the file has none). */
  ele: Float64Array;
  /** Cumulative distance in metres. */
  dist: Float64Array;
  /** Moving time in seconds: recording pauses are removed. */
  t: Float64Array;
  /** Smoothed speed in m/s. */
  speed: Float64Array;
  /** Smoothed gradient, rise over run. */
  grade: Float64Array;
  hr: Float64Array | null;
  hasTime: boolean;
  hasEle: boolean;
  totalDist: number;
  totalTime: number;
  elevGain: number;
  date: number | null;
}

/** Assumed speed for files without timestamps (5:30 /km). */
const DEFAULT_SPEED = 1000 / 330;
const MAX_SPEED = 15;

/** Drop GPS jumps and duplicate timestamps. */
export function clean(points: RawPoint[]): RawPoint[] {
  const out: RawPoint[] = [];
  let rejected = 0;
  for (const p of points) {
    if (Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180 || (p.lat === 0 && p.lon === 0)) continue;
    const prev = out[out.length - 1];
    if (prev && p.time !== undefined && prev.time !== undefined) {
      const dt = (p.time - prev.time) / 1000;
      if (dt <= 0) continue;
      const d = distance(prev.lon, prev.lat, p.lon, p.lat);
      // Give up rejecting after a few points: the earlier fix was probably the bad one.
      if (d > 30 && d / dt > MAX_SPEED && rejected < 5) {
        rejected++;
        continue;
      }
    }
    rejected = 0;
    out.push(p);
  }
  return out;
}

/** Remove the first and last `metres` of the route (hides home addresses). */
export function trimEnds(points: RawPoint[], metres: number): RawPoint[] {
  if (metres <= 0 || points.length < 3) return points;
  const d = [0];
  for (let i = 1; i < points.length; i++) {
    d.push(d[i - 1] + distance(points[i - 1].lon, points[i - 1].lat, points[i].lon, points[i].lat));
  }
  const total = d[d.length - 1];
  // Always keep at least 200 m, so trimming cannot empty a short route.
  const cut = Math.max(0, Math.min(metres, (total - 200) / 2));
  const out = points.filter((_, i) => d[i] >= cut && d[i] <= total - cut);
  return out.length >= 2 ? out : points;
}

/** Centred moving average over a window measured along a monotonic axis. */
function smooth(values: ArrayLike<number>, axis: ArrayLike<number>, radius: number): Float64Array {
  const n = values.length;
  const sum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + values[i];
  const out = new Float64Array(n);
  let lo = 0;
  let hi = 0;
  for (let i = 0; i < n; i++) {
    while (axis[i] - axis[lo] > radius) lo++;
    if (hi < i) hi = i;
    while (hi + 1 < n && axis[hi + 1] - axis[i] <= radius) hi++;
    out[i] = (sum[hi + 1] - sum[lo]) / (hi - lo + 1);
  }
  return out;
}

/** Fill gaps by linear interpolation; returns null if nothing is known. */
function fill(values: (number | undefined)[]): Float64Array | null {
  const known = values.flatMap((v, i) => (v === undefined ? [] : [i]));
  if (!known.length) return null;
  const out = new Float64Array(values.length);
  let k = 0;
  for (let i = 0; i < values.length; i++) {
    while (k + 1 < known.length && known[k + 1] <= i) k++;
    const a = known[k];
    const b = known[Math.min(k + 1, known.length - 1)];
    const f = b > a ? clamp((i - a) / (b - a), 0, 1) : 0;
    out[i] = lerp(values[a]!, values[b]!, f);
  }
  return out;
}

export function buildTrack(activity: RawActivity, trim = 0): Track {
  const pts = trimEnds(clean(activity.points), trim);
  const n = pts.length;
  if (n < 2) throw new Error('Not enough usable GPS points in this file.');

  const lon = Float64Array.from(pts, (p) => p.lon);
  const lat = Float64Array.from(pts, (p) => p.lat);
  const hasTime = pts.every((p) => p.time !== undefined);
  const dist = new Float64Array(n);
  const t = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const d = distance(lon[i - 1], lat[i - 1], lon[i], lat[i]);
    dist[i] = dist[i - 1] + d;
    let dt = d / DEFAULT_SPEED;
    if (hasTime) {
      dt = (pts[i].time! - pts[i - 1].time!) / 1000;
      // A long gap with little movement is a pause: play through it in about a second.
      if (dt > 10 && d / dt < 0.5) dt = Math.min(dt, 1);
    }
    t[i] = t[i - 1] + dt;
  }
  const totalDist = dist[n - 1];
  const totalTime = t[n - 1];
  if (totalDist < 10 || totalTime <= 0) throw new Error('This activity does not move far enough to animate.');

  const rawEle = fill(pts.map((p) => p.ele));
  const ele = rawEle ? smooth(rawEle, dist, 25) : new Float64Array(n);

  // Speed from distance covered in a window of roughly +/- 10 seconds.
  const speed = new Float64Array(n);
  for (let i = 0, a = 0, b = 0; i < n; i++) {
    while (a < i && t[i] - t[a] > 10) a++;
    while (b < n - 1 && t[b] - t[i] < 10) b++;
    speed[i] = t[b] > t[a] ? (dist[b] - dist[a]) / (t[b] - t[a]) : 0;
  }

  const grade = new Float64Array(n);
  for (let i = 0, a = 0, b = 0; i < n; i++) {
    while (a < i && dist[i] - dist[a] > 40) a++;
    while (b < n - 1 && dist[b] - dist[i] < 40) b++;
    const run = dist[b] - dist[a];
    grade[i] = run > 5 ? clamp((ele[b] - ele[a]) / run, -0.5, 0.5) : 0;
  }

  let elevGain = 0;
  let anchor = ele[0];
  for (let i = 1; i < n; i++) {
    if (ele[i] - anchor > 3) {
      elevGain += ele[i] - anchor;
      anchor = ele[i];
    } else if (anchor - ele[i] > 3) anchor = ele[i];
  }

  const hr = fill(pts.map((p) => (p.hr && p.hr > 20 ? p.hr : undefined)));

  return {
    name: activity.name,
    n,
    lon,
    lat,
    ele,
    dist,
    t,
    speed,
    grade,
    hr,
    hasTime,
    hasEle: rawEle !== null,
    totalDist,
    totalTime,
    elevGain,
    date: pts[0].time ?? null,
  };
}

/** Index of the last element <= v in a sorted array. */
export function indexAt(sorted: Float64Array, v: number): number {
  let lo = 0;
  let hi = sorted.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (sorted[mid] <= v) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export interface Sample {
  i: number;
  f: number;
  lon: number;
  lat: number;
  ele: number;
  dist: number;
  time: number;
  speed: number;
  grade: number;
  hr: number | null;
}

/** The runner's state at a given moving time (seconds). */
export function sampleAt(track: Track, time: number): Sample {
  const tt = clamp(time, 0, track.totalTime);
  const i = Math.min(indexAt(track.t, tt), track.n - 2);
  const span = track.t[i + 1] - track.t[i];
  const f = span > 0 ? clamp((tt - track.t[i]) / span, 0, 1) : 0;
  const at = (a: Float64Array) => lerp(a[i], a[i + 1], f);
  return {
    i,
    f,
    lon: at(track.lon),
    lat: at(track.lat),
    ele: at(track.ele),
    dist: at(track.dist),
    time: tt,
    speed: at(track.speed),
    grade: at(track.grade),
    hr: track.hr ? at(track.hr) : null,
  };
}

export function availableMetrics(track: Track): Metric[] {
  const out: Metric[] = [];
  if (track.hasTime) out.push('pace');
  if (track.hr) out.push('hr');
  if (track.hasEle) out.push('elevation', 'gradient');
  return out;
}
