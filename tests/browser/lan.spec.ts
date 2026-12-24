import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { addPad, silence, tap, test as base, watch } from './helpers';

interface Server { url: string; network: string | undefined; stop(): Promise<void> }

/** A server of its own for each test. `setup` can hold messages back, and make a short match that is always the same. */
const test = base.extend<{ setup: { LAN_LAG?: string; LAN_SEED?: string; LAN_SECONDS?: string }; server: Server; join: (name?: string) => Promise<Page>; other: Page }>({
  setup: [{}, { option: true }],
  server: async ({ setup, page }, use, info) => {
    const child: ChildProcess = spawn(process.execPath, ['node_modules/.cache/lan/host/main.js'], {
      env: { ...process.env, LAN_PORT: String(4300 + info.parallelIndex * 10), ...setup }, stdio: ['ignore', 'pipe', 'inherit'],
    });
    let said = '';
    while (!said.includes('Ctrl+C')) said += String((await once(child.stdout!, 'data'))[0]);
    let stopped = false;
    const stop = async () => { if (stopped) return; stopped = true; const gone = once(child, 'exit'); child.kill(); await gone; };
    await use({ url: said.match(/http:\/\/localhost:\d+\//)![0], network: said.match(/http:\/\/\d[\d.]+:\d+\//)?.[0], stop });
    // Firefox reports an error in a page whose server stops before it has read the last message.
    await page.close();
    await stop();
  },
  /** Opens the page of the second player, on a computer of their own as far as the browser can tell. Closed before the server stops. */
  other: async ({ browser, server: _ }, use) => {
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
/** Until a menu that has come up during play takes keys and clicks. */
const usable = (page: Page) => page.waitForFunction(() => performance.now() > (window.game as unknown as { menu: { guarded: number } }).menu.guarded);
const kickedOff = (page: Page) => page.waitForFunction(() => window.game.match.phase === 'play', null, { timeout: 15_000 });

/** As when another tab comes to the front: no more frames, and no sound. `comeBack` ends it. */
const hide = (page: Page) => page.evaluate(() => {
  window.dispatchEvent(new Event('blur'));
  const { requestAnimationFrame: real } = window;
  let held: FrameRequestCallback | null = null;
  window.requestAnimationFrame = (f) => { held = f; return 0; };
  Object.defineProperty(document, 'hidden', { configurable: true, value: true });
  document.dispatchEvent(new Event('visibilitychange'));
  Object.assign(window, { comeBack: () => {
    window.requestAnimationFrame = real;
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    if (held) real(held);
  } });
});
const comeBack = (page: Page) => page.evaluate(() => { (window as unknown as { comeBack(): void }).comeBack(); });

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
    // A rematch needs both.
    await usable(other);
    await other.getByRole('button', { name: 'Rematch' }).click();
    await expect(other.getByRole('button', { name: 'Rematch' })).toContainText('Waiting for opponent');
    await expect(page.getByRole('button', { name: 'Rematch' })).toContainText('Opponent is ready');
    expect(await page.evaluate(() => window.game.match.phase)).toBe('over');
    // The result stays when the other player leaves. Whoever comes to it is ready for the next match.
    await other.getByRole('button', { name: 'Main menu' }).click();
    await other.waitForFunction(() => window.game.mode === 'menu' && !window.game.lan);
    await expect(page.getByRole('button', { name: 'Rematch' })).toContainText('Opponent has left');
    await expect(page.getByRole('heading', { name: 'Defeat' })).toBeVisible();
    await choose(other);
    await expect(other.getByRole('button', { name: 'Rematch' })).toContainText('Waiting for opponent');
    await expect(page.getByRole('button', { name: 'Rematch' })).toContainText('Opponent is ready');
    // What Blue has chosen by then applies to it.
    await page.evaluate(() => { window.game.settings.size = 'large'; });
    await page.getByRole('button', { name: 'Rematch' }).click();
    for (const p of [page, other]) {
      await p.waitForFunction(() => window.game.match.phase === 'countdown');
      expect(await p.evaluate(() => window.game.match)).toMatchObject({ score: [0, 0], config: { size: 'large' } });
      await expect(p.locator('#menu')).toBeHidden();
      await expect(p.locator('[data-id="orange"]')).toHaveText('0');
    }
    expect(await other.evaluate(() => window.game.settings.size)).toBe('standard');
  });
  test('shows its result to a player who was not looking, and whose opponent has left since', async ({ page, other, server }) => {
    await both(page, other, server.url);
    await Promise.all([kickedOff(page), kickedOff(other)]);
    await hide(page);
    for (const key of ['KeyW', 'KeyJ']) await other.keyboard.down(key);
    await expect(other.getByRole('heading', { name: 'Victory' })).toBeVisible({ timeout: 40_000 });
    await usable(other);
    await other.getByRole('button', { name: 'Main menu' }).click();
    await other.waitForFunction(() => window.game.mode === 'menu');
    await page.waitForTimeout(300);
    await comeBack(page);
    await expect(page.getByRole('heading', { name: 'Defeat' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Rematch' })).toContainText('Opponent has left');
    await expect(page.locator('.call.on')).toHaveCount(0);
  });
});

const tick = (page: Page) => page.evaluate(() => window.game.match.tick);
const throttle = (page: Page, car: number) => page.evaluate((c) => window.game.match.cars[c].throttle, car);

test('a pause is one for both, and either can end it', async ({ page, other, server }) => {
  await both(page, other, server.url);
  await Promise.all([kickedOff(page), kickedOff(other)]);
  await page.keyboard.press('Escape');
  for (const p of [page, other]) await expect(p.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await expect(other.locator('.by')).toHaveText('Your opponent paused the match.');
  await expect(page.locator('.by')).toHaveCount(0);
  for (const p of [page, other]) {
    await expect(p.getByRole('button', { name: 'Leave match' })).toBeVisible();
    await expect(p.getByRole('button', { name: /Restart/ })).toHaveCount(0);
  }
  await page.waitForTimeout(300);
  const stood = await tick(page);
  await page.waitForTimeout(500);
  expect(await tick(page)).toBe(stood);
  expect(await tick(other)).toBe(stood);
  // Settings can be changed meanwhile, and say whose size counts.
  await other.getByRole('button', { name: 'Settings' }).click();
  await expect(other.locator('.hint.size')).toContainText('the Blue player chooses');
  await other.getByRole('button', { name: 'Back' }).click();

  await other.getByRole('button', { name: 'Resume' }).click();
  for (const p of [page, other]) await expect(p.locator('.count')).toHaveText('3');
  await expect(page.locator('#menu')).toBeHidden();
  expect(await tick(page)).toBe(stood);
  for (const p of [page, other]) await p.waitForFunction((t) => window.game.match.tick > t, stood);
  await expect(page.locator('.count')).toHaveText('GO');
});

test('a menu that the other player opens or closes takes no key that was meant for the car', async ({ page, other, server }) => {
  await both(page, other, server.url);
  await Promise.all([kickedOff(page), kickedOff(other)]);
  /** Tap a key in the first frame in which this menu is open. */
  const tapAt = (screen: string, code: string) => page.waitForFunction(([name, key]) => {
    if ((window.game as unknown as { menu: { screen: string } }).menu.screen !== name) return false;
    for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code: key, key: ' ', bubbles: true }));
    return true;
  }, [screen, code], { polling: 'raf' });
  const jump = tapAt('pause', 'Space');
  const click = page.waitForFunction(() => {
    if ((window.game as unknown as { menu: { screen: string } }).menu.screen !== 'pause') return false;
    document.querySelector<HTMLElement>('[data-row="0"]')!.click();
    return true;
  }, null, { polling: 'raf' });
  await page.keyboard.down('KeyW');
  await other.waitForFunction(() => window.game.match.cars[0].throttle === 1);
  await other.keyboard.press('Escape');
  await Promise.all([jump, click]);
  // Pressing it again without letting go is how a held key repeats, which would go up from Resume to the last row.
  for (let i = 0; i < 9; i++) { await page.waitForTimeout(100); await page.keyboard.down('KeyW'); }
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await expect(page.locator('.rows .focus')).toHaveText('Resume');
  await page.keyboard.up('KeyW');
  // Keys pressed anew work as in any menu.
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.rows .focus')).toHaveText('Settings');

  // The match goes on while this player is choosing another key.
  await page.getByRole('button', { name: 'Controls' }).click();
  await page.locator('button[data-name="boost"][data-device="keyboard"]').click();
  await expect(page.locator('td .waiting')).toHaveText('Press a key');
  await other.getByRole('button', { name: 'Resume' }).click();
  await expect(page.locator('#menu')).toBeHidden();
  await page.keyboard.down('KeyW');
  await other.waitForFunction(() => window.game.match.cars[0].throttle === 1);
  await page.keyboard.up('KeyW');
  expect(await page.evaluate(() => window.game.bindings.label('keyboard', 'boost'))).toBe('J');

  const again = tapAt('lan', 'Space');
  await open(other, server.url);
  await again;
  await page.waitForTimeout(700);
  await expect(page.getByRole('heading', { name: 'The other player left' })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Two players' })).toBeVisible();
});

test('looking away lets go of the controls, and does not pause', async ({ page, other, server }) => {
  await both(page, other, server.url);
  await Promise.all([kickedOff(page), kickedOff(other)]);
  await page.keyboard.down('KeyW');
  await other.waitForFunction(() => window.game.match.cars[0].throttle === 1);
  await hide(page);
  await other.waitForFunction(() => window.game.match.cars[0].throttle === 0);
  const [away, there] = [await tick(page), await tick(other)];
  await page.waitForTimeout(10_000);
  expect(await tick(page)).toBeLessThan(away + 20);
  expect(await tick(other)).toBeGreaterThan(there + 900);
  type Inside = { sound: { rig?: { ctx: AudioContext } } };
  expect(await page.evaluate(() => (window.game as unknown as Inside).sound.rig?.ctx.state)).not.toBe('running');
  await page.evaluate(() => {
    const game = window.game as unknown as { react(e: { type: string }): void; seen: string[] };
    const { react } = game;
    game.seen = [];
    game.react = function note(e, ...rest: []) { game.seen.push(e.type); react.call(game, e, ...rest); };
  });
  await comeBack(page);
  await page.waitForTimeout(400);
  expect(Math.abs(await tick(page) - await tick(other))).toBeLessThan(60);
  expect((await page.evaluate(() => (window.game as unknown as { seen: string[] }).seen)).length).toBeLessThan(3);
  await expect(page.locator('#menu')).toBeHidden();
  expect(await throttle(page, 0)).toBe(0);
});

test('a player who reloads gets their car back, and the other one waits', async ({ page, other, server }) => {
  await both(page, other, server.url);
  await Promise.all([kickedOff(page), kickedOff(other)]);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  // Blue, so that being first to join again does not explain it.
  await open(page, server.url);
  await expect(other.getByRole('heading', { name: 'The other player left' })).toBeVisible();
  await expect(other.locator('.address').first()).toBeVisible();
  await other.waitForTimeout(300);
  const stood = await other.evaluate(() => window.game.match);
  await choose(page);
  await playing(page);
  expect(await page.evaluate(() => window.game.player)).toBe(0);
  await Promise.all([page, other].map(async (p) => {
    await expect(p.locator('.count')).toHaveText('3');
    expect(await p.evaluate(() => window.game.match.cars)).toEqual(stood.cars);
    await expect(p.locator('#menu')).toBeHidden();
    await p.waitForFunction((t) => window.game.match.tick > t + 60, stood.tick);
  }));
  // Whoever is left can leave as well, and play on their own.
  await open(page, server.url);
  await expect(other.getByRole('heading', { name: 'The other player left' })).toBeVisible();
  await usable(other);
  await other.getByRole('button', { name: 'Main menu' }).click();
  await other.getByRole('button', { name: 'Play', exact: true }).click();
  await other.waitForFunction(() => window.game.mode === 'match' && !window.game.lan && window.game.player === 0);
  await expect(other.locator('.tag')).not.toHaveText('Opponent');
});

test('a third player is told that the match is full, and can try again', async ({ page, other, server, browser }) => {
  await both(page, other, server.url);
  const context = await browser.newContext();
  const third = await context.newPage();
  await silence(third);
  await open(third, server.url);
  await choose(third);
  await expect(third.getByRole('heading', { name: 'The match is full' })).toBeVisible();
  await other.keyboard.press('Escape');
  await other.getByRole('button', { name: 'Leave match' }).click();
  await expect(page.getByRole('heading', { name: 'The other player left' })).toBeVisible();
  // With the keyboard, as everywhere else.
  await third.keyboard.press('Enter');
  await playing(third);
  expect(await third.evaluate(() => window.game.player)).toBe(1);
  await context.close();
});

test('says when the server has been stopped, and offers to try again', async ({ browser, server }) => {
  // Failing to connect is an error in the console here, so this page is not watched for them.
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  await silence(page);
  await open(page, server.url);
  await choose(page);
  await expect(page.getByRole('heading', { name: 'Waiting for the other player' })).toBeVisible();
  await server.stop();
  await expect(page.getByRole('heading', { name: 'Connection lost' })).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'Connection lost' })).toBeVisible();
  await page.getByRole('button', { name: 'Main menu' }).click();
  await expect(page.getByRole('button', { name: 'Two players' })).toBeVisible();
  await context.close();
});

test('notices a server that has gone silent, and a page from an older version', async ({ page, server }) => {
  let silent = false;
  let old = false;
  await addPad(page);
  await page.routeWebSocket(/\/lan$/, (ws) => {
    const there = ws.connectToServer();
    ws.onMessage((m) => there.send(old ? String(m).replace(/"build":"[^"]*"/, '"build":"old"') : m));
    there.onMessage((m) => { if (!silent) ws.send(m); });
  });
  await open(page, server.url);
  await choose(page);
  await expect(page.getByRole('heading', { name: 'Waiting for the other player' })).toBeVisible();
  silent = true;
  await expect(page.getByRole('heading', { name: 'Connection lost' })).toBeVisible({ timeout: 5500 });
  silent = false;
  old = true;
  // With a gamepad, as everywhere else.
  await tap(page, 0);
  await expect(page.getByRole('heading', { name: 'Reload the page' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reload', exact: true })).toBeVisible();
});

test('both see the look of each other, and Orange stays orange', async ({ page, other, server }) => {
  const looks = [
    { body: 'quill', paint: 'teal', accent: 'lemon', trail: 'helix', blast: 'vortex' },
    { body: 'boulder', paint: 'cobalt', accent: 'pink', trail: 'pulse', blast: 'geyser' },
  ];
  await Promise.all([page, other].map((p, i) => p.addInitScript((look) => localStorage.setItem('afterburn-arena:settings', JSON.stringify(look)), looks[i])));
  await both(page, other, server.url);
  const seen = (p: Page) => p.evaluate(() => (window.game.world as unknown as { looks: unknown[] }).looks);
  for (const p of [page, other]) expect(await seen(p)).toEqual([looks[0], { ...looks[1], paint: 'azure' }]);
  expect(await other.evaluate(() => window.game.settings.paint)).toBe('cobalt');
  expect(await other.evaluate(() => JSON.parse(localStorage.getItem('afterburn-arena:settings')!).paint)).toBe('cobalt');
});

test('says when the browser may not allow gamepads at this address', async ({ page, server, browserName }) => {
  test.skip(!server.network, 'This computer is not connected to a network');
  const note = async (url: string) => {
    await open(page, url);
    await page.getByRole('button', { name: 'Controls' }).click();
    return page.locator('.status').textContent();
  };
  expect(await note(server.url)).not.toContain('Try Chrome');
  // Chrome offers them everywhere. The others may not, and cannot be asked.
  if (browserName === 'chromium') expect(await note(server.network!)).not.toContain('Try Chrome');
  else expect(await note(server.network!)).toContain('Try Chrome');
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
    for (const text of ['Two players', 'Opponent', 'Your opponent', 'Leave match', 'the Blue player', 'Try Chrome']) expect(code.includes(text), text).toBe(lan);
    await open(page, lan ? server.url : `${baseURL}/`);
    await expect(page.getByRole('button', { name: 'Two players' })).toHaveCount(lan ? 1 : 0);
    // All rows fit without scrolling.
    expect(await page.locator('#menu').evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
  });
}
