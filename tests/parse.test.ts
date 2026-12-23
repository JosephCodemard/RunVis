import { FitBaseType, FitEncoder } from 'fit-file-parser/encoder';
import { describe, expect, it } from 'vitest';
import { DEMOS, demoGPX } from '../src/core/demo';
import { parseFIT, parseFile, parseGPX, parseTCX } from '../src/core/parse';

const gpx = (body: string) => `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1">${body}</gpx>`;

describe('parseGPX', () => {
  it('reads position, elevation, time, heart rate and name', () => {
    const a = parseGPX(demoGPX(DEMOS.park));
    expect(a.name).toBe('Park loop');
    expect(a.points.length).toBeGreaterThan(100);
    expect(a.points[0]).toMatchObject({ lat: 51.5055, lon: -0.1757 });
    expect(a.points[0].hr).toBeGreaterThan(100);
    expect(a.points[1].time! - a.points[0].time!).toBeGreaterThan(0);
  });

  it('accepts route files with no timestamps', () => {
    const a = parseGPX(gpx('<rte><rtept lat="1" lon="2"/><rtept lat="1.001" lon="2"/></rte>'));
    expect(a.points).toHaveLength(2);
    expect(a.points[0].time).toBeUndefined();
  });

  it('rejects invalid XML', () => {
    expect(() => parseGPX('<gpx><trk>')).toThrow(/XML/);
  });
});

describe('parseTCX', () => {
  it('reads trackpoints and skips ones without a position', () => {
    const a = parseTCX(`  <?xml version="1.0"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity><Lap><Track>
      <Trackpoint><Time>2026-01-01T10:00:00Z</Time></Trackpoint>
      <Trackpoint><Time>2026-01-01T10:00:01Z</Time><Position><LatitudeDegrees>51.5</LatitudeDegrees><LongitudeDegrees>-0.1</LongitudeDegrees></Position><AltitudeMeters>12.5</AltitudeMeters><HeartRateBpm><Value>141</Value></HeartRateBpm></Trackpoint>
    </Track></Lap></Activity></Activities></TrainingCenterDatabase>`);
    expect(a.points).toEqual([{ lat: 51.5, lon: -0.1, ele: 12.5, time: Date.UTC(2026, 0, 1, 10, 0, 1), hr: 141 }]);
  });
});

describe('parseFIT', () => {
  it('converts semicircles, altitude and heart rate', async () => {
    const semi = (deg: number) => Math.round((deg * 2 ** 31) / 180);
    const encoder = new FitEncoder();
    for (let i = 0; i < 3; i++) {
      // Global message 20 is "record".
      encoder.writeMessage(20, [
        { number: 253, size: 4, baseType: FitBaseType.Uint32, value: FitEncoder.toFitTimestamp(new Date(Date.UTC(2026, 0, 1, 10, 0, i))) },
        { number: 0, size: 4, baseType: FitBaseType.Sint32, value: semi(51.5 + i * 1e-4) },
        { number: 1, size: 4, baseType: FitBaseType.Sint32, value: semi(-0.1) },
        { number: 2, size: 2, baseType: FitBaseType.Uint16, value: (30 + 500) * 5 },
        { number: 3, size: 1, baseType: FitBaseType.Uint8, value: 150 },
      ]);
    }
    const bytes = encoder.close();
    const a = await parseFIT(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    expect(a.points).toHaveLength(3);
    expect(a.points[2].lat).toBeCloseTo(51.5002, 5);
    expect(a.points[2].lon).toBeCloseTo(-0.1, 5);
    expect(a.points[2].ele).toBeCloseTo(30, 1);
    expect(a.points[2].hr).toBe(150);
    expect(a.points[2].time).toBe(Date.UTC(2026, 0, 1, 10, 0, 2));
  });
});

describe('parseFile', () => {
  const file = (name: string, body: string) => {
    const f = new File([body], name);
    f.text = async () => body; // jsdom's File lacks text()
    return f;
  };

  it('uses the file name when the file has no title', async () => {
    const a = await parseFile(file('morning_run.GPX', gpx('<trk><trkseg><trkpt lat="1" lon="2"/><trkpt lat="1.001" lon="2"/></trkseg></trk>')));
    expect(a.name).toBe('morning run');
  });

  it('explains unsupported and empty files', async () => {
    await expect(parseFile(file('export.zip', ''))).rejects.toThrow(/Unzip/);
    await expect(parseFile(file('a.csv', ''))).rejects.toThrow(/gpx/);
    await expect(parseFile(file('treadmill.gpx', gpx('')))).rejects.toThrow(/No GPS/);
  });
});
