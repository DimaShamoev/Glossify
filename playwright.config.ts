import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  // The first run downloads a language pack.
  timeout: 8 * 60_000,
  workers: 1,
  reporter: 'list',
});
