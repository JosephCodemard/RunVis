import { describe, expect, it } from 'vitest';
import { clearPitch, isClear, planShot, shotAt, type Terrain } from '../src/core/clearance';
import { placeName, formatWeather } from '../src/core/context';
import { series } from '../src/core/series';
import { buildTrack } from '../src/core/track';

const M = 111320;
/** A 400 m wall running north-south, 300 m to 600 m west of the route. */
const wall: Terrain = {
  elevation: (lon) => (lon * M < -300 && lon * M > -600 ? 400 : 0),
  exaggeration: 1,
};
/** 2 km walking north at the equator. */
const track = buildTrack({
  name: 'x',
  points: Array.from({ length: 401 }, (_, i) => ({ lat: (i * 5) / M, lon: 0, time: i * 1000, hr: 140, ele: 0 })),
});

describe('clearPitch', () => {
  it('keeps the wanted angle when the view is open', () => {
    expect(clearPitch(wall, 0, 0, 0, 65, 1500)).toBe(65);
  });

  it('looks down more steeply when a hill is behind the camera', () => {
    // Facing east puts the camera to the west, beyond the wall.
    const pitch = clearPitch(wall, 0, 0, 90, 65, 1500);
    expect(pitch).toBeLessThan(40);
    expect(isClear(wall, 0, 0, 90, pitch, 1500)).toBe(true);
    expect(isClear(wall, 0, 0, 90, 65, 1500)).toBe(false);
  });
});

describe('planShot', () => {
  const options = { heading: () => 90, tilt: 65, range: 1500 };

  it('never aims through the hill, and changes angle smoothly', () => {
    const shot = planShot(track, wall, { ...options, smart: false });
    for (let d = 0; d <= track.totalDist; d += 37) {
      const { bearing, pitch } = shotAt(shot, d);
      expect(isClear(wall, 0, d / M, bearing, pitch, 1500)).toBe(true);
    }
  });

  it('swings round to an open view in smart pan instead of only tipping down', () => {
    const follow = planShot(track, wall, { ...options, smart: false });
    const smart = planShot(track, wall, { ...options, smart: true });
    expect(shotAt(smart, 1000).pitch).toBeGreaterThan(shotAt(follow, 1000).pitch + 15);
    for (let d = 0; d <= track.totalDist; d += 37) {
      const { bearing, pitch } = shotAt(smart, d);
      expect(isClear(wall, 0, d / M, bearing, pitch, 1500)).toBe(true);
      expect(Math.abs(bearing - shotAt(smart, Math.max(0, d - 37)).bearing)).toBeLessThan(25);
    }
  });

  it('works before terrain has loaded', () => {
    expect(shotAt(planShot(track, null, { ...options, smart: true }), 500).pitch).toBe(65);
  });
});

describe('overlay data', () => {
  it('centres a flat series rather than magnifying noise', () => {
    expect(new Set(series(track, 'hr'))).toEqual(new Set([0.5]));
  });

  it('formats place and weather', () => {
    expect(placeName({ suburb: 'Paddington', city: 'London' })).toBe('Paddington, London');
    expect(placeName({ village: 'Ash', county: 'Ash' })).toBe('Ash');
    expect(formatWeather({ temperature: 10, wind: 16.1, code: 61 }, 'mi')).toBe('50°F · Rain · Wind 10 mph');
  });
});
