import { expect, type Page } from '@playwright/test';
import { start, test, until } from './helpers';

/** What the renderer shows the arena with. */
const look = (page: Page) => page.evaluate(() => {
  const { world } = window.game as unknown as { world: { renderer: { toneMappingExposure: number; info: { programs: unknown[] } }; scene: { environment: { uuid: string } }; arena: { shared: { uGroundA: { value: { g: number } }; uCover: { value: number } } } } };
  return {
    green: world.arena.shared.uGroundA.value.g, cover: world.arena.shared.uCover.value,
    exposure: world.renderer.toneMappingExposure, room: world.scene.environment.uuid, programs: world.renderer.info.programs.length,
  };
});
const pick = (page: Page, step: 1 | -1 = 1) => page.locator(`[data-key=arena] [data-step="${step}"]`).click();

test('the arena changes at once in the menu, is remembered, and builds nothing', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.waitForTimeout(500);
  const night = await look(page);
  await page.locator('#menu button', { hasText: 'Settings' }).click();
  await expect(page.locator('[data-key=arena] output')).toHaveText('Neon');
  await pick(page);
  await expect(page.locator('[data-key=arena] output')).toHaveText('Daylight');
  await page.waitForTimeout(200);
  const day = await look(page);
  expect(day.green).toBeGreaterThan(night.green * 3);
  expect(day.cover).toBe(1);
  expect(day.exposure).not.toBe(night.exposure);
  expect(day.room).not.toBe(night.room);
  expect(day.programs).toBe(night.programs);

  await page.reload();
  await page.waitForFunction(() => window.game?.mode === 'menu');
  expect(await look(page)).toMatchObject({ green: day.green, cover: 1, exposure: day.exposure });
  await page.locator('#menu button', { hasText: 'Settings' }).click();
  await expect(page.locator('[data-key=arena] output')).toHaveText('Daylight');
});

test('a paused match goes on where it was in another arena', async ({ page }) => {
  await start(page);
  await until(page, 'play');
  await page.evaluate(() => { window.game.match.score = [2, 1]; });
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  const state = () => page.evaluate(() => {
    const { match: m, world } = window.game;
    const { ground } = (world as unknown as { effects: { ground: { marks: { count: number } } } }).effects;
    return JSON.stringify({ score: m.score, clock: m.clock, ball: m.ball.pos, cars: m.cars.map((c) => c.pos), marks: ground.marks.count });
  });
  /** How far bloom and the dark edges of the view are from what the arena asks for. */
  const lens = () => page.evaluate(() => {
    const w = window.game.world as unknown as { bloom: { threshold: number }; lens: { uniforms: { uVignette: { value: number } } }; theme: { bloomFrom: number; vignette: number } };
    return [w.bloom.threshold - w.theme.bloomFrom, w.lens.uniforms.uVignette.value - w.theme.vignette];
  });
  /** Dust and clods that were thrown up and not cleared away. */
  const loose = () => page.evaluate(() => {
    type Part = { capacity: number; start: { getW(i: number): number } };
    const { ground } = (window.game.world as unknown as { effects: { ground: { dust: Part; clods: Part } } }).effects;
    return [ground.dust, ground.clods].reduce((n, p) => n + Array.from({ length: p.capacity }, (_, i) => p.start.getW(i)).filter((born) => born > -1000).length, 0);
  });
  const before = await state();
  expect(await loose()).toBeGreaterThan(0);
  await page.locator('#menu button', { hasText: 'Settings' }).click();
  await pick(page);
  await page.waitForTimeout(200);
  expect(await state()).toBe(before);
  expect((JSON.parse(before) as { marks: number }).marks).toBeGreaterThan(0);
  expect((await look(page)).cover).toBe(1);
  expect(await loose()).toBe(0);
  expect(await lens()).toEqual([0, 0]);
  // A change of quality rebuilds much of the picture, which must not bring the old arena back.
  await page.locator('[data-key=quality] [data-step="-1"]').click();
  await page.waitForTimeout(100);
  expect(await lens()).toEqual([0, 0]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForFunction((t) => window.game.match.clock < t, JSON.parse(before).clock as number);
  expect((await look(page)).cover).toBe(1);
});

test('every arena looks different, and none builds anything new', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.waitForTimeout(500);
  await page.locator('#menu button', { hasText: 'Settings' }).click();
  const seen = [await look(page)];
  for (const name of ['Daylight', 'Dunes', 'Aurora']) {
    await pick(page);
    await expect(page.locator('[data-key=arena] output')).toHaveText(name);
    await page.waitForTimeout(150);
    seen.push(await look(page));
  }
  for (const part of ['green', 'room'] as const) expect(new Set(seen.map((s) => s[part])).size, part).toBe(4);
  expect(new Set(seen.map((s) => s.programs)).size).toBe(1);
});

test('the same match goes the same way in every arena', async ({ page }) => {
  await start(page);
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyJ');
  const ends = await page.evaluate(() => {
    const game = window.game as unknown as { update(dt: number): void; start(): void; settings: { arena: string }; world: { setArena(id: string): void }; match: typeof window.game.match };
    const update = game.update.bind(game);
    // From here on time passes only in this test, in equal steps.
    game.update = () => {};
    const random = Math.random;
    const out: Record<string, string> = {};
    for (const arena of ['neon', 'daylight', 'dunes', 'aurora']) {
      let s = 7;
      Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
      game.settings.arena = arena;
      game.world.setArena(arena);
      game.start();
      game.match.timer = 0.01;
      const from = game.match.cars.map((c) => ({ ...c.pos }));
      const far = from.map(() => 0);
      for (let i = 0; i < 240; i++) {
        update(1 / 60);
        game.match.cars.forEach((c, n) => { far[n] = Math.max(far[n], Math.hypot(c.pos.x - from[n].x, c.pos.z - from[n].z)); });
      }
      const { ball, cars, score, clock, pads } = game.match;
      if (Math.min(...far) < 5) throw new Error('A car did not move');
      out[arena] = JSON.stringify({ ball, cars, score, clock, pads });
    }
    Math.random = random;
    return out;
  });
  for (const arena of ['daylight', 'dunes', 'aurora']) expect(ends[arena], arena).toBe(ends.neon);
});

test('all settings fit into a small window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.locator('#menu button', { hasText: 'Settings' }).click();
  for (const height of [720, 762]) {
    await page.setViewportSize({ width: 1280, height });
    const room = await page.locator('#menu').evaluate((m) => m.clientHeight - m.scrollHeight);
    expect(room).toBeGreaterThanOrEqual(0);
    await expect(page.locator('#menu button', { hasText: 'Back' })).toBeInViewport({ ratio: 1 });
  }
});
