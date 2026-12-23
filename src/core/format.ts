export type Units = 'km' | 'mi';
const PER: Record<Units, number> = { km: 1000, mi: 1609.344 };

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export function formatPace(speed: number, units: Units): string {
  if (!(speed > 0.4)) return '–:––';
  return formatTime(PER[units] / speed);
}

export const formatDistance = (metres: number, units: Units) => (metres / PER[units]).toFixed(2);
