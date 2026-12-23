import { useState } from 'react';
import { DEMOS, demoGPX } from '../core/demo';
import { parseFile, parseGPX } from '../core/parse';
import { buildTrack } from '../core/track';
import type { RawActivity } from '../core/types';
import Landing from './Landing';
import Viewer from './Viewer';

export default function App() {
  const [activity, setActivity] = useState<RawActivity | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async (read: () => Promise<RawActivity>) => {
    setBusy(true);
    setError('');
    try {
      const next = await read();
      buildTrack(next); // fail here, with a message, if the file is unusable
      setActivity(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that file.');
    } finally {
      setBusy(false);
    }
  };

  if (activity) return <Viewer activity={activity} onClose={() => setActivity(null)} />;
  return (
    <Landing
      busy={busy}
      error={error}
      onFile={(file) => load(() => parseFile(file))}
      onDemo={(id) => load(async () => parseGPX(demoGPX(DEMOS[id])))}
    />
  );
}
