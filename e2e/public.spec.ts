import { expect, test } from '@playwright/test';

test('the public site never contacts Esri or Nominatim', async ({ page }) => {
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).hostname));
  // Even a setting saved by the full version must not bring Esri back.
  await page.addInitScript(() => localStorage.setItem('runvis.settings.v1', JSON.stringify({ style: { source: 'esri' } })));
  await page.goto('/');
  await page.getByRole('button', { name: 'park loop' }).click();
  await page.getByText('Advanced').click();
  const source = page.getByRole('group', { name: 'Map source' });
  await expect(source.getByRole('button', { name: 'Styled' })).toHaveAttribute('aria-pressed', 'true');
  await expect(source.getByRole('button', { name: /Satellite, sharp.*licensing/ })).toBeDisabled();
  await source.getByRole('button', { name: 'Satellite', exact: true }).click();
  await page.getByRole('button', { name: 'Location', exact: true }).click();
  await expect(page.getByRole('button', { name: /Find location automatically.*licensing/ })).toBeDisabled();
  await page.getByLabel('Location text').fill('Hyde Park, London');
  await page.getByRole('slider', { name: 'Position' }).fill('12');
  await page.waitForTimeout(6000);
  await page.screenshot({ path: 'test-results/public.png' });
  await page.getByRole('button', { name: /Find location/ }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/public-locked.png' });
  await source.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/public-source.png' });

  expect([...hosts]).toContain('tiles.maps.eox.at');
  expect([...hosts].filter((h) => /arcgis|nominatim/.test(h))).toEqual([]);
});

test('publishes the licences of bundled software', async ({ request }) => {
  const response = await request.get('/third-party-licenses.txt');
  expect(await response.text()).toContain('maplibre-gl');
});
