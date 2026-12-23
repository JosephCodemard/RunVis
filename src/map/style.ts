import type { StyleSpecification } from 'maplibre-gl';
import { PUBLIC_BUILD } from '../config';
import { DEM_TILES } from './dem';

export type MapSource = 'styled' | 'esri' | 'sentinel';

export const SOURCE_LABEL: Partial<Record<MapSource, string>> = PUBLIC_BUILD
  ? { styled: 'Styled', sentinel: 'Satellite' }
  : { styled: 'Styled', esri: 'Satellite, sharp', sentinel: 'Satellite, soft' };

const SENTINEL = {
  tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'],
  maxzoom: 14,
  credit: 'EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)',
};

const SATELLITE = {
  sentinel: SENTINEL,
  // Left out of the public build entirely, not just hidden.
  esri: PUBLIC_BUILD
    ? SENTINEL
    : {
        tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        maxzoom: 18,
        credit: 'Imagery © Esri, Vantor, Earthstar Geographics',
      },
};

/** Credits required by the data providers; shown on screen and in exported video. */
export function credits(source: MapSource): string {
  const base = '© OpenStreetMap · OpenMapTiles · OpenFreeMap · Mapterhorn';
  return source === 'styled' ? base : `${SATELLITE[source].credit} · ${base}`;
}

const DEM = {
  type: 'raster-dem' as const,
  tiles: [DEM_TILES],
  maxzoom: 14,
  tileSize: 512,
  encoding: 'terrarium' as const,
};

export interface StyleConfig {
  source: MapSource;
  buildings: boolean;
  exaggeration: number;
}

export function buildStyle({ source, buildings, exaggeration }: StyleConfig): StyleSpecification {
  const satellite = source !== 'styled';
  const style: StyleSpecification = {
    version: 8,
    sources: {
      vector: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
      terrain: DEM,
      shade: DEM,
    },
    terrain: { source: 'terrain', exaggeration },
    sky: {
      'sky-color': '#9cc3e6',
      'horizon-color': '#e8eef2',
      'fog-color': '#e8eef2',
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.6,
      'fog-ground-blend': 0.85,
    },
    layers: [],
  };

  if (satellite) {
    const { tiles, maxzoom } = SATELLITE[source];
    style.sources.imagery = { type: 'raster', tiles, maxzoom, tileSize: 256 };
    style.layers.push({ id: 'imagery', type: 'raster', source: 'imagery' });
  } else {
    style.layers.push(
      { id: 'land', type: 'background', paint: { 'background-color': '#e9e7e0' } },
      {
        id: 'landcover',
        type: 'fill',
        source: 'vector',
        'source-layer': 'landcover',
        paint: {
          'fill-color': [
            'match', ['get', 'class'],
            'wood', '#bcd3ae',
            'grass', '#d2e0bd',
            'sand', '#eadfbf',
            'ice', '#f6f9fb',
            'rock', '#d6d3cc',
            'wetland', '#c4dbc9',
            '#e2e2d3',
          ],
          'fill-opacity': 0.85,
        },
      },
      { id: 'park', type: 'fill', source: 'vector', 'source-layer': 'park', paint: { 'fill-color': '#c9dcb3', 'fill-opacity': 0.45 } },
      {
        id: 'hillshade',
        type: 'hillshade',
        source: 'shade',
        paint: {
          'hillshade-exaggeration': 0.45,
          'hillshade-shadow-color': '#4a5568',
          'hillshade-highlight-color': '#ffffff',
        },
      },
      { id: 'water', type: 'fill', source: 'vector', 'source-layer': 'water', paint: { 'fill-color': '#a9cbe3' } },
      { id: 'waterway', type: 'line', source: 'vector', 'source-layer': 'waterway', paint: { 'line-color': '#a9cbe3', 'line-width': 1.5 } },
      {
        id: 'paths',
        type: 'line',
        source: 'vector',
        'source-layer': 'transportation',
        filter: ['match', ['get', 'class'], ['path', 'track'], true, false],
        paint: { 'line-color': '#a8a294', 'line-width': 1.2, 'line-dasharray': [3, 2] },
      },
      {
        id: 'roads-casing',
        type: 'line',
        source: 'vector',
        'source-layer': 'transportation',
        filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'], true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#cfcac0',
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 12, 1.5, 18, 22],
        },
      },
      {
        id: 'roads',
        type: 'line',
        source: 'vector',
        'source-layer': 'transportation',
        filter: ['match', ['get', 'class'], ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service'], true, false],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffffff',
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 12, 0.7, 18, 18],
        },
      },
    );
  }

  if (buildings) {
    style.layers.push({
      id: 'buildings',
      type: 'fill-extrusion',
      source: 'vector',
      'source-layer': 'building',
      minzoom: 13,
      filter: ['!=', ['get', 'hide_3d'], true],
      paint: {
        'fill-extrusion-color': satellite ? '#d9d6cf' : '#d7d2c8',
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 6],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': satellite ? 0.65 : 0.92,
      },
    });
  }
  return style;
}
