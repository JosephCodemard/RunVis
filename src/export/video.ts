import {
  BufferTarget,
  CanvasSource,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
} from 'mediabunny';
import { timeline } from '../core/camera';
import type { Track } from '../core/track';
import { Scene, type ViewSettings } from '../map/scene';
import type { StyleConfig } from '../map/style';
import { FORMATS, type Format } from './formats';

export interface ExportOptions {
  track: Track;
  view: ViewSettings;
  style: StyleConfig;
  format: Format;
  fps?: number;
  signal: AbortSignal;
  onProgress: (fraction: number) => void;
}

/** Renders the flythrough frame by frame on a hidden map and encodes it as MP4. */
export async function exportVideo(options: ExportOptions): Promise<Blob> {
  const { track, view, style, format, fps = 30, signal, onProgress } = options;
  const { width, height } = FORMATS[format];
  if (!window.isSecureContext) {
    throw new Error('Video export only works over https:// or on localhost.');
  }
  if (typeof VideoEncoder === 'undefined') {
    throw new Error('This browser cannot encode video. Try a current version of Chrome, Edge or Safari.');
  }
  const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width, height });
  if (!codec) throw new Error('This browser has no video encoder for that size.');

  // Half-size in CSS pixels at 2x density, so line weights match a phone screen.
  const holder = document.createElement('div');
  holder.style.cssText = `position:fixed;left:-20000px;top:0;width:${width / 2}px;height:${height / 2}px`;
  document.body.appendChild(holder);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const scene = new Scene(holder, style, { pixelRatio: 2, capture: true });
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  try {
    const source = new CanvasSource(canvas, { codec, bitrate: (width * height * fps) / 6 }); // about 10 Mbit/s at 1080p
    output.addVideoTrack(source, { frameRate: fps });
    await output.start();
    scene.setTrack(track);
    await Promise.all([scene.map.once('load'), scene.ready]);

    const frames = Math.ceil(timeline(track.totalTime, view.length).total * fps);
    for (let n = 0; n < frames; n++) {
      signal.throwIfAborted();
      scene.render(n / fps, view);
      await scene.settled();
      ctx.drawImage(scene.map.getCanvas(), 0, 0, width, height);
      ctx.drawImage(scene.overlay, 0, 0, width, height);
      await source.add(n / fps, 1 / fps);
      onProgress((n + 1) / frames);
    }
    await output.finalize();
    return new Blob([output.target.buffer!], { type: 'video/mp4' });
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally {
    scene.destroy();
    holder.remove();
  }
}
