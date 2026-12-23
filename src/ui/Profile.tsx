import { useMemo } from 'react';
import { sampleAt, type Track } from '../core/track';

/** Elevation silhouette, against run time, behind the scrubber. */
export default function Profile({ track, progress }: { track: Track; progress: number }) {
  const path = useMemo(() => {
    const ys = Array.from({ length: 201 }, (_, k) => sampleAt(track, (k / 200) * track.totalTime).ele);
    const lo = Math.min(...ys);
    const span = Math.max(Math.max(...ys) - lo, 20);
    return `M0 40 ${ys.map((y, k) => `L${k} ${36 - ((y - lo) / span) * 32}`).join(' ')} L200 40 Z`;
  }, [track]);

  return (
    <svg viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden>
      <clipPath id="played">
        <rect width={progress * 200} height="40" />
      </clipPath>
      <path d={path} className="profile" />
      <path d={path} className="profile done" clipPath="url(#played)" />
    </svg>
  );
}
