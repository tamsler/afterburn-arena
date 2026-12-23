import { expect, type Page } from '@playwright/test';
import { ARENAS } from '../../src/arenas';
import { alone, start, test, until } from './helpers';

/** The parts of the goals that a test looks into. Orange's goal, which the player attacks, is number 1. */
interface Inside {
  arena: { goals: { reactions: { uniforms: Record<'uNear' | 'uAge' | 'uTurn' | 'uRun', { value: number[] }> }; group: { traverse(f: (o: { visible: boolean }) => void): void } } };
  renderer: { info: { programs: unknown[] } };
  setArena(id: string): void;
}
const goal = (page: Page) => page.evaluate(() => {
  const u = (window.game.world as unknown as Inside).arena.goals.reactions.uniforms;
  return { near: u.uNear.value[1], age: u.uAge.value[1], turn: u.uTurn.value[1], run: u.uRun.value[1], other: u.uAge.value[0] };
});
const inDunes = (page: Page) => page.addInitScript(() => {
  if (!localStorage.getItem('afterburn-arena:settings')) localStorage.setItem('afterburn-arena:settings', JSON.stringify({ arena: 'dunes' }));
});
/** Longer than any show lasts. */
const OVER = 20;

test('a goal reacts to a shot, puts on its show, repeats it in the replay, and is calm at kickoff', async ({ page }) => {
  await inDunes(page);
  await start(page);
  await alone(page);
  await until(page, 'play');
  expect(await goal(page)).toMatchObject({ near: 0 });
  await page.evaluate(() => {
    const m = window.game.match;
    Object.assign(m.ball.pos, { x: 0, y: 1, z: 38 });
    m.ball.vel = { x: 0, y: 0, z: 22 };
    m.lastTouch = [0, null];
  });
  await page.waitForFunction(() => (window.game.world as unknown as Inside).arena.goals.reactions.uniforms.uNear.value[1] > 0.3);
  await until(page, 'goal');
  await expect.poll(async () => (await goal(page)).age).toBeLessThan(2);
  expect((await goal(page)).other).toBeGreaterThan(OVER);

  // Nothing moves during a pause.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(100);
  const paused = await goal(page);
  expect(paused.age).toBeLessThan(OVER);
  await page.waitForTimeout(300);
  expect(await goal(page)).toEqual(paused);
  await page.keyboard.press('Escape');

  // The replay begins before the goal, so the show starts again.
  await page.waitForFunction(() => window.game.playback !== null);
  await page.waitForFunction((t) => (window.game.world as unknown as Inside).arena.goals.reactions.uniforms.uAge.value[1] > t, OVER);
  await page.waitForFunction(() => (window.game.world as unknown as Inside).arena.goals.reactions.uniforms.uAge.value[1] < 1);
  expect(await page.evaluate(() => window.game.playback !== null)).toBe(true);

  await until(page, 'countdown');
  await expect.poll(async () => (await goal(page)).age).toBeGreaterThan(OVER);
  expect((await goal(page)).near).toBe(0);
});

test('quitting in the middle of a show ends it, though the scene behind the menu has more cars', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await page.evaluate(() => {
    const m = window.game.match;
    Object.assign(m.ball.pos, { x: 0, y: 1, z: 48 });
    m.ball.vel = { x: 0, y: 0, z: 25 };
  });
  await until(page, 'goal');
  await expect.poll(async () => (await goal(page)).age).toBeLessThan(2);
  await page.keyboard.press('Escape');
  await page.locator('#menu button', { hasText: 'Quit to menu' }).click();
  await page.waitForTimeout(100);
  expect((await goal(page)).age).toBeGreaterThan(OVER);
});

test('trying a goal explosion on the "Your car" screen starts the show, and leaving ends it', async ({ page }) => {
  await inDunes(page);
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.locator('#menu button', { hasText: 'Your car' }).click();
  await page.locator('[data-key=blast] [data-step="1"]').click();
  await expect.poll(async () => (await goal(page)).age).toBeLessThan(2);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await goal(page)).age).toBeGreaterThan(OVER);
});

test('changing the arena with a goal in view shows other goals and builds nothing', async ({ page }) => {
  await start(page);
  await until(page, 'play');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const state = () => page.evaluate(() => {
    const w = window.game.world as unknown as Inside;
    let shown = '';
    w.arena.goals.group.traverse((o) => { shown += +o.visible; });
    return { shown, programs: w.renderer.info.programs.length };
  });
  const neon = await state();
  const seen = new Set([neon.shown]);
  for (const id of [...Object.keys(ARENAS).reverse(), 'dunes']) {
    await page.evaluate((a) => (window.game.world as unknown as Inside).setArena(a), id);
    await page.waitForTimeout(100);
    const now = await state();
    expect(now.programs).toBe(neon.programs);
    seen.add(now.shown);
  }
  expect(seen.size).toBe(Object.keys(ARENAS).length);
});

for (const arena of Object.keys(ARENAS)) test(`no pixel of a goal in ${arena} is infinitely bright, wherever it is seen from`, async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 560 });
  await page.addInitScript((a) => localStorage.setItem('afterburn-arena:settings', JSON.stringify({ arena: a })), arena);
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.waitForTimeout(300);
  const bad = await page.evaluate(async () => {
    type Args = Parameters<typeof window.game.world.render>;
    const w = window.game.world as unknown as Inside & {
      render(...a: Args): void; renderer: { readRenderTargetPixels(t: unknown, x: number, y: number, w: number, h: number, to: Uint16Array): void };
      composer: { renderTarget1: unknown; renderTarget2: unknown; passes: { render(...a: unknown[]): void }[] };
    };
    const render = w.render.bind(w);
    let frame: Args[0] | undefined;
    w.render = (f) => { frame ??= structuredClone(f); };
    while (!frame) await new Promise((r) => { requestAnimationFrame(r); });
    const [W, H] = [1000, 560];
    const pixels = new Uint16Array(W * H * 4);
    let seed = 3;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
    const found: number[] = [];
    let lit = 0;
    const { uAge, uNear } = w.arena.goals.reactions.uniforms;
    // Places from which it happened: almost in line with a wall inside the goal.
    const places = [
      [7.317, 2.877, -27.956, -3.356, 7.189, 53, 91.17], [8.892, 5.756, 22.474, 5.834, 7.483, 53, 94.92], [-9.996, 6.157, 3.44, 1.66, 6.149, -53, 72.49],
    ];
    for (let i = 0; i < 120; i++) {
      const [x, y, z, lx, ly, lz, fov] = places[i % places.length];
      const near = i < places.length ? 0 : 0.2;
      frame.time = 20 + i;
      // Every other time in the middle of a show, with a shot on its way.
      uAge.value.fill(i % 2 ? (i % 32) / 10 : 99);
      uNear.value.fill(i % 4 > 1 ? 1 : 0);
      render(frame, 0, { pos: { x: x + rnd() * near, y: y + rnd() * near, z: z + rnd() * near }, look: { x: lx, y: ly, z: lz }, up: { x: 0, y: 1, z: 0 }, fov });
      const { renderTarget1: scene, renderTarget2: other, passes } = w.composer;
      passes[0].render(w.renderer, other, scene, 0, false);
      w.renderer.readRenderTargetPixels(scene, 0, 0, W, H, pixels);
      if (pixels.some((v, k) => k % 4 !== 3 && v > 0)) lit++;
      // A half float with all bits of its exponent set is infinite or not a number.
      if (pixels.some((v, k) => k % 4 !== 3 && (v & 0x7c00) === 0x7c00)) found.push(i);
    }
    return { found, lit };
  });
  // Black pictures would mean that nothing was read.
  expect(bad).toEqual({ found: [], lit: 120 });
});
