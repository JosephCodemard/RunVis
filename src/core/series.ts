/** Data for the graph drawn over the video. */
import { formatPace, type Units } from './format';
import { sampleAt, type Sample, type Track } from './track';
import type { Metric } from './types';

const POINTS = 240;
/** Smallest vertical range, so noise does not fill the graph. */
const MIN_SPAN: Record<Metric, number> = { pace: 0.6, hr: 20, elevation: 25, gradient: 0.08 };

const value = (s: Sample, metric: Metric) =>
  metric === 'pace' ? s.speed : metric === 'hr' ? (s.hr ?? 0) : metric === 'elevation' ? s.ele : s.grade;

const cache = new WeakMap<Track, Map<Metric, number[]>>();

/** Values from 0 to 1 (higher is faster, harder or steeper), evenly spaced in time. */
export function series(track: Track, metric: Metric): number[] {
  let byMetric = cache.get(track);
  if (!byMetric) cache.set(track, (byMetric = new Map()));
  let out = byMetric.get(metric);
  if (!out) {
    const raw = Array.from({ length: POINTS }, (_, k) => value(sampleAt(track, (k / (POINTS - 1)) * track.totalTime), metric));
    const sorted = [...raw].sort((a, b) => a - b);
    // Ignore the extreme 2% so one stop does not flatten everything else.
    const lo = sorted[Math.floor(POINTS * 0.02)];
    const hi = sorted[Math.ceil(POINTS * 0.98) - 1];
    const span = Math.max(hi - lo, MIN_SPAN[metric]);
    const base = (lo + hi - span) / 2;
    out = raw.map((v) => Math.min(1, Math.max(0, (v - base) / span)));
    byMetric.set(metric, out);
  }
  return out;
}

export function reading(sample: Sample, metric: Metric, units: Units): string {
  if (metric === 'pace') return `${formatPace(sample.speed, units)} /${units}`;
  if (metric === 'hr') return `${Math.round(sample.hr ?? 0)} bpm`;
  if (metric === 'gradient') return `${Math.round(sample.grade * 100)}%`;
  return units === 'km' ? `${Math.round(sample.ele)} m` : `${Math.round(sample.ele * 3.28084)} ft`;
}
