import { useState, type DragEvent } from 'react';
import { PUBLIC_BUILD } from '../config';
import { DEMOS } from '../core/demo';
import { ACCEPTED } from '../core/parse';
import { ThemeToggle } from './theme';

interface Props {
  busy: boolean;
  error: string;
  onFile: (file: File) => void;
  onDemo: (id: keyof typeof DEMOS) => void;
}

export default function Landing({ busy, error, onFile, onDemo }: Props) {
  const [over, setOver] = useState(false);
  // iOS greys out .gpx and .fit files when a filter is set, so only filter where there is a mouse.
  const accept = window.matchMedia('(pointer: fine)').matches ? ACCEPTED : undefined;
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <main className="landing" onDrop={drop} onDragOver={(e) => (e.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)}>
      <div className="corner">
        <ThemeToggle />
      </div>
      <h1>RunVis</h1>
      <p className="muted">Turn a run or walk into a 3D flythrough.</p>
      <label className={over ? 'drop over' : 'drop'}>
        <input
          type="file"
          accept={accept}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
            e.target.value = '';
          }}
        />
        <strong>{busy ? 'Reading…' : 'Choose a file'}</strong>
        <span className="muted">or drop it here · GPX, TCX or FIT</span>
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <details className="guide">
        <summary>How to export from Strava</summary>
        <ol>
          <li>On the Strava website, open your activity.</li>
          <li>Click the <b>•••</b> button on the left.</li>
          <li>
            Choose <b>Export Original</b> (the file your watch recorded, often .fit) or <b>Export GPX</b>.
          </li>
          <li>Open the downloaded file here.</li>
        </ol>
        <img
          src={`${import.meta.env.BASE_URL}strava-export.png`}
          alt="Strava activity page with the ••• menu open, showing Export GPX and Export Original"
          width="660"
          height="790"
          loading="lazy"
        />
      </details>
      <p className="muted">
        No file to hand? Try a{' '}
        <button className="link" onClick={() => onDemo('park')}>park loop</button> or a{' '}
        <button className="link" onClick={() => onDemo('mountain')}>mountain walk</button>.
      </p>
      <p className="fine">
        Your file never leaves this device. Map tiles are fetched from public services, which can see roughly which
        area you view.
        {PUBLIC_BUILD ? 'Weather is looked up' : 'Location and weather are looked up'} only if you switch {PUBLIC_BUILD ? 'it' : 'them'} on.
      </p>
      <p className="fine links">
        <a href="https://github.com/JosephCodemard/RunVis">Source code</a>
        <a href="./third-party-licenses.txt">Licences</a>
      </p>
    </main>
  );
}
