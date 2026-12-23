import type { Format } from '../export/formats';
import type { ViewSettings } from '../map/scene';
import { SOURCE_LABEL, type StyleConfig } from '../map/style';

export interface Settings {
  view: ViewSettings;
  style: StyleConfig;
  format: Format;
  /** Metres hidden at each end of the route. */
  trim: number;
}

const KEY = 'runvis.settings.v1';

export function defaults(): Settings {
  const portrait = window.innerHeight > window.innerWidth;
  const imperial = navigator.language === 'en-US';
  return {
    view: {
      camera: { mode: 'follow', distance: 0.35, tilt: 62 },
      metric: 'pace',
      length: 30,
      stats: true,
      graph: [],
      location: false,
      weather: false,
      units: imperial ? 'mi' : 'km',
    },
    style: { source: 'styled', buildings: true, exaggeration: 1.2 },
    format: portrait ? '9:16' : '16:9',
    trim: 0,
  };
}

export function loadSettings(): Settings {
  const base = defaults();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const style = { ...base.style, ...saved.style };
    // A saved source may not exist in this build.
    if (!(style.source in SOURCE_LABEL)) style.source = 'styled';
    return {
      ...base,
      ...saved,
      view: { ...base.view, ...saved.view, camera: { ...base.view.camera, ...saved.view?.camera } },
      style,
    };
  } catch {
    return base;
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable in private windows; settings then last for the visit.
  }
}
