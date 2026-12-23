import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'public.spec.ts',
  timeout: 240_000,
  workers: 1,
  use: {
    baseURL: 'http://localhost:4318',
    // Installed Chrome: it has the H.264 encoder that bundled Chromium lacks.
    ...devices['Desktop Chrome'],
    channel: 'chrome',
  },
  webServer: {
    command: 'npm run build && npm run preview -- --port 4318 --strictPort',
    url: 'http://localhost:4318',
    reuseExistingServer: false,
  },
});
