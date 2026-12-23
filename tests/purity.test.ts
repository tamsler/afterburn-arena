import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/** The simulation, bots and practice rules must be able to run on a server, so they may not touch the browser. */
it.each(['src/sim', 'src/bots', 'src/practice'])('%s has no rendering, browser, clock or unseeded randomness', (dir) => {
  for (const file of readdirSync(dir)) {
    const code = readFileSync(join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    for (const [, from] of code.matchAll(/(?:from|import)\s*\(?\s*['"`]([^'"`]+)['"`]/g)) {
      expect(from, `${file} imports ${from}`).toMatch(dir === 'src/sim' ? /^\.\// : /^\.\/|^\.\.\/sim\//);
    }
    expect(code, file).not.toMatch(/Math\.random|Date\b|performance\.|\bwindow\b|\bdocument\b|navigator|requestAnimationFrame/);
  }
});
