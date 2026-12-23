import { describe, expect, it } from 'vitest';
import { upsample } from '../src/map/dem';

/** A 4x4 terrarium tile rising 100 m per pixel eastwards, crossing several 256 m byte boundaries. */
const tile = () => {
  const out = new Uint8ClampedArray(64);
  for (let i = 0; i < 16; i++) {
    const v = 32768 + 100 + (i % 4) * 100;
    out.set([Math.floor(v / 256), v % 256, 0, 255], i * 4);
  }
  return out;
};
const height = (d: Uint8ClampedArray, i: number) => d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;

describe('upsample', () => {
  it('interpolates heights smoothly within the requested part of the parent', () => {
    const west = upsample(tile(), 4, 2, 0, 0);
    const east = upsample(tile(), 4, 2, 1, 1);
    expect([0, 1, 2, 3].map((i) => height(west, i))).toEqual([100, 125, 175, 225]);
    expect([0, 1, 2, 3].map((i) => height(east, i))).toEqual([275, 325, 375, 400]);
  });
});
