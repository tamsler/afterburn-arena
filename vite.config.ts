import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

/** The commit that is built, or nothing outside a Git repository. */
function commit(): string {
  try { return execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; }
}

export default defineConfig({
  // Relative asset paths, so the build works from any folder on a static host.
  base: './',
  // Read by src/version.ts.
  define: { __VERSION__: JSON.stringify(pkg.version), __COMMIT__: JSON.stringify(commit()) },
  // The bundle includes three.js, whose license asks for its notice to be published with it.
  build: { chunkSizeWarningLimit: 900, license: { fileName: 'licenses.md' } },
  test: { include: ['tests/*.test.ts'], testTimeout: 60_000 },
});
