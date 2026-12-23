import { expect, test, type Page } from '@playwright/test';
import { FitBaseType, FitEncoder } from 'fit-file-parser/encoder';

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
});
test.afterEach(() => expect(errors).toEqual([]));

const position = (page: Page) => page.getByRole('slider', { name: 'Position' });

test('plays, pauses and scrubs a demo run', async ({ page }) => {
  await page.getByRole('button', { name: 'park loop' }).click();
  await expect(page.getByRole('heading', { name: 'Park loop' })).toBeVisible();
  await page.getByRole('button', { name: 'Play' }).click();
  await expect.poll(async () => Number(await position(page).inputValue())).toBeGreaterThan(0.5);
  await page.getByRole('button', { name: 'Pause' }).click();
  const paused = await position(page).inputValue();
  await page.waitForTimeout(500);
  expect(await position(page).inputValue()).toBe(paused);
  await position(page).fill('20');
  await expect(position(page)).toHaveValue('20');
});

test('changes camera, colour, source and shape, and remembers them', async ({ page }) => {
  await page.getByRole('button', { name: 'mountain walk' }).click();
  for (const [group, name] of [['Camera', 'Orbit'], ['Camera', 'Overhead'], ['Camera', 'Smart pan'], ['Tail colour', 'Heart rate'], ['Tail colour', 'Gradient'], ['Shape', '1:1']]) {
    const button = page.getByRole('group', { name: group }).getByRole('button', { name, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
  await page.getByText('Advanced').click();
  const sharp = page.getByRole('group', { name: 'Map source' }).getByRole('button', { name: 'Satellite, sharp' });
  await sharp.click();
  await page.getByRole('slider', { name: /Hide start/ }).fill('200');

  await page.reload();
  await page.getByRole('button', { name: 'mountain walk' }).click();
  await expect(page.getByRole('button', { name: '1:1' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByText('Advanced').click();
  await expect(sharp).toHaveAttribute('aria-pressed', 'true');
  const box = (await page.locator('.stage').boundingBox())!;
  expect(box.width).toBeCloseTo(box.height, 0);
});

test('opens a FIT file', async ({ page }) => {
  const encoder = new FitEncoder();
  for (let i = 0; i < 200; i++) {
    encoder.writeMessage(20, [
      { number: 253, size: 4, baseType: FitBaseType.Uint32, value: 1_100_000_000 + i },
      { number: 0, size: 4, baseType: FitBaseType.Sint32, value: Math.round(((51.5 + i * 3e-5) * 2 ** 31) / 180) },
      { number: 1, size: 4, baseType: FitBaseType.Sint32, value: Math.round((-0.16 * 2 ** 31) / 180) },
    ]);
  }
  await page.locator('input[type=file]').setInputFiles({ name: 'watch_run.fit', mimeType: 'application/octet-stream', buffer: Buffer.from(encoder.close()) });
  await expect(page.getByRole('heading', { name: 'watch run' })).toBeVisible();
});

test('reports a bad file', async ({ page }) => {
  await page.locator('input[type=file]').setInputFiles({ name: 'bad.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from('nonsense') });
  await expect(page.getByRole('alert')).toContainText('XML');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true });

  test('keeps the preview visible while changing settings', async ({ page }) => {
    await page.screenshot({ path: 'test-results/phone-landing.png' });
    await page.getByRole('button', { name: 'park loop' }).click();
    await expect(page.getByRole('button', { name: 'Export' })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Play' })).toBeInViewport();
    await position(page).fill('12');
    await page.waitForTimeout(5000);
    await page.screenshot({ path: 'test-results/phone.png' });
    await page.getByRole('button', { name: 'Settings' }).click();
    // The preview resizes a frame after the panel opens.
    const panel = (await page.locator('.panel').boundingBox())!;
    await expect
      .poll(async () => {
        const stage = (await page.locator('.stage').boundingBox())!;
        return stage.y + stage.height - panel.y;
      })
      .toBeLessThanOrEqual(1);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'test-results/phone-settings.png' });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('works sideways', async ({ page }) => {
    await page.setViewportSize({ width: 760, height: 360 });
    await page.getByRole('button', { name: 'park loop' }).click();
    await expect(page.getByRole('button', { name: 'Play' })).toBeInViewport();
    await page.waitForTimeout(3000);
    await page.screenshot({ path: 'test-results/phone-sideways.png' });
  });
});

for (const [format, width, height] of [['9:16', 1080, 1920], ['16:9', 1920, 1080]] as const) {
  test(`exports a ${format} MP4`, async ({ page }) => {
    await page.getByRole('button', { name: 'park loop' }).click();
    await page.getByRole('button', { name: '15 s' }).click();
    await page.getByRole('button', { name: format, exact: true }).click();
    await page.getByRole('button', { name: 'Export' }).click();
    await expect(page.getByRole('link', { name: 'Download MP4' })).toBeVisible({ timeout: 200_000 });
    const video = page.locator('video');
    await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBe(width);
    expect(await video.evaluate((v: HTMLVideoElement) => v.videoHeight)).toBe(height);
    expect(await video.evaluate((v: HTMLVideoElement) => v.duration)).toBeCloseTo(15, 1);
    const bytes = await video.evaluate(async (v: HTMLVideoElement) => (await (await fetch(v.src)).blob()).size);
    expect(bytes).toBeLessThan(30_000_000);
  });
}

test('cancels an export', async ({ page }) => {
  await page.getByRole('button', { name: 'park loop' }).click();
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});
