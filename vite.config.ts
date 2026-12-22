import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset paths, so the build works from any folder on a static host.
  base: './',
  // The bundle includes three.js, whose license asks for its notice to be published with it.
  build: { chunkSizeWarningLimit: 900, license: { fileName: 'licenses.md' } },
  test: { include: ['tests/*.test.ts'], testTimeout: 60_000 },
});
