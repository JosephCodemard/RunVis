import FitParser from 'fit-file-parser';
import type { RawActivity, RawPoint } from './types';

export const ACCEPTED = '.gpx,.tcx,.fit';

const num = (v: unknown): number | undefined => {
  if (v === null || v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

const time = (v: unknown): number | undefined => {
  if (!v) return undefined;
  const t = v instanceof Date ? v.getTime() : Date.parse(String(v));
  return Number.isFinite(t) ? t : undefined;
};

/** All descendants with a given local name, ignoring XML namespaces. */
const all = (el: Element | Document, name: string) => Array.from(el.getElementsByTagNameNS('*', name));
const first = (el: Element | Document, name: string) => el.getElementsByTagNameNS('*', name)[0];
const text = (el: Element | Document, name: string) => first(el, name)?.textContent?.trim();

function xml(source: string): Document {
  const doc = new DOMParser().parseFromString(source.replace(/^\uFEFF/, '').trimStart(), 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This file is not valid XML.');
  return doc;
}

export function parseGPX(source: string): RawActivity {
  const doc = xml(source);
  let nodes = all(doc, 'trkpt');
  if (!nodes.length) nodes = all(doc, 'rtept');
  const points: RawPoint[] = [];
  for (const n of nodes) {
    const lat = num(n.getAttribute('lat'));
    const lon = num(n.getAttribute('lon'));
    if (lat === undefined || lon === undefined) continue;
    points.push({
      lat,
      lon,
      ele: num(text(n, 'ele')),
      time: time(text(n, 'time')),
      hr: num(text(n, 'hr') ?? text(n, 'heartrate')),
    });
  }
  const trk = first(doc, 'trk') ?? first(doc, 'rte');
  return { name: (trk && text(trk, 'name')) || '', points };
}

export function parseTCX(source: string): RawActivity {
  const doc = xml(source);
  const points: RawPoint[] = [];
  for (const n of all(doc, 'Trackpoint')) {
    const lat = num(text(n, 'LatitudeDegrees'));
    const lon = num(text(n, 'LongitudeDegrees'));
    if (lat === undefined || lon === undefined) continue;
    const hr = first(n, 'HeartRateBpm');
    points.push({
      lat,
      lon,
      ele: num(text(n, 'AltitudeMeters')),
      time: time(text(n, 'Time')),
      hr: hr ? num(text(hr, 'Value')) : undefined,
    });
  }
  return { name: '', points };
}

export async function parseFIT(buffer: ArrayBuffer): Promise<RawActivity> {
  const parser = new FitParser({ force: true, lengthUnit: 'm', speedUnit: 'm/s', mode: 'list' });
  const data = await parser.parseAsync(buffer as ArrayBuffer & Uint8Array<ArrayBuffer>);
  const points: RawPoint[] = [];
  for (const r of data.records ?? []) {
    const lat = num(r.position_lat);
    const lon = num(r.position_long);
    if (lat === undefined || lon === undefined) continue;
    points.push({
      lat,
      lon,
      ele: num(r.enhanced_altitude ?? r.altitude),
      time: time(r.timestamp),
      hr: num(r.heart_rate),
    });
  }
  return { name: '', points };
}

export async function parseFile(file: File): Promise<RawActivity> {
  const ext = file.name.split('.').pop()?.toLowerCase();
  let activity: RawActivity;
  if (ext === 'gpx') activity = parseGPX(await file.text());
  else if (ext === 'tcx') activity = parseTCX(await file.text());
  else if (ext === 'fit') activity = await parseFIT(await file.arrayBuffer());
  else if (ext === 'zip') throw new Error('Unzip the export first, then choose a .gpx, .tcx or .fit file.');
  else throw new Error('Choose a .gpx, .tcx or .fit file.');
  if (activity.points.length < 2) throw new Error('No GPS points found. Indoor workouts have no route to show.');
  activity.name ||= file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  return activity;
}
