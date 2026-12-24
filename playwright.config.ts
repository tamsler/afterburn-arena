import { defineConfig } from '@playwright/test';

/** Runs the production build in the installed Chrome, on the real GPU. */
export default defineConfig({
  testDir: 'tests/browser',
  globalSetup: './tests/browser/setup.ts',
  timeout: 60_000,
  fullyParallel: true,
  workers: 4,
  use: {
    baseURL: 'http://localhost:4199',
    viewport: { width: 1280, height: 720 },
  },
  // `BROWSERS=all` also runs everything in Firefox and WebKit, once Playwright has installed them.
  projects: [
    {
      name: 'chrome',
      use: {
        channel: 'chrome',
        launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] },
      },
    },
    ...(process.env.BROWSERS === 'all' ? (['firefox', 'webkit'] as const).map((browserName) => ({
      name: browserName, use: { browserName },
    })) : []),
  ],
  webServer: [
    {
      command: 'pnpm build && pnpm preview --port 4199 --strictPort',
      url: 'http://localhost:4199',
      timeout: 60_000,
    },
    // The page for measuring sounds is not part of the game, so it is built apart from it.
    {
      command: 'pnpm vite build dev --outDir ../node_modules/.cache/sounds --emptyOutDir && pnpm vite preview dev --outDir ../node_modules/.cache/sounds --port 4198 --strictPort',
      url: 'http://localhost:4198',
      timeout: 60_000,
    },
  ],
});
