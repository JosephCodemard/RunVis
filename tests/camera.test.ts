import { describe, expect, it } from 'vitest';
import { headingAt, headings, timeline } from '../src/core/camera';
import { formatPace, formatTime } from '../src/core/format';
import { bearing, lerpAngle } from '../src/core/geo';
import { buildTrack } from '../src/core/track';

describe('bearing', () => {
  it('is a compass bearing', () => {
    expect(bearing(0, 0, 0, 1)).toBeCloseTo(0);
    expect(bearing(0, 0, 1, 0)).toBeCloseTo(90);
    expect(bearing(0, 0, 0, -1)).toBeCloseTo(180);
    expect(bearing(0, 0, -1, 0)).toBeCloseTo(270);
  });

  it('interpolates the short way round north', () => {
    expect(lerpAngle(350, 10, 0.5)).toBeCloseTo(0);
    expect(lerpAngle(10, 350, 0.25)).toBeCloseTo(5);
  });
});

describe('headings', () => {
  it('looks along the direction of travel, turning gradually at a corner', () => {
    const north = Array.from({ length: 200 }, (_, i) => ({ lat: (i * 5) / 111195, lon: 0 }));
    const east = Array.from({ length: 200 }, (_, i) => ({ lat: north[199].lat, lon: ((i + 1) * 5) / 111195 }));
    const h = headings(buildTrack({ name: 'x', points: [...north, ...east] }), 120, 100);
    const off = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
    expect(off(headingAt(h, 100), 0)).toBeLessThan(1);
    expect(off(headingAt(h, 1900), 90)).toBeLessThan(1);
    for (let d = 10; d < 1990; d += 10) expect(off(headingAt(h, d), headingAt(h, d - 10))).toBeLessThan(10);
  });
});

describe('timeline', () => {
  const line = timeline(1800, 30);
  const running = 30 - line.intro - line.outro;

  it('lasts exactly the chosen length and covers the whole run', () => {
    expect(line.total).toBe(30);
    expect(line.runTime(0)).toBe(0);
    expect(line.runTime(line.intro + running / 2)).toBeCloseTo(900);
    expect(line.runTime(line.total)).toBe(1800);
  });

  it('starts and ends on the overview', () => {
    expect(line.blend(0)).toBe(0);
    expect(line.blend(line.intro + 1)).toBe(1);
    expect(line.blend(line.total)).toBe(0);
  });

  it('shortens the intro and outro on short clips', () => {
    const short = timeline(1800, 10);
    expect(short.total - short.intro - short.outro).toBeGreaterThanOrEqual(6.5);
    expect(timeline(1800, 120).intro).toBe(2.5);
  });
});

describe('format', () => {
  it('formats times and paces', () => {
    expect(formatTime(75)).toBe('1:15');
    expect(formatTime(3725)).toBe('1:02:05');
    expect(formatPace(1000 / 300, 'km')).toBe('5:00');
    expect(formatPace(1609.344 / 480, 'mi')).toBe('8:00');
    expect(formatPace(0, 'km')).toBe('–:––');
  });
});
