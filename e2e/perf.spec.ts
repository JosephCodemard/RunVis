import { expect, test } from '@playwright/test';

/** A marathon recorded every second must still redraw quickly enough to play smoothly. */
test('handles a marathon-length file', async ({ page }) => {
  const start = Date.UTC(2026, 0, 1);
  const points = Array.from({ length: 14_000 }, (_, i) => {
    const a = (i / 14_000) * Math.PI * 2;
    return `<trkpt lat="${51.5 + 0.06 * Math.sin(a)}" lon="${-0.12 + 0.095 * Math.cos(a)}"><ele>20</ele><time>${new Date(start + i * 1000).toISOString()}</time></trkpt>`;
  });
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({
    name: 'marathon.gpx',
    mimeType: 'application/gpx+xml',
    buffer: Buffer.from(`<gpx><trk><trkseg>${points.join('')}</trkseg></trk></gpx>`),
  });
  await page.getByRole('button', { name: 'Play' }).click();
  await page.waitForTimeout(5000);
  const fps = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let frames = 0;
        const begin = performance.now();
        requestAnimationFrame(function tick(now) {
          frames++;
          if (now - begin < 3000) requestAnimationFrame(tick);
          else resolve(frames / ((now - begin) / 1000));
        });
      }),
  );
  console.log(`marathon playback: ${fps.toFixed(0)} fps`);
  expect(fps).toBeGreaterThan(20);
});
