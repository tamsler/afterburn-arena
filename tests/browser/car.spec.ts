import { expect, type Page } from '@playwright/test';
import type { Look } from '../../src/looks';
import { addPad, alone, tap, test, until } from './helpers';

const KEY = 'afterburn-arena:settings';
const open = async (page: Page) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
};
const choose = (page: Page, name: string) => page.locator('#menu button', { hasText: name }).click();
const play = (page: Page) => page.getByRole('button', { name: 'Play', exact: true }).click();
const value = (page: Page, key: string) => page.locator(`[data-key=${key}] output`);

/** The parts of the world that a test looks into. */
interface Inside {
  seats: { team: number; look: Look }[];
  effects: { later: unknown[]; flashes: unknown[]; waves: unknown[]; chunks: unknown[] };
  renderer: { info: { programs: unknown[] } };
}
const looks = (page: Page) => page.evaluate(() => (window.game.world as unknown as Inside).seats.map((s) => s.look));
const shot = (page: Page) => page.evaluate(() => (window.game as unknown as { preview: { shot: string } | null }).preview?.shot ?? null);
/** Lights that are drawn, and shader programs in use. */
const cost = (page: Page) => page.evaluate(() => {
  let lights = 0;
  window.game.world.scene.traverseVisible((o) => { if ('isLight' in o) lights++; });
  return { lights, programs: (window.game.world as unknown as Inside).renderer.info.programs.length };
});
/** Remember every goal explosion: how many stages it still had to come, right after it went off. */
const watchGoals = (page: Page) => page.evaluate(() => {
  const w = window.game.world;
  const event = w.event.bind(w);
  Object.assign(window, { goals: [] });
  w.event = (e, frame, by) => {
    const r = event(e, frame, by);
    if (e.type === 'goal') (window as unknown as { goals: number[] }).goals.push((w as unknown as Inside).effects.later.length);
    return r;
  };
});
const goals = (page: Page) => page.evaluate(() => (window as unknown as { goals: number[] }).goals);

const ORIGINAL = { body: 'vesper', paint: 'azure', accent: 'steel', trail: 'jet', blast: 'shockwave' };
const MINE = { body: 'quill', paint: 'teal', accent: 'pink', trail: 'helix', blast: 'fireworks' };

test('chooses a look with the keyboard, the mouse or a gamepad, and goes back', async ({ page }) => {
  await addPad(page);
  await open(page);
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('#menu h2')).toHaveText('Your car');
  await page.keyboard.press('ArrowRight');
  await expect(value(page, 'body')).toHaveText('Bruin');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowLeft');
  await expect(value(page, 'paint')).toHaveText('Violet');
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu h1')).toBeVisible();

  await choose(page, 'Your car');
  await page.locator('[data-key=accent] [data-step="1"]').click();
  await expect(value(page, 'accent')).toHaveText('White');
  await page.locator('[data-key=trail] [data-step="-1"]').click();
  await expect(value(page, 'trail')).toHaveText('Pulse');
  await choose(page, 'Back');
  await expect(page.locator('#menu h1')).toBeVisible();

  await page.mouse.move(1200, 700);
  await choose(page, 'Your car');
  await page.mouse.move(1200, 700);
  await tap(page, 12); // up, from Body round to Back
  await tap(page, 12);
  await tap(page, 15);
  await expect(value(page, 'blast')).toHaveText('Fireworks');
  await tap(page, 1);
  await expect(page.locator('#menu h1')).toBeVisible();
  expect(await page.evaluate(() => { const { body, paint, accent, trail, blast } = window.game.settings; return { body, paint, accent, trail, blast }; }))
    .toEqual({ body: 'bruin', paint: 'violet', accent: 'white', trail: 'pulse', blast: 'fireworks' });
});

test('puts the look on the player\'s car and on no other, everywhere, and keeps it', async ({ page }) => {
  await page.addInitScript(([key, look]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, look); }, [KEY, JSON.stringify({ ...MINE, mode: 2 })]);
  await open(page);
  const bots = [ORIGINAL, { ...ORIGINAL, body: 'bruin' }, { ...ORIGINAL, body: 'bruin' }, ORIGINAL];
  const home = async () => { await page.keyboard.press('Escape'); await choose(page, 'Quit to menu'); };
  expect(await looks(page)).toEqual(bots);
  await choose(page, 'Your car');
  expect(await looks(page)).toEqual([MINE, ...bots.slice(1)]);
  await page.keyboard.press('Escape');
  expect(await looks(page)).toEqual(bots);

  await play(page); // 2v2, with the same teams as the match behind the menu
  await page.waitForFunction(() => window.game.mode === 'match');
  expect(await looks(page)).toEqual([MINE, ...bots.slice(1)]);
  await home();
  expect(await looks(page)).toEqual(bots);
  await page.locator('[data-key=mode] [data-step="1"]').click();
  await play(page); // 1v1
  await page.waitForFunction(() => window.game.match.cars.length === 2);
  expect(await looks(page)).toEqual([MINE, ORIGINAL]);
  await home();
  await choose(page, 'Free play');
  await page.waitForFunction(() => window.game.mode === 'practice');
  expect(await looks(page)).toEqual([MINE]);
  await home();
  await choose(page, 'Training');
  await choose(page, 'Saves');
  await page.waitForFunction(() => window.game.mode === 'practice');
  expect(await looks(page)).toEqual([MINE]);
  await home();
  expect(await looks(page)).toEqual(bots);

  await choose(page, 'Your car');
  await page.locator('[data-key=paint] [data-step="1"]').click();
  await expect(value(page, 'paint')).toHaveText('Cobalt');
  await page.reload();
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await choose(page, 'Your car');
  await expect(value(page, 'paint')).toHaveText('Cobalt');
  await expect(value(page, 'body')).toHaveText('Quill');
});

test('changes looks without building shaders or changing the number of lights', async ({ page }) => {
  await open(page);
  await page.waitForTimeout(300);
  // Everything a car, a boost or an explosion needs is ready before the screen is first opened.
  const start = await cost(page);
  const { lights } = start;
  await choose(page, 'Your car');
  await page.waitForTimeout(200);
  expect((await cost(page)).lights).toBe(lights);
  const all = async (rounds: number) => {
    for (let r = 0; r < rounds; r++) for (const key of ['body', 'paint', 'accent', 'trail', 'blast']) {
      await page.locator(`[data-key=${key}] [data-step="1"]`).click();
      await page.waitForTimeout(40);
    }
  };
  await all(10);
  await page.waitForTimeout(700);
  expect(await cost(page)).toEqual({ lights, programs: start.programs });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  expect(await cost(page)).toEqual({ lights, programs: start.programs });
});

test('stops the match behind the menu, and leaves nothing behind', async ({ page }) => {
  await open(page);
  await page.waitForFunction(() => window.game.match.tick > 60);
  await watchGoals(page);
  await choose(page, 'Your car');
  const tick = await page.evaluate(() => window.game.match.tick);
  expect(await shot(page)).toBe('car');
  await page.locator('[data-key=blast]').hover();
  await expect.poll(() => shot(page)).toBe('blast');
  await expect.poll(() => goals(page)).toHaveLength(1);
  expect(await page.evaluate(() => window.game.match.tick)).toBe(tick);
  await page.keyboard.press('Escape');
  const left = await page.evaluate(() => {
    const { later, flashes, waves, chunks } = (window.game.world as unknown as Inside).effects;
    const { uExcite } = (window.game.world as unknown as { arena: { shared: { uExcite: { value: number } } } }).arena.shared;
    return [...[later, flashes, waves, chunks].map((l) => l.length), uExcite.value];
  });
  expect(left).toEqual([0, 0, 0, 0, 0]);
  await page.waitForFunction((t) => window.game.match.tick > t, tick);
  expect(await page.evaluate((t) => window.game.match.tick - t, tick)).toBeLessThan(120);
});

test('does not set off an explosion when the mouse only crosses that row', async ({ page }) => {
  await open(page);
  await choose(page, 'Your car');
  await watchGoals(page);
  const at = async (row: string) => (await page.locator(row).boundingBox())!;
  const trail = await at('[data-key=paint]');
  const back = await at('#menu button:has-text("Back")');
  await page.mouse.move(trail.x + 60, trail.y + 10);
  await page.mouse.move(back.x + 60, back.y + 20, { steps: 12 });
  await page.waitForTimeout(900);
  expect(await goals(page)).toEqual([]);
  expect(await shot(page)).toBe('car');
});

test('keeps the car clear of the menu, and works in a narrow window', async ({ page }) => {
  await open(page);
  await choose(page, 'Your car');
  await page.mouse.move(1200, 700);
  const panel = (await page.locator('.rows').boundingBox())!;
  for (const row of ['body', 'trail']) {
    if (row === 'trail') { for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown'); await expect.poll(() => shot(page)).toBe('trail'); }
    for (let i = 0; i < 12; i++) {
      await page.evaluate((x) => { (window.game as unknown as { preview: { turn: number } }).preview.turn = x; }, i * 0.55);
      await page.waitForTimeout(50);
      const [left, right] = await page.evaluate(() => {
        const car = window.game.world.cars[0].group;
        const xs = [-0.43, 0.43].flatMap((x) => [-0.65, 0.65].flatMap((z) => [-0.3, 0.33].map((y) => {
          const p = car.position.clone().set(x, y, z).applyMatrix4(car.matrixWorld);
          return window.game.world.project(p).x;
        })));
        return [Math.min(...xs), Math.max(...xs)];
      });
      expect(left).toBeGreaterThan(panel.x + panel.width);
      expect(right).toBeLessThan(1280);
    }
  }
  await page.setViewportSize({ width: 520, height: 720 });
  await page.locator('[data-key=paint] [data-step="1"]').click();
  await expect(value(page, 'paint')).toHaveText('Ice');
  await choose(page, 'Back');
  await expect(page.locator('#menu h1')).toBeVisible();
});

test('plays the chosen explosion for the player\'s goal and its replay, and not for others', async ({ page }) => {
  await page.addInitScript(([key, look]) => localStorage.setItem(key, look), [KEY, JSON.stringify(MINE)]);
  await open(page);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.mode === 'match');
  await watchGoals(page);
  const score = async (end: 1 | -1) => {
    await alone(page);
    await until(page, 'play');
    await page.evaluate((e) => {
      const m = window.game.match;
      m.lastTouch = e > 0 ? [0, null] : [null, 1];
      Object.assign(m.ball.pos, { x: 0, y: 1, z: 48 * e });
      m.ball.vel = { x: 0, y: 0, z: 20 * e };
    }, end);
    await until(page, 'replay');
    await until(page, 'countdown');
  };
  await score(1);
  const mine = await goals(page);
  expect(mine).toHaveLength(2); // live and replay
  expect(Math.min(...mine)).toBeGreaterThan(3);
  await score(-1);
  expect((await goals(page)).slice(2)).toEqual([0, 0]);
});

test('uses the chosen explosion at both ends in free play, but not for a shot let in during training', async ({ page }) => {
  await page.addInitScript(([key, look]) => localStorage.setItem(key, look), [KEY, JSON.stringify(MINE)]);
  await open(page);
  await choose(page, 'Free play');
  await page.waitForFunction(() => window.game.mode === 'practice');
  await watchGoals(page);
  for (const [i, z] of [53, -53].entries()) {
    await page.waitForFunction(() => window.game.match.phase === 'play');
    await page.evaluate((to) => { Object.assign(window.game.match.ball.pos, { x: 0, y: 1, z: to }); }, z);
    await expect.poll(() => goals(page)).toHaveLength(i + 1);
  }
  expect(Math.min(...await goals(page))).toBeGreaterThan(3);
  await page.keyboard.press('Escape');
  await choose(page, 'Quit to menu');
  await choose(page, 'Training');
  await choose(page, 'Saves');
  await page.waitForFunction(() => window.game.mode === 'practice');
  await page.waitForTimeout(600);
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(100);
  await page.keyboard.up('KeyS');
  await page.evaluate(() => { Object.assign(window.game.match.ball.pos, { x: 0, y: 1, z: -53 }); });
  await expect.poll(() => goals(page)).toHaveLength(3);
  expect((await goals(page))[2]).toBe(0);
});

// The picture is slightly older than the newest step, which once made rings and flashes vanish before they were drawn.
test('draws the rings and the flash of a goal in live play', async ({ page }) => {
  await open(page);
  await choose(page, 'Free play');
  await page.waitForFunction(() => window.game.mode === 'practice');
  const drawn = await page.evaluate(() => new Promise<number[]>((done) => {
    const w = window.game.world;
    const { event, render } = w;
    let frames = -1;
    w.event = (e, ...rest) => { if (e.type === 'goal') frames = 0; return event.call(w, e, ...rest); };
    w.render = (...a) => {
      render.apply(w, a);
      if (frames >= 0 && ++frames === 3) { const { waves, flashes } = (w as unknown as Inside).effects; done([waves.length, flashes.length]); }
    };
    Object.assign(window.game.match.ball.pos, { x: 0, y: 1, z: 53 });
  }));
  expect(drawn[0]).toBeGreaterThan(4);
  expect(drawn[1]).toBeGreaterThan(0);
});

test('a look can be chosen while storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await open(page);
  await choose(page, 'Your car');
  await page.locator('[data-key=body] [data-step="1"]').click();
  await page.keyboard.press('Escape');
  await choose(page, 'Free play');
  await page.waitForFunction(() => window.game.mode === 'practice');
  expect((await looks(page))[0].body).toBe('bruin');
});
