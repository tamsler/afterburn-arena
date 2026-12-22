import { defineConfig } from '@playwright/test';

/** Runs the production build in the installed Chrome, on the real GPU. */
export default defineConfig({
  testDir: 'tests/browser',
  timeout: 60_000,
  fullyParallel: true,
  workers: 4,
  use: {
    baseURL: 'http://localhost:4199',
    channel: 'chrome',
    viewport: { width: 1280, height: 720 },
    launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] },
  },
  webServer: {
    command: 'pnpm build && pnpm preview --port 4199 --strictPort',
    url: 'http://localhost:4199',
    timeout: 60_000,
  },
});
