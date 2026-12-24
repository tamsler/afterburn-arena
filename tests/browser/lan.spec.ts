import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { silence, test as base, watch } from './helpers';

interface Server { url: string; stop(): Promise<void> }

/** A server of its own for each test. `setup` can hold messages back, and make a short match that is always the same. */
const test = base.extend<{ setup: { LAN_LAG?: string; LAN_SEED?: string; LAN_SECONDS?: string }; server: Server; join: (name?: string) => Promise<Page>; other: Page }>({
  setup: [{}, { option: true }],
  server: async ({ setup }, use, info) => {
    const child: ChildProcess = spawn(process.execPath, ['node_modules/.cache/lan/host/main.js'], {
      env: { ...process.env, LAN_PORT: String(4300 + info.parallelIndex * 10), ...setup }, stdio: ['ignore', 'pipe', 'inherit'],
    });
    let said = '';
    while (!said.includes('Ctrl+C')) said += String((await once(child.stdout!, 'data'))[0]);
    let stopped = false;
    const stop = async () => { if (stopped) return; stopped = true; const gone = once(child, 'exit'); child.kill(); await gone; };
    await use({ url: said.match(/http:\/\/localhost:\d+\//)![0], stop });
    await stop();
  },
  /** Opens the page of the second player, on a computer of their own as far as the browser can tell. */
  other: async ({ browser }, use) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    await silence(page);
    const errors = watch(page);
    await use(page);
    expect(errors).toEqual([]);
    await context.close();
  },
});

const open = async (page: Page, url: string) => {
  await page.goto(`${url}?debug`);
  await page.waitForFunction(() => window.game?.mode === 'menu');
};
const choose = (page: Page) => page.getByRole('button', { name: 'Two players' }).click();
const playing = (page: Page) => page.waitForFunction(() => window.game.mode === 'match' && !!window.game.lan);
/** Both players in a match, the first of them Blue. */
const both = async (blue: Page, orange: Page, url: string) => {
  await Promise.all([open(blue, url), open(orange, url)]);
  await choose(blue);
  await expect(blue.getByRole('heading', { name: 'Waiting for the other player' })).toBeVisible();
  await choose(orange);
  await Promise.all([playing(blue), playing(orange)]);
};
const kickedOff = (page: Page) => page.waitForFunction(() => window.game.match.phase === 'play', null, { timeout: 15_000 });

test('two pages play the same match, each in their own car', async ({ page, other, server }) => {
  await open(page, server.url);
  await choose(page);
  await expect(page.locator('.address').first()).toHaveText(/^http:\/\/[\d.]+:\d+\/$/);
  await both(page, other, server.url);
  await expect(page.locator('#menu')).toBeHidden();
  await expect(other.locator('#menu')).toBeHidden();
  expect(await page.evaluate(() => window.game.player)).toBe(0);
  expect(await other.evaluate(() => window.game.player)).toBe(1);
  await expect(page.locator('.tag')).toHaveText('Opponent');
  await Promise.all([kickedOff(page), kickedOff(other)]);

  await other.keyboard.down('KeyW');
  await other.waitForFunction(() => window.game.match.cars[1].vel.z < -5);
  await page.waitForFunction(() => window.game.match.cars[1].vel.z < -5);
  expect(await page.evaluate(() => Math.abs(window.game.match.cars[0].vel.z))).toBeLessThan(1);
  // The camera of Orange looks the other way, from behind its own car.
  const camera = (p: Page) => p.evaluate(() => {
    const { world: { camera: c }, match: { cars }, player } = window.game as unknown as { world: { camera: { position: { z: number } } }; match: { cars: { pos: { z: number } }[] }; player: number };
    return c.position.z - cars[player].pos.z;
  });
  expect(await camera(page)).toBeLessThan(0);
  expect(await camera(other)).toBeGreaterThan(0);
  await other.keyboard.up('KeyW');
});

test('a tap of jump is one jump on both screens', async ({ page, other, server }) => {
  await both(page, other, server.url);
  await Promise.all([kickedOff(page), kickedOff(other)]);
  for (const p of [page, other]) await p.evaluate(() => {
    const game = window.game as unknown as { react(e: { type: string }): void; jumps: number };
    const { react } = game;
    game.jumps = 0;
    game.react = function count(e, ...rest: []) { if (e.type === 'jump') game.jumps++; react.call(game, e, ...rest); };
  });
  await page.keyboard.press('Space');
  for (const p of [page, other]) await p.waitForFunction(() => (window.game as unknown as { jumps: number }).jumps === 1);
  await page.waitForTimeout(400);
  for (const p of [page, other]) expect(await p.evaluate(() => (window.game as unknown as { jumps: number }).jumps)).toBe(1);
});

test.describe('a short match', () => {
  // With this kickoff, a car that boosts straight ahead scores against one that stands still.
  test.use({ setup: { LAN_SEED: '3', LAN_SECONDS: '2' } });
  test('has the same result for both, seen from either side', async ({ page, other, server }) => {
    await both(page, other, server.url);
    for (const key of ['KeyW', 'KeyJ']) await other.keyboard.down(key);
    await expect(other.locator('.call')).toContainText('You scored', { timeout: 40_000 });
    await expect(page.locator('.call')).toContainText('Opponent scored');
    await expect(other.getByRole('heading', { name: 'Victory' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Defeat' })).toBeVisible();
    for (const p of [page, other]) await expect(p.locator('.final')).toHaveText('0after overtime1');
    const numbers = (p: Page) => p.locator('tbody td').allTextContents();
    expect(await numbers(page)).toEqual(await numbers(other));
    await expect(page.locator('tbody th')).toHaveText(['You', 'Opponent']);
    await expect(other.locator('tbody th')).toHaveText(['Opponent', 'You']);
    // The result stays when the other player leaves.
    await other.getByRole('button', { name: 'Main menu' }).click();
    await other.waitForFunction(() => window.game.mode === 'menu' && !window.game.lan);
    await page.waitForTimeout(300);
    await expect(page.getByRole('heading', { name: 'Defeat' })).toBeVisible();
  });
});

/** Milliseconds from pressing the key for driving until a frame has been drawn in which the car does so, on average. */
const reaction = (page: Page) => page.evaluate(async () => {
  const game = window.game as unknown as { lastFrame: { cars: { throttle: number }[] }; player: number };
  const wait = (ms: number) => new Promise((done) => { setTimeout(done, ms); });
  const key = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', key: 'w', bubbles: true }));
  /** Until the picture shows the car with or without throttle. */
  const shows = async (on: boolean) => {
    for (let i = 0; i < 120; i++) {
      if (game.lastFrame.cars[game.player].throttle > 0 === on) return;
      await new Promise((done) => { requestAnimationFrame(done); });
    }
    throw new Error('The car did not react');
  };
  const times: number[] = [];
  for (let i = 0; i < 24; i++) {
    // At any moment between two frames.
    await wait(60 + i * 1.7);
    const start = performance.now();
    key('keydown');
    await shows(true);
    times.push(performance.now() - start);
    key('keyup');
    await shows(false);
  }
  return times.reduce((a, b) => a + b) / times.length;
});

test.describe('with 10 ms to the server and back', () => {
  test.use({ setup: { LAN_LAG: '5-5.01' } });
  test('a car reacts within 100 ms, and as quickly for both', async ({ page, other, server }, info) => {
    await both(page, other, server.url);
    await Promise.all([kickedOff(page), kickedOff(other)]);
    // One after the other, as only the window in front gets the full frame rate.
    await page.bringToFront();
    const blue = await reaction(page);
    await other.bringToFront();
    const orange = await reaction(other);
    await page.evaluate(() => { (window.game as unknown as { toMenu(): void }).toMenu(); });
    await page.bringToFront();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await kickedOff(page);
    const alone = await reaction(page);
    const text = `Blue ${blue.toFixed(0)} ms, Orange ${orange.toFixed(0)} ms, against bots ${alone.toFixed(0)} ms`;
    info.annotations.push({ type: 'reaction', description: text });
    console.log(text);
    expect(blue).toBeLessThan(100);
    expect(orange).toBeLessThan(100);
    expect(Math.abs(blue - orange)).toBeLessThan(15);
  });
});

for (const [name, dir] of [['the public page', 'dist'], ['the page of the server', 'node_modules/.cache/lan/page']] as const) {
  test(`${name} ${dir === 'dist' ? 'has nothing of' : 'offers'} a match between two people`, async ({ page, server, baseURL }) => {
    const code = readdirSync(join(dir, 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(dir, 'assets', f), 'utf8')).join('');
    expect(existsSync(dir)).toBe(true);
    const lan = dir !== 'dist';
    expect(code.includes('WebSocket')).toBe(lan);
    expect(code.includes('Two players')).toBe(lan);
    await open(page, lan ? server.url : `${baseURL}/`);
    await expect(page.getByRole('button', { name: 'Two players' })).toHaveCount(lan ? 1 : 0);
    // All rows fit without scrolling.
    expect(await page.locator('#menu').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
  });
}
