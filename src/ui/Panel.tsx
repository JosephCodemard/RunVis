import { PUBLIC_BUILD } from '../config';
import type { CameraMode } from '../core/camera';
import { METRIC_LABEL } from '../core/color';
import { formatTime } from '../core/format';
import type { Metric } from '../core/types';
import { FORMATS, type Format } from '../export/formats';
import { SOURCE_LABEL, type MapSource } from '../map/style';
import type { Settings } from './settings';

const MODES: Record<CameraMode, string> = {
  follow: 'Follow',
  cinematic: 'Smart pan',
  orbit: 'Orbit',
  overhead: 'Overhead',
};

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className={options.length === 4 ? 'chips pairs' : 'chips'}>
        {options.map(([id, text]) => (
          <button key={id} type="button" aria-pressed={id === value} onClick={() => onChange(id)}>
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Slider({ label, value, min, max, step, format, onChange }: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="slider">
      <span>
        {label}
        <em>{format(value)}</em>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

const LICENCE_NOTE = 'Blurred options are unavailable on this site due to licensing conditions. The downloadable version includes them.';

/** A feature this build may not offer, shown so people know it exists. */
function Locked({ children }: { children: string }) {
  return (
    <button type="button" className="locked" disabled aria-label={`${children} (unavailable: licensing conditions)`}>
      <span>{children}</span>
    </button>
  );
}

interface Props {
  settings: Settings;
  metrics: Metric[];
  /** Place name shown on the video, and a way to correct it. */
  place: string;
  onPlace: (text: string) => void;
  /** Why location or weather is missing, if it is. */
  note: string;
  hasDate: boolean;
  onChange: (next: Settings) => void;
}

export default function Panel({ settings, metrics, place, onPlace, note, hasDate, onChange }: Props) {
  const { view, style } = settings;
  const setView = (patch: Partial<Settings['view']>) => onChange({ ...settings, view: { ...view, ...patch } });
  const setCamera = (patch: Partial<Settings['view']['camera']>) => setView({ camera: { ...view.camera, ...patch } });
  const setStyle = (patch: Partial<Settings['style']>) => onChange({ ...settings, style: { ...style, ...patch } });
  const graph = view.graph.filter((m) => metrics.includes(m));
  // A third choice replaces the oldest.
  const toggleGraph = (m: Metric) => setView({ graph: graph.includes(m) ? graph.filter((x) => x !== m) : [...graph, m].slice(-2) });
  const toggle = (label: string, on: boolean, change: () => void) => (
    <button type="button" aria-pressed={on} onClick={change}>
      {label}
    </button>
  );

  return (
    <aside className="panel" aria-label="Settings">
      <Choice label="Camera" value={view.camera.mode} options={Object.entries(MODES) as [CameraMode, string][]} onChange={(mode) => setCamera({ mode })} />
      {metrics.length > 0 && (
        <Choice label="Tail colour" value={view.metric} options={metrics.map((m) => [m, METRIC_LABEL[m]])} onChange={(metric) => setView({ metric })} />
      )}
      <div className="group">
        <Slider label="Video length" value={view.length} min={10} max={180} step={5} format={formatTime} onChange={(length) => setView({ length })} />
        <div className="chips">
          {[15, 30, 60, 90].map((s) => (
            <button key={s} type="button" aria-pressed={view.length === s} onClick={() => setView({ length: s })}>
              {s} s
            </button>
          ))}
        </div>
      </div>
      <fieldset>
        <legend>Shape</legend>
        <div className="chips pairs">
          {(Object.keys(FORMATS) as Format[]).map((f) => (
            <button key={f} type="button" className="shape" aria-label={f} aria-pressed={settings.format === f} onClick={() => onChange({ ...settings, format: f })}>
              {f}
              <small>{FORMATS[f].hint}</small>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Show on video</legend>
        <div className="chips">
          {toggle('Stats', view.stats, () => setView({ stats: !view.stats }))}
          {toggle('Location', view.location, () => setView({ location: !view.location }))}
          {hasDate && toggle('Weather', view.weather, () => setView({ weather: !view.weather }))}
        </div>
        {view.location && (
          <input className="text" aria-label="Location text" placeholder={PUBLIC_BUILD ? 'Type a place name' : 'Looking up…'} value={place} maxLength={60} onChange={(e) => onPlace(e.target.value)} />
        )}
        {view.location && PUBLIC_BUILD && (
          <>
            <div className="chips">
              <Locked>Find location automatically</Locked>
            </div>
            <p className="fine">{LICENCE_NOTE}</p>
          </>
        )}
        {note && <p className="fine">{note}</p>}
      </fieldset>
      {metrics.length > 0 && (
        <fieldset>
          <legend>Graph (up to two)</legend>
          <div className="chips pairs">
            {metrics.map((m) => (
              <button key={m} type="button" aria-pressed={graph.includes(m)} onClick={() => toggleGraph(m)}>
                {METRIC_LABEL[m]}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <details>
        <summary>Advanced</summary>
        <Slider label="Camera distance" value={view.camera.distance} min={0} max={1} step={0.01} format={(v) => (v < 0.33 ? 'Close' : v < 0.66 ? 'Medium' : 'Far')} onChange={(distance) => setCamera({ distance })} />
        {view.camera.mode !== 'overhead' && (
          <Slider label="Camera tilt" value={view.camera.tilt} min={0} max={75} step={1} format={(v) => `${v}°`} onChange={(tilt) => setCamera({ tilt })} />
        )}
        <fieldset>
          <legend>Map source</legend>
          <div className="chips">
            {(Object.entries(SOURCE_LABEL) as [MapSource, string][]).map(([id, text]) => (
              <button key={id} type="button" aria-pressed={style.source === id} onClick={() => setStyle({ source: id })}>
                {text}
              </button>
            ))}
            {PUBLIC_BUILD && <Locked>Satellite, sharp</Locked>}
          </div>
          {PUBLIC_BUILD && <p className="fine">{LICENCE_NOTE}</p>}
        </fieldset>
        {style.source === 'sentinel' && <p className="fine">Sentinel-2 satellite imagery: openly licensed, low resolution.</p>}
        {!PUBLIC_BUILD && style.source === 'esri' && (
          <p className="fine">Esri imagery is used without a key. Check Esri's terms before any commercial use.</p>
        )}
        <label className="row">
          <span>3D buildings</span>
          <input type="checkbox" checked={style.buildings} onChange={(e) => setStyle({ buildings: e.target.checked })} />
        </label>
        <label className="row">
          <span>Units</span>
          <select value={view.units} onChange={(e) => setView({ units: e.target.value as 'km' | 'mi' })}>
            <option value="km">Kilometres</option>
            <option value="mi">Miles</option>
          </select>
        </label>
        <Slider label="Terrain height" value={style.exaggeration} min={1} max={2.5} step={0.1} format={(v) => `${v.toFixed(1)}×`} onChange={(exaggeration) => setStyle({ exaggeration })} />
        <Slider label="Hide start and finish" value={settings.trim} min={0} max={500} step={50} format={(v) => (v ? `${v} m` : 'Off')} onChange={(trim) => onChange({ ...settings, trim })} />
        {settings.trim > 0 && <p className="fine">Short routes keep at least 200 m, so check the start before sharing.</p>}
      </details>
    </aside>
  );
}
