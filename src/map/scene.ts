import { LngLatBounds, Map as MapLibre, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import { clearPitch, planShot, shotAt, type Shot, type Terrain } from '../core/clearance';
import { headingAt, headings, mixCamera, timeline, trackingZoom, type Camera, type CameraSettings } from '../core/camera';
import { colorScale, type Scale } from '../core/color';
import type { Units } from '../core/format';
import { sampleAt, type Sample, type Track } from '../core/track';
import type { Metric } from '../core/types';
import { registerTerrainProtocol } from './dem';
import { loadHeights } from './heights';
import { drawOverlay } from './overlay';
import type { Elevation } from '../core/clearance';
import { buildStyle, credits, type StyleConfig } from './style';

setWorkerUrl(workerUrl);
registerTerrainProtocol();

export interface ViewSettings {
  camera: CameraSettings;
  metric: Metric;
  /** Length of the whole video in seconds. */
  length: number;
  stats: boolean;
  units: Units;
  /** Up to two metrics plotted along the bottom; none hides the graph. */
  graph: Metric[];
  location: boolean;
  weather: boolean;
  /** Resolved place and weather text, and whether to credit the weather service. */
  caption?: string;
  weatherCredit?: boolean;
}

export interface SceneOptions {
  pixelRatio?: number;
  /** Keep the drawing buffer so frames can be copied out for video. */
  capture?: boolean;
}

/** The map plus a 2D canvas for the route, runner and stats. */
export class Scene {
  readonly map: MapLibre;
  readonly overlay: HTMLCanvasElement;
  /** True while the user has moved the camera by hand. */
  free = false;
  onFree?: () => void;

  private track: Track | null = null;
  private scale: Scale | null = null;
  private metric: Metric | null = null;
  private points: number[] = [];
  private followHeadings: Float64Array = new Float64Array(1);
  private wideHeadings: Float64Array = new Float64Array(1);
  private heights: Elevation | null = null;
  private plan: { key: string; shot: Shot } | null = null;
  /** Resolves once the terrain needed to plan the camera has loaded. */
  ready: Promise<void> = Promise.resolve();
  private state: { v: number; view: ViewSettings; sample: Sample } | null = null;
  private styleKey: string;
  private style: StyleConfig;
  private ratio: number;

  constructor(private container: HTMLElement, style: StyleConfig, options: SceneOptions = {}) {
    this.style = style;
    this.styleKey = JSON.stringify(style);
    this.ratio = options.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2);
    this.map = new MapLibre({
      container,
      style: buildStyle(style),
      pixelRatio: this.ratio,
      attributionControl: false,
      maxPitch: 78,
      fadeDuration: 0,
      canvasContextAttributes: { antialias: true, preserveDrawingBuffer: options.capture ?? false },
    });
    this.overlay = document.createElement('canvas');
    this.overlay.className = 'overlay';
    container.appendChild(this.overlay);

    this.map.on('render', () => this.draw());
    const takeOver = (e: { originalEvent?: unknown }) => {
      if (e.originalEvent && !this.free) {
        this.free = true;
        this.onFree?.();
      }
    };
    for (const type of ['dragstart', 'rotatestart', 'pitchstart', 'zoomstart'] as const) this.map.on(type, takeOver);
  }

  setStyle(style: StyleConfig) {
    const key = JSON.stringify(style);
    this.style = style;
    if (key === this.styleKey) return;
    this.styleKey = key;
    this.map.setStyle(buildStyle(style), { diff: false });
  }

  setTrack(track: Track) {
    this.track = track;
    this.metric = null;
    this.followHeadings = headings(track, 120, 120);
    this.wideHeadings = headings(track, 500, 400);
    // Thin the route for drawing; dense enough to hug the terrain.
    const spacing = Math.max(6, track.totalDist / 2500);
    this.points = [0];
    for (let i = 1; i < track.n - 1; i++) {
      if (track.dist[i] - track.dist[this.points[this.points.length - 1]] >= spacing) this.points.push(i);
    }
    this.points.push(track.n - 1);

    this.plan = null;
    this.heights = null;
    const bounds = this.bounds();
    this.ready = loadHeights({
      west: bounds.getWest(),
      south: bounds.getSouth(),
      east: bounds.getEast(),
      north: bounds.getNorth(),
    }).then((heights) => {
      if (this.track !== track) return;
      this.heights = heights;
      this.plan = null;
      if (this.state) this.render(this.state.v, this.state.view);
    });
  }

  private bounds(): LngLatBounds {
    const t = this.track!;
    const bounds = new LngLatBounds();
    for (const i of this.points) bounds.extend([t.lon[i], t.lat[i]]);
    return bounds;
  }

  resize() {
    this.map.resize();
    if (this.state) this.render(this.state.v, this.state.view);
  }

  private overview(tilt: number): Camera {
    const bounds = this.bounds();
    const { clientWidth: w, clientHeight: h } = this.container;
    const fit = this.map.cameraForBounds(bounds, { padding: Math.min(w, h) * 0.14, maxZoom: 16 });
    const centre = bounds.getCenter();
    return {
      lon: centre.lng,
      lat: centre.lat,
      zoom: (fit?.zoom ?? 13) - 0.2,
      pitch: Math.min(tilt, 40),
      bearing: 0,
    };
  }

  private terrain(): Terrain | null {
    return this.heights && { elevation: this.heights, exaggeration: this.style.exaggeration };
  }

  /** Metres from the camera to the point it looks at. */
  private range(zoom: number, lat: number): number {
    const metresPerPixel = (40075016.7 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** zoom);
    return (0.5 / Math.tan((36.87 * Math.PI) / 360)) * this.container.clientHeight * metresPerPixel;
  }

  /** The planned follow or smart-pan path, rebuilt only when something it depends on changes. */
  private shot(smart: boolean, tilt: number, range: number): Shot {
    const key = [smart, tilt, Math.round(range), this.style.exaggeration, this.heights !== null].join();
    if (this.plan?.key !== key) {
      const headingsFor = smart ? this.wideHeadings : this.followHeadings;
      const shot = planShot(this.track!, this.terrain(), {
        heading: (d) => headingAt(headingsFor, d),
        tilt,
        range,
        smart,
      });
      this.plan = { key, shot };
    }
    return this.plan.shot;
  }

  private cameraAt(v: number, view: ViewSettings, sample: Sample): Camera {
    const { mode, distance: far, tilt } = view.camera;
    const { clientWidth: w, clientHeight: h } = this.container;
    const line = timeline(this.track!.totalTime, view.length);
    const zoom = trackingZoom(far, Math.min(w, h));
    const range = this.range(zoom, sample.lat);
    const terrain = this.terrain();
    const chase: Camera = { lon: sample.lon, lat: sample.lat, zoom, pitch: tilt, bearing: 0 };
    if (mode === 'follow' || mode === 'cinematic') {
      const shot = this.shot(mode === 'cinematic', tilt, this.range(zoom, this.track!.lat[0]));
      Object.assign(chase, shotAt(shot, sample.dist));
    } else if (mode === 'orbit') {
      chase.bearing = (this.followHeadings[0] + v * 7) % 360;
      if (terrain) {
        // Look slightly ahead round the circle so the camera tips down before reaching a ridge.
        chase.pitch = Math.min(
          ...[-14, 0, 14].map((o) => clearPitch(terrain, sample.lon, sample.lat, chase.bearing + o, tilt, range)),
        );
      }
    } else {
      chase.pitch = 0;
    }
    const blend = line.blend(v);
    if (blend >= 1) return chase;
    const mixed = mixCamera(this.overview(mode === 'overhead' ? 0 : tilt), chase, blend);
    if (terrain) {
      mixed.pitch = clearPitch(terrain, mixed.lon, mixed.lat, mixed.bearing, mixed.pitch, this.range(mixed.zoom, mixed.lat));
    }
    return mixed;
  }

  /** Show the video frame at second `v`. */
  render(v: number, view: ViewSettings) {
    const track = this.track;
    if (!track) return;
    if (this.metric !== view.metric) {
      this.metric = view.metric;
      this.scale = colorScale(track, view.metric);
    }
    const sample = sampleAt(track, timeline(track.totalTime, view.length).runTime(v));
    this.state = { v, view, sample };
    if (!this.free) {
      const c = this.cameraAt(v, view, sample);
      this.map.jumpTo({ center: [c.lon, c.lat], zoom: c.zoom, pitch: c.pitch, bearing: c.bearing });
    }
    this.map.triggerRepaint();
  }

  private draw() {
    const { clientWidth: w, clientHeight: h } = this.container;
    const width = Math.round(w * this.ratio);
    const height = Math.round(h * this.ratio);
    if (this.overlay.width !== width || this.overlay.height !== height) {
      this.overlay.width = width;
      this.overlay.height = height;
    }
    const ctx = this.overlay.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!this.track || !this.scale || !this.state) return;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    drawOverlay(ctx, {
      map: this.map,
      track: this.track,
      points: this.points,
      colors: this.scale.colors,
      sample: this.state.sample,
      width: w,
      height: h,
      exaggeration: this.style.exaggeration,
      stats: this.state.view.stats,
      units: this.state.view.units,
      graph: this.state.view.graph,
      progress: this.state.sample.time / this.track.totalTime,
      caption: this.state.view.caption ?? '',
      credit: credits(this.style.source) + (this.state.view.weatherCredit ? ' · Weather: Open-Meteo.com' : ''),
    });
  }

  /** Resolves when tiles have loaded and the current frame is fully drawn. */
  settled(timeout = 12000): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.map.off('idle', done);
        resolve();
      };
      const timer = setTimeout(done, timeout);
      this.map.on('idle', done);
      this.map.triggerRepaint();
    });
  }


  destroy() {
    this.map.remove();
    this.overlay.remove();
  }
}
