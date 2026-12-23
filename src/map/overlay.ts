import type { Map as MapLibre } from 'maplibre-gl';
import { formatDistance, formatPace, formatTime, type Units } from '../core/format';
import { clamp } from '../core/geo';
import { reading, series } from '../core/series';
import type { Sample, Track } from '../core/track';
import type { Metric } from '../core/types';

export interface OverlayInput {
  map: MapLibre;
  track: Track;
  points: number[];
  colors: string[];
  sample: Sample;
  width: number;
  height: number;
  exaggeration: number;
  stats: boolean;
  units: Units;
  graph: Metric[];
  /** Fraction of the run completed, 0 to 1. */
  progress: number;
  caption: string;
  credit: string;
}

type XY = { x: number; y: number } | null;

/** Projects lng/lat to screen pixels, returning null for anything behind the camera. */
function projector({ map, width, height, sample, exaggeration }: OverlayInput) {
  const centre = map.getCenter();
  const pitch = (map.getPitch() * Math.PI) / 180;
  const bearing = (map.getBearing() * Math.PI) / 180;
  const kx = 111320 * Math.cos((centre.lat * Math.PI) / 180);
  const mpp = (40075016.7 * Math.cos((centre.lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom());
  const camera = (0.5 / Math.tan((36.87 * Math.PI) / 360)) * height * mpp;
  return (lon: number, lat: number, ele: number): XY => {
    const forward = (lon - centre.lng) * kx * Math.sin(bearing) + (lat - centre.lat) * 111320 * Math.cos(bearing);
    const depth =
      (forward + camera * Math.sin(pitch)) * Math.sin(pitch) +
      (camera * Math.cos(pitch) - (ele - sample.ele) * exaggeration) * Math.cos(pitch);
    if (depth < camera * 0.2) return null;
    const p = map.project([lon, lat]);
    const margin = Math.max(width, height);
    if (p.x < -margin || p.x > width + margin || p.y < -margin || p.y > height + margin) return null;
    return p;
  };
}

function stroke(ctx: CanvasRenderingContext2D, line: XY[], colorAt: (i: number) => string, width: number) {
  ctx.lineWidth = width;
  let open = false;
  let color = '';
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    if (!a || !b) continue;
    const next = colorAt(i);
    if (!open || next !== color || !line[i - 2]) {
      if (open) ctx.stroke();
      color = next;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      open = true;
    }
    ctx.lineTo(b.x, b.y);
  }
  if (open) ctx.stroke();
}

export function drawOverlay(ctx: CanvasRenderingContext2D, input: OverlayInput) {
  const { track, points, colors, sample, width, height } = input;
  const project = projector(input);
  const k = clamp(Math.min(width, height) / 700, 0.55, 1.5);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const route = points.map((i) => project(track.lon[i], track.lat[i], track.ele[i]));
  stroke(ctx, route, () => 'rgba(20,24,32,0.28)', 3 * k);

  const head = project(sample.lon, sample.lat, sample.ele);
  const done = points.filter((i) => i <= sample.i);
  const tail = route.slice(0, done.length);
  tail.push(head);
  stroke(ctx, tail, () => 'rgba(255,255,255,0.95)', 9 * k);
  stroke(ctx, tail, (j) => colors[done[Math.min(j, done.length - 1)]], 5.5 * k);

  if (head) {
    const color = colors[sample.i];
    const disc = (radius: number, fill: string) => {
      ctx.beginPath();
      ctx.arc(head.x, head.y, radius * k, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    ctx.save();
    ctx.globalAlpha = 0.25;
    disc(21, color);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 8 * k;
    disc(10.5, '#ffffff');
    ctx.restore();
    disc(7, color);
  }

  if (input.stats) drawStats(ctx, input, k);
  if (input.caption) drawCaption(ctx, input, k);
  const creditHeight = drawCredit(ctx, input, k);
  if (input.graph.length) drawGraph(ctx, input, k, height - creditHeight - 10 * k);
}

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, alpha: number) {
  ctx.fillStyle = `rgba(14,16,19,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

/** Place and weather, under the stats. */
function drawCaption(ctx: CanvasRenderingContext2D, { caption, stats, width }: OverlayInput, k: number) {
  const size = 13 * Math.max(k, 0.8);
  const y = stats ? 82 * k : 16 * k;
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const max = width - 32 * k - 24 * k;
  const w = Math.min(ctx.measureText(caption).width, max);
  panel(ctx, 16 * k, y, w + 24 * k, size * 2.2, size * 1.1, 0.65);
  ctx.fillStyle = '#fff';
  ctx.fillText(caption, 28 * k, y + size * 1.15, max);
}

const SERIES_COLORS = ['#ff8a5c', '#59d0ff'];

function drawGraph(ctx: CanvasRenderingContext2D, input: OverlayInput, k: number, bottom: number) {
  const { track, graph, sample, units, width, height, progress } = input;
  const w = Math.min(width - 32 * k, 900 * k);
  const h = Math.min(104 * k, height * 0.2);
  const x = (width - w) / 2;
  const y = bottom - h;
  panel(ctx, x, y, w, h, 14 * k, 0.55);

  const pad = 12 * k;
  const size = 11 * Math.max(k, 0.85);
  const plot = { x: x + pad, y: y + pad + size + 6 * k, w: w - 2 * pad, h: h - 2 * pad - size - 6 * k };
  const column = plot.w / graph.length;
  graph.forEach((metric, n) => {
    const color = SERIES_COLORS[n];
    ctx.fillStyle = color;
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const label = { pace: 'PACE', hr: 'HEART RATE', elevation: 'ELEVATION', gradient: 'GRADIENT' }[metric];
    ctx.fillText(`${label}  ${reading(sample, metric, units)}`, plot.x + column * n, y + pad, column - 8 * k);

    const values = series(track, metric);
    const trace = () => {
      ctx.beginPath();
      values.forEach((v, i) => {
        const px = plot.x + (i / (values.length - 1)) * plot.w;
        const py = plot.y + (1 - v) * plot.h;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      });
    };
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * k;
    ctx.save();
    ctx.globalAlpha = 0.3;
    trace();
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x - 2, plot.y - 4, plot.w * progress + 2, plot.h + 8);
    ctx.clip();
    trace();
    ctx.stroke();
    ctx.restore();
  });
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(plot.x + plot.w * progress - 0.75, plot.y - 2, 1.5, plot.h + 4);
}

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function drawStats(ctx: CanvasRenderingContext2D, { track, sample, units, width }: OverlayInput, k: number) {
  const items: [string, string][] = [['DISTANCE', `${formatDistance(sample.dist, units)} ${units}`]];
  if (track.hasTime) {
    items.push(['TIME', formatTime(sample.time)]);
    items.push([`PACE /${units}`, formatPace(sample.speed, units)]);
  }
  if (sample.hr !== null) items.push(['HEART RATE', `${Math.round(sample.hr)}`]);

  const column = Math.min(112 * k, (width - 56 * k) / items.length);
  const size = Math.min(22 * k, column / 5);
  const box = { x: 16 * k, y: 16 * k, w: column * items.length + 24 * k, h: 58 * k };
  ctx.fillStyle = 'rgba(14,16,19,0.74)';
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 14 * k);
  ctx.fill();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  items.forEach(([label, value], n) => {
    const x = box.x + 14 * k + column * n;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = `600 ${size * 0.48}px ${FONT}`;
    ctx.fillText(label, x, box.y + 21 * k);
    ctx.fillStyle = '#fff';
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.fillText(value, x, box.y + 45 * k);
  });
}

/** Credits are a licence condition, so they wrap rather than clip. */
function drawCredit(ctx: CanvasRenderingContext2D, { credit, width, height }: OverlayInput, k: number): number {
  const size = 10 * Math.max(k, 0.85);
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.fillStyle = 'rgba(20,24,32,0.85)';
  const lines: string[] = [];
  for (const part of credit.split(' · ')) {
    const last = lines[lines.length - 1];
    if (last && ctx.measureText(`${last} · ${part}`).width <= width - 24) lines[lines.length - 1] = `${last} · ${part}`;
    else lines.push(part);
  }
  lines.forEach((line, n) => {
    const y = height - 6 - (lines.length - 1 - n) * size * 1.35;
    ctx.strokeText(line, width - 8, y, width - 16);
    ctx.fillText(line, width - 8, y, width - 16);
  });
  return 6 + lines.length * size * 1.35;
}
