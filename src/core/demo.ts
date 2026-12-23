/** Synthetic activities for trying the app out. No real person's data. */

type Waypoint = [lon: number, lat: number];

export interface Demo {
  name: string;
  waypoints: Waypoint[];
  speed: number;
  elevation: (f: number) => number;
}

export const DEMOS: Record<'park' | 'mountain', Demo> = {
  park: {
    name: 'Park loop',
    speed: 3.2,
    elevation: (f) => 22 + 6 * Math.sin(f * Math.PI * 4),
    waypoints: [
      [-0.1757, 51.5055], [-0.1699, 51.5049], [-0.1640, 51.5055], [-0.1593, 51.5049],
      [-0.1547, 51.5038], [-0.1533, 51.5058], [-0.1570, 51.5082], [-0.1597, 51.5113],
      [-0.1660, 51.5118], [-0.1725, 51.5112], [-0.1757, 51.5105], [-0.1770, 51.5078],
      [-0.1757, 51.5055],
    ],
  },
  mountain: {
    name: 'Mountain out and back',
    speed: 1.9,
    elevation: (f) => 360 + 720 * Math.sin(f * Math.PI) ** 1.4,
    waypoints: [
      [-4.0213, 53.0807], [-4.0290, 53.0790], [-4.0385, 53.0752], [-4.0470, 53.0736],
      [-4.0560, 53.0722], [-4.0650, 53.0718], [-4.0725, 53.0700], [-4.0763, 53.0685],
      [-4.0725, 53.0700], [-4.0650, 53.0718], [-4.0560, 53.0722], [-4.0470, 53.0736],
      [-4.0385, 53.0752], [-4.0290, 53.0790], [-4.0213, 53.0807],
    ],
  },
};

export function demoGPX(demo: Demo): string {
  const start = Date.UTC(2026, 5, 14, 8, 0, 0);
  const pts: Waypoint[] = [];
  for (let i = 0; i < demo.waypoints.length - 1; i++) {
    const [a, b] = [demo.waypoints[i], demo.waypoints[i + 1]];
    const metres = Math.hypot((b[0] - a[0]) * 69000, (b[1] - a[1]) * 111000);
    const steps = Math.max(1, Math.round(metres / 10));
    for (let s = 0; s < steps; s++) {
      pts.push([a[0] + ((b[0] - a[0]) * s) / steps, a[1] + ((b[1] - a[1]) * s) / steps]);
    }
  }
  pts.push(demo.waypoints[demo.waypoints.length - 1]);

  let time = start;
  const body = pts.map(([lon, lat], i) => {
    const f = i / (pts.length - 1);
    const ele = demo.elevation(f);
    const effort = 0.5 + 0.5 * Math.sin(f * Math.PI * 7);
    const speed = demo.speed * (0.8 + 0.4 * effort);
    if (i) {
      const [plon, plat] = pts[i - 1];
      time += (Math.hypot((lon - plon) * 69000, (lat - plat) * 111000) / speed) * 1000;
    }
    const hr = Math.round(132 + 35 * effort + 8 * f);
    return `<trkpt lat="${lat.toFixed(6)}" lon="${lon.toFixed(6)}"><ele>${ele.toFixed(1)}</ele><time>${new Date(time).toISOString()}</time><extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${hr}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions></trkpt>`;
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="RunVis demo" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
<trk><name>${demo.name}</name><trkseg>
${body.join('\n')}
</trkseg></trk></gpx>
`;
}
