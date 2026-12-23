import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { timeline } from '../core/camera';
import { RAMP_CSS, colorScale, METRIC_LABEL } from '../core/color';
import { PUBLIC_BUILD } from '../config';
import { formatWeather, lookupPlace, lookupWeather, type Weather } from '../core/context';
import { formatPace, formatTime, type Units } from '../core/format';
import { availableMetrics, buildTrack, type Track } from '../core/track';
import type { Metric, RawActivity } from '../core/types';
import { FORMATS } from '../export/formats';
import { Scene } from '../map/scene';
import Panel from './Panel';
import Profile from './Profile';
import { loadSettings, saveSettings, type Settings } from './settings';
import { ThemeToggle } from './theme';

function legend(track: Track, metric: Metric, units: Units): [string, string] {
  const { lo, hi } = colorScale(track, metric);
  if (metric === 'pace') return [formatPace(lo, units), `${formatPace(hi, units)} /${units}`];
  if (metric === 'hr') return [`${Math.round(lo)}`, `${Math.round(hi)} bpm`];
  if (metric === 'gradient') return [`${Math.round(lo * 100)}%`, `+${Math.round(hi * 100)}%`];
  return [`${Math.round(lo)} m`, `${Math.round(hi)} m`];
}

type ExportState =
  | { status: 'idle' }
  | { status: 'working'; progress: number }
  | { status: 'done'; url: string; file: File }
  | { status: 'error'; message: string };

export default function Viewer({ activity, onClose }: { activity: RawActivity; onClose: () => void }) {
  const [settings, setSettings] = useState(loadSettings);
  const [v, setV] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [free, setFree] = useState(false);
  const [panel, setPanel] = useState(() => window.innerWidth > 800 && window.innerHeight > 500);
  const [exporting, setExporting] = useState<ExportState>({ status: 'idle' });
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const area = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const abort = useRef<AbortController | null>(null);

  const track = useMemo(() => buildTrack(activity, settings.trim), [activity, settings.trim]);
  const metrics = useMemo(() => availableMetrics(track), [track]);
  const metric = metrics.includes(settings.view.metric) ? settings.view.metric : (metrics[0] ?? 'pace');
  const [found, setFound] = useState<{ place: string | null; weather: Weather | null; note: string }>({ place: null, weather: null, note: '' });
  const [placeText, setPlaceText] = useState<string | null>(null);
  const { location, weather } = settings.view;
  const startLat = track.lat[0];
  const startLon = track.lon[0];

  // Looked up only when switched on, for the (possibly trimmed) start of the route.
  useEffect(() => {
    let current = true;
    setFound({ place: null, weather: null, note: '' });
    const fail = (note: string) => current && setFound((f) => ({ ...f, note }));
    if (location && !PUBLIC_BUILD) {
      lookupPlace(startLat, startLon)
        .then((place) => (place ? current && setFound((f) => ({ ...f, place })) : fail('No place name found.')))
        .catch(() => fail('Could not look up the location.'));
    }
    if (weather && track.date !== null) {
      lookupWeather(startLat, startLon, track.date)
        .then((w) => (w ? current && setFound((f) => ({ ...f, weather: w })) : fail('No weather for that date yet.')))
        .catch(() => fail('Could not fetch the weather.'));
    }
    return () => {
      current = false;
    };
  }, [location, weather, startLat, startLon, track.date]);

  const place = placeText ?? found.place ?? '';
  const shownWeather = weather && found.weather ? formatWeather(found.weather, settings.view.units) : '';
  const caption = [location ? place.trim() : '', shownWeather].filter(Boolean).join(' · ');
  const view = useMemo(
    () => ({
      ...settings.view,
      metric,
      graph: settings.view.graph.filter((m) => metrics.includes(m)),
      caption,
      weatherCredit: shownWeather !== '',
    }),
    [settings.view, metric, metrics, caption, shownWeather],
  );
  const total = timeline(track.totalTime, view.length).total;

  const update = (next: Settings) => {
    setSettings(next);
    saveSettings(next);
  };

  // The stage keeps the exported shape, so the preview matches the video.
  useEffect(() => {
    const el = area.current!;
    const { width, height } = FORMATS[settings.format];
    const fit = () => {
      const k = Math.min(el.clientWidth / width, el.clientHeight / height);
      setStage({ width: Math.floor(width * k), height: Math.floor(height * k) });
    };
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    fit();
    return () => observer.disconnect();
  }, [settings.format]);

  useEffect(() => {
    const s = new Scene(holder.current!, loadSettings().style);
    s.onFree = () => setFree(true);
    scene.current = s;
    return () => {
      s.destroy();
      scene.current = null;
      abort.current?.abort();
    };
  }, []);

  useEffect(() => scene.current?.setStyle(settings.style), [settings.style]);
  useEffect(() => scene.current?.setTrack(track), [track]);
  useEffect(() => scene.current?.resize(), [stage]);
  useEffect(() => scene.current?.render(v, view), [v, view, track, stage, settings.style, free]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let id = requestAnimationFrame(function tick(now) {
      const dt = Math.max(0, now - last) / 1000;
      last = now;
      setV((x) => Math.min(x + dt, total));
      id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [playing, total]);

  useEffect(() => {
    if (playing && v >= total) setPlaying(false);
  }, [playing, v, total]);

  const recentre = useCallback(() => {
    if (scene.current) scene.current.free = false;
    setFree(false);
  }, []);

  const toggle = useCallback(() => {
    if (!playing) {
      recentre();
      if (v >= total) setV(0);
    }
    setPlaying(!playing);
  }, [playing, v, total, recentre]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, select, button, summary')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        toggle();
      } else if (e.code === 'ArrowRight') setV((x) => Math.min(x + 1, total));
      else if (e.code === 'ArrowLeft') setV((x) => Math.max(x - 1, 0));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, total]);

  const startExport = async () => {
    setPlaying(false);
    abort.current = new AbortController();
    setExporting({ status: 'working', progress: 0 });
    // Stop a phone from sleeping part-way through; not every browser supports this.
    const lock = await navigator.wakeLock?.request('screen').catch(() => null);
    try {
      // Loaded on demand: the encoder is only needed here.
      const { exportVideo } = await import('../export/video');
      const blob = await exportVideo({
        track,
        view,
        style: settings.style,
        format: settings.format,
        signal: abort.current.signal,
        onProgress: (progress) => setExporting({ status: 'working', progress }),
      });
      const slug = track.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'activity';
      const file = new File([blob], `runvis-${slug}-${settings.format.replace(':', 'x')}.mp4`, { type: 'video/mp4' });
      setExporting({ status: 'done', file, url: URL.createObjectURL(file) });
    } catch (e) {
      if (abort.current.signal.aborted) setExporting({ status: 'idle' });
      else setExporting({ status: 'error', message: e instanceof Error ? e.message : 'Export failed.' });
    } finally {
      lock?.release().catch(() => {});
    }
  };

  const closeExport = () => {
    if (exporting.status === 'done') URL.revokeObjectURL(exporting.url);
    setExporting({ status: 'idle' });
  };

  const [low, high] = legend(track, metric, view.units);

  return (
    <div className="viewer">
      <header>
        <button onClick={onClose} aria-label="Choose another file">←</button>
        <h1>{track.name}</h1>
        <ThemeToggle />
        <button onClick={() => setPanel(!panel)} aria-pressed={panel}>Settings</button>
        <button className="primary" onClick={startExport} disabled={exporting.status === 'working'}>Export</button>
      </header>

      <div className="body">
        <div className="area" ref={area}>
          <div className="stage" style={stage}>
            <div className="map" ref={holder} />
            {free && <button className="recentre" onClick={recentre}>Recentre</button>}
          </div>
        </div>
        {panel && (
          <Panel
            settings={{ ...settings, view: { ...settings.view, metric } }}
            metrics={metrics}
            place={place}
            onPlace={setPlaceText}
            note={found.note}
            hasDate={track.date !== null}
            onChange={update}
          />
        )}
      </div>

      <footer>
        <button className="play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? (
            <svg viewBox="0 0 16 16"><path d="M4 3h3v10H4zM9 3h3v10H9z" /></svg>
          ) : (
            <svg viewBox="0 0 16 16"><path d="M4.5 2.5 13 8l-8.500 5.5z" /></svg>
          )}
        </button>
        <div className="scrub">
          <Profile track={track} progress={timeline(track.totalTime, view.length).runTime(v) / track.totalTime} />
          <input type="range" aria-label="Position" min={0} max={total} step={0.02} value={v} onChange={(e) => (recentre(), setV(Number(e.target.value)))} />
        </div>
        <span className="clock">{formatTime(v)} / {formatTime(total)}</span>
        {metrics.length > 0 && (
          <div className="legend" title={METRIC_LABEL[metric]}>
            <span>{METRIC_LABEL[metric]}</span>
            <i style={{ background: RAMP_CSS }} />
            <small><b>{low}</b><b>{high}</b></small>
          </div>
        )}
      </footer>

      {exporting.status !== 'idle' && (
        <div className="modal" role="dialog" aria-label="Export video">
          <div>
            {exporting.status === 'working' && (
              <>
                <h2>Rendering video…</h2>
                <progress value={exporting.progress} max={1} />
                <p className="muted">{Math.round(exporting.progress * 100)}% · keep this tab open and visible.</p>
                <button onClick={() => abort.current?.abort()}>Cancel</button>
              </>
            )}
            {exporting.status === 'done' && (
              <>
                <video src={exporting.url} controls playsInline />
                <div className="actions">
                  <a className="button primary" href={exporting.url} download={exporting.file.name}>Download MP4</a>
                  {navigator.canShare?.({ files: [exporting.file] }) && (
                    <button onClick={() => navigator.share({ files: [exporting.file] }).catch(() => {})}>Share</button>
                  )}
                  <button onClick={closeExport}>Close</button>
                </div>
              </>
            )}
            {exporting.status === 'error' && (
              <>
                <h2>Export failed</h2>
                <p className="error">{exporting.message}</p>
                <button onClick={closeExport}>Close</button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
