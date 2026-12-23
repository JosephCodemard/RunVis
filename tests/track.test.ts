import { describe, expect, it } from 'vitest';
import { colorScale } from '../src/core/color';
import { availableMetrics, buildTrack, clean, sampleAt, trimEnds } from '../src/core/track';
import type { RawPoint } from '../src/core/types';

const T0 = Date.UTC(2026, 0, 1);
/** Points heading due north at `speed` m/s, one per second. */
const line = (count: number, speed = 3, extra: (i: number) => Partial<RawPoint> = () => ({})): RawPoint[] =>
  Array.from({ length: count }, (_, i) => ({ lat: 51 + (i * speed) / 111195, lon: 0, time: T0 + i * 1000, ...extra(i) }));

describe('buildTrack', () => {
  it('computes distance, time and speed', () => {
    const t = buildTrack({ name: 'x', points: line(101) });
    expect(t.totalDist).toBeCloseTo(300, 0);
    expect(t.totalTime).toBe(100);
    expect(t.speed[50]).toBeCloseTo(3, 2);
  });

  it('removes recording pauses from the timeline', () => {
    const pts = line(100);
    for (let i = 50; i < 100; i++) pts[i].time! += 600_000;
    expect(buildTrack({ name: 'x', points: pts }).totalTime).toBeCloseTo(99, 0);
  });

  it('keeps the time across a signal gap where the runner kept moving', () => {
    const pts = line(100).filter((_, i) => i < 30 || i > 60);
    expect(buildTrack({ name: 'x', points: pts }).totalTime).toBeCloseTo(99, 0);
  });

  it('assumes a steady pace when there are no timestamps', () => {
    const t = buildTrack({ name: 'x', points: line(100).map(({ lat, lon }) => ({ lat, lon })) });
    expect(t.hasTime).toBe(false);
    expect(t.totalTime).toBeCloseTo((t.totalDist / 1000) * 330, 0);
    expect(availableMetrics(t)).toEqual([]);
  });

  it('counts climbing but ignores small elevation noise', () => {
    const flat = buildTrack({ name: 'x', points: line(300, 3, (i) => ({ ele: 100 + (i % 2) })) });
    expect(flat.elevGain).toBe(0);
    const hill = buildTrack({ name: 'x', points: line(300, 3, (i) => ({ ele: i })) });
    expect(hill.elevGain).toBeGreaterThan(280);
    expect(hill.grade[150]).toBeCloseTo(1 / 3, 1);
  });

  it('refuses activities that go nowhere', () => {
    expect(() => buildTrack({ name: 'x', points: line(50, 0) })).toThrow(/move/);
  });
});

describe('clean', () => {
  it('drops GPS jumps, null islands and repeated timestamps', () => {
    const pts = line(10);
    pts[5] = { ...pts[5], lat: 52 };
    pts.splice(2, 0, { lat: 0, lon: 0, time: T0 + 1500 }, { ...pts[1] });
    expect(clean(pts)).toHaveLength(9);
  });

  it('recovers when the first fix was the bad one', () => {
    const pts = line(30);
    pts[0] = { ...pts[0], lat: 52 };
    expect(clean(pts).length).toBeGreaterThan(20);
  });
});

describe('trimEnds', () => {
  it('hides the start and finish', () => {
    const out = trimEnds(line(201), 60); // 600 m
    expect(out.length).toBeGreaterThan(157);
    expect(out.length).toBeLessThan(163);
  });

  it('leaves very short routes alone', () => {
    expect(trimEnds(line(10), 500)).toHaveLength(10);
  });

  it('always leaves enough of a short route to animate', () => {
    expect(buildTrack({ name: 'x', points: line(101) }, 500).totalDist).toBeGreaterThan(190);
  });
});

describe('sampleAt', () => {
  it('interpolates between points and clamps at both ends', () => {
    const t = buildTrack({ name: 'x', points: line(11) });
    expect(sampleAt(t, 2.5).dist).toBeCloseTo(7.5, 1);
    expect(sampleAt(t, -5).dist).toBe(0);
    expect(sampleAt(t, 999).dist).toBeCloseTo(t.totalDist, 5);
    expect(sampleAt(t, 5).hr).toBeNull();
  });
});

describe('colorScale', () => {
  it('gives different colours to slow and fast sections', () => {
    const pts = line(200);
    for (let i = 100; i < 200; i++) pts[i].lat = pts[99].lat + ((i - 99) * 5) / 111195;
    const { colors } = colorScale(buildTrack({ name: 'x', points: pts }), 'pace');
    expect(colors[20]).toBe('rgb(56,132,255)');
    expect(colors[180]).toBe('rgb(232,46,72)');
  });
});
