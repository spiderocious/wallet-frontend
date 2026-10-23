import { defineConfig } from '@playwright/test';

// The wallet stack must be running: web on :4174 (proxying :8081), or set
// WALLET_WEB and WALLET_API to a deployment. `pnpm preview` serves the real
// production build with its service worker, which is what we want to prove.
export default defineConfig({
  testDir: './tests',
  timeout: 900_000, // live runs cross a real network; local runs finish in a third of this
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'report' }]],
  outputDir: 'artifacts/raw',
  use: {
    headless: true,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'wallet', testMatch: /wallet\.spec\.ts/ }],
});
