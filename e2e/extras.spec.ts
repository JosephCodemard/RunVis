import { expect, test, type Page } from '@playwright/test';

/** The lookups are faked so the tests do not load the public services. */
async function fakeServices(page: Page) {
  const calls = { place: [] as string[], weather: [] as string[] };
  const headers = { 'access-control-allow-origin': '*' };
  await page.route(/nominatim\.openstreetmap\.org/, (route) => {
    calls.place.push(route.request().url());
    return route.fulfill({ json: { address: { suburb: 'Testville', city: 'Sampleton' } }, headers });
  });
  await page.route(/open-meteo\.com/, (route) => {
    calls.weather.push(route.request().url());
    const day = new URL(route.request().url()).searchParams.get('start_date');
    const time = Array.from({ length: 24 }, (_, h) => `${day}T${String(h).padStart(2, '0')}:00`);
    const fill = (v: number) => time.map(() => v);
    return route.fulfill({ json: { hourly: { time, temperature_2m: fill(14), weather_code: fill(61), wind_speed_10m: fill(12) } }, headers });
  });
  return calls;
}

test('looks up location and weather only when asked, with a rounded position', async ({ page }) => {
  const calls = await fakeServices(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'park loop' }).click();
  await page.waitForTimeout(500);
  expect(calls.place.length + calls.weather.length).toBe(0);

  await page.getByRole('button', { name: 'Location', exact: true }).click();
  await expect(page.getByLabel('Location text')).toHaveValue('Testville, Sampleton');
  await page.getByRole('button', { name: 'Weather', exact: true }).click();
  await expect.poll(() => calls.weather.length).toBe(1);
  expect(calls.place[0]).toContain('lat=51.51&lon=-0.18');
  expect(calls.weather[0]).toContain('latitude=51.51&longitude=-0.18');

  const graph = page.getByRole('group', { name: 'Graph (up to two)' });
  for (const name of ['Pace', 'Heart rate', 'Elevation']) await graph.getByRole('button', { name }).click();
  await expect(graph.locator('[aria-pressed=true]')).toHaveText(['Heart rate', 'Elevation']);

  await page.getByRole('button', { name: '9:16' }).click();
  await page.getByRole('slider', { name: 'Position' }).fill('14');
  await page.waitForTimeout(4000);
  await page.screenshot({ path: 'test-results/extras.png' });
});

test('switches between light and dark themes and remembers', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.screenshot({ path: 'test-results/light-landing.png' });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: 'park loop' }).click();
  await page.getByText('Advanced').click();
  await page.getByRole('slider', { name: 'Position' }).fill('12');
  await page.waitForTimeout(4000);
  await page.screenshot({ path: 'test-results/light-viewer.png' });
});

for (const mode of ['Smart pan', 'Follow']) {
  test(`${mode} camera on the mountain`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'mountain walk' }).click();
    await page.getByRole('button', { name: mode }).click();
    for (const at of [7, 13, 20]) {
      await page.getByRole('slider', { name: 'Position' }).fill(String(at));
      await page.waitForTimeout(3500);
      await page.screenshot({ path: `test-results/mountain-${mode.split(' ')[0]}-${at}.png` });
    }
  });
}

test('shows how to export from Strava', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto('/');
  await page.getByText('How to export from Strava').click();
  const image = page.getByRole('img', { name: /Strava activity page/ });
  await expect(image).toBeVisible();
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(660);
  await page.screenshot({ path: 'test-results/guide.png', fullPage: true });
});
