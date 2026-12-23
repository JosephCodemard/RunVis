import { defineConfig } from '@playwright/test';
import base from './playwright.config';

/** Checks the build that is published to the website. */
export default defineConfig({
  ...base,
  testIgnore: [],
  testMatch: 'public.spec.ts',
  webServer: {
    command: 'npm run build:public && npm run preview -- --port 4318 --strictPort',
    url: 'http://localhost:4318',
    reuseExistingServer: false,
  },
});
