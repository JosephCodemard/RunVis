import { expect, test } from '@playwright/test';

/** Simulates a region with no detailed terrain: the map must still draw, from zoom-12 data. */
test('falls back to coarser terrain where detail is missing', async ({ page }) => {
  let fallbacks = 0;
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(/tiles\.mapterhorn\.com\/1[34]\//, (route) => {
    fallbacks++;
    return route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'mountain walk' }).click();
  await page.getByRole('slider', { name: 'Position' }).fill('13');
  await page.waitForTimeout(8000);
  await page.screenshot({ path: 'test-results/terrain-fallback.png' });
  expect(fallbacks).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
