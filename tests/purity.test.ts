import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const BROWSER = /Math\.random|Date\b|performance\.|\bwindow\b|\bdocument\b|navigator|requestAnimationFrame/;
const read = (file: string) => {
  const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  return { code, imports: [...code.matchAll(/(?:from|import)\s*\(?\s*['"`]([^'"`]+)['"`]/g)].map((m) => m[1]) };
};

/** The simulation, bots and practice rules must be able to run on a server, so they may not touch the browser. */
it.each(['src/sim', 'src/bots', 'src/practice'])('%s has no rendering, browser, clock or unseeded randomness', (dir) => {
  for (const file of readdirSync(dir)) {
    const { code, imports } = read(join(dir, file));
    for (const from of imports) expect(from, `${file} imports ${from}`).toMatch(dir === 'src/sim' ? /^\.\// : /^\.\/|^\.\.\/sim\//);
    expect(code, file).not.toMatch(BROWSER);
  }
});

/** What a match between two people is made of on the server and in the page, apart from sockets, timers and drawing. */
it.each(['src/lan/room.ts', 'src/lan/messages.ts', 'src/lan/timeline.ts', 'src/replay/frame.ts', 'src/loop.ts', 'src/looks.ts', 'src/input/latch.ts'])('%s has no rendering, browser, clock or unseeded randomness', (file) => {
  const { code, imports } = read(file);
  for (const from of imports) expect(from).toMatch(/^\.\/(messages|sim\/\w+)$|^\.\.\/(sim\/\w+|replay\/frame|loop|looks|settings|input\/latch)$/);
  expect(code).not.toMatch(BROWSER);
});
