/**
 * Optional place name and weather for the start of a run. Both services are free and keyless, are only
 * contacted when switched on, and are sent a position rounded to about 1 km.
 */
import { PUBLIC_BUILD } from '../config';
import type { Units } from './format';

export interface Weather {
  temperature: number; // °C
  wind: number; // km/h
  code: number;
}

const round = (v: number) => v.toFixed(2);

/** Results are remembered so each place is looked up once, as the services ask. */
async function cached<T>(key: string, load: () => Promise<T | null>): Promise<T | null> {
  try {
    const saved = localStorage.getItem(key);
    if (saved) return JSON.parse(saved) as T;
  } catch {
    // No storage: just look it up.
  }
  const value = await load();
  if (value !== null) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Not remembered this time.
    }
  }
  return value;
}

export function placeName(address: Record<string, string | undefined>): string {
  const local = address.neighbourhood ?? address.suburb ?? address.village ?? address.hamlet;
  const wider = address.town ?? address.city ?? address.municipality ?? address.county ?? address.state;
  return [...new Set([local, wider].filter(Boolean))].join(', ');
}

/** Nominatim (OpenStreetMap). Usage policy: https://operations.osmfoundation.org/policies/nominatim/ */
export function lookupPlace(lat: number, lon: number): Promise<string | null> {
  if (PUBLIC_BUILD) return Promise.resolve(null);
  return cached(`runvis.place.${round(lat)},${round(lon)}`, async () => {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&lat=${round(lat)}&lon=${round(lon)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Location lookup failed.');
    const data = (await response.json()) as { address?: Record<string, string> };
    return placeName(data.address ?? {}) || null;
  });
}

/** Open-Meteo: conditions for the hour the run started. Free for non-commercial use (CC BY 4.0). */
export function lookupWeather(lat: number, lon: number, time: number): Promise<Weather | null> {
  const nearest = new Date(Math.round(time / 3_600_000) * 3_600_000).toISOString();
  return cached(`runvis.weather.${round(lat)},${round(lon)},${nearest.slice(0, 13)}`, async () => {
    const day = nearest.slice(0, 10);
    // The forecast service holds recent weeks; older runs come from the archive.
    const old = Date.now() - time > 80 * 86_400_000;
    const base = old ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
    const response = await fetch(
      `${base}?latitude=${round(lat)}&longitude=${round(lon)}&start_date=${day}&end_date=${day}&timezone=UTC&hourly=temperature_2m,weather_code,wind_speed_10m`,
    );
    if (!response.ok) throw new Error('No weather available for that date.');
    const { hourly } = await response.json();
    const i = (hourly.time as string[]).indexOf(nearest.slice(0, 16));
    if (i < 0 || hourly.temperature_2m[i] === null) return null;
    return { temperature: hourly.temperature_2m[i], wind: hourly.wind_speed_10m[i], code: hourly.weather_code[i] };
  });
}

/** WMO weather codes. */
export function describeCode(code: number): string {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code <= 48) return 'Fog';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Showers';
  if (code <= 86) return 'Snow showers';
  return 'Thunderstorm';
}

export function formatWeather(w: Weather, units: Units): string {
  const metric = units === 'km';
  const temperature = metric ? `${Math.round(w.temperature)}°C` : `${Math.round(w.temperature * 1.8 + 32)}°F`;
  const wind = metric ? `${Math.round(w.wind)} km/h` : `${Math.round(w.wind / 1.609344)} mph`;
  return `${temperature} · ${describeCode(w.code)} · Wind ${wind}`;
}
