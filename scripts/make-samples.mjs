// Writes synthetic GPX files into samples/ (git-ignored). Needs Node 22.18+.
import { mkdirSync, writeFileSync } from 'node:fs';
import { DEMOS, demoGPX } from '../src/core/demo.ts';

mkdirSync(new URL('../samples/', import.meta.url), { recursive: true });
for (const [id, demo] of Object.entries(DEMOS)) {
  writeFileSync(new URL(`../samples/${id}.gpx`, import.meta.url), demoGPX(demo));
}
console.log('Wrote samples/');
