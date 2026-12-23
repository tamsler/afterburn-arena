import { expect, type Page } from '@playwright/test';
import { start, test, until } from './helpers';

/** The size of the match, and what is drawn of it. */
const seen = (page: Page) => page.evaluate(() => {
  type Mesh = { geometry?: { attributes: { position?: { count: number; getX(i: number): number; getZ(i: number): number } } } };
  const { match, world } = window.game as unknown as { match: typeof window.game.match; world: {
    renderer: { info: { programs: unknown[]; memory: { geometries: number; textures: number } } };
    arena: { shared: { uHalf: { value: { x: number; y: number } } }; group: { children: { children: Mesh[] }[] }; goals: { ends: { group: { position: { z: number } } }[] } };
  } };
  const floor = (world.arena.group.children[0].children[0]).geometry!.attributes.position!;
  let wide = 0, long = 0;
  for (let i = 0; i < floor.count; i++) { wide = Math.max(wide, floor.getX(i)); long = Math.max(long, floor.getZ(i)); }
  const { memory, programs } = world.renderer.info;
  return {
    size: match.config.size, pads: match.pads.length, floor: [Math.round(wide), Math.round(long)], half: world.arena.shared.uHalf.value.x,
    built: [memory.geometries, memory.textures, programs.length],
  };
});
const STANDARD = { size: 'standard', pads: 44, floor: [40, 51], half: 40 };
const LARGE = { size: 'large', pads: 66, floor: [48, 61], half: 48 };
const button = (page: Page, name: string) => page.locator('#menu button', { hasText: name });
const change = (page: Page) => page.locator('[data-key=size] [data-step="1"]').click();
const menu = async (page: Page) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.waitForTimeout(300);
};

test('the size changes at once behind the menu, is remembered, and leaves nothing behind', async ({ page }) => {
  await menu(page);
  expect(await seen(page)).toMatchObject(STANDARD);
  await button(page, 'Settings').click();
  await expect(page.locator('[data-key=size] output')).toHaveText('Standard');
  await expect(page.locator('.hint.size')).toHaveCount(0);
  await change(page);
  await expect(page.locator('[data-key=size] output')).toHaveText('Large');
  await page.waitForTimeout(200);
  const first = await seen(page);
  expect(first).toMatchObject(LARGE);
  for (let i = 0; i < 10; i++) { await change(page); await page.waitForTimeout(60); }
  await page.waitForTimeout(200);
  expect(await seen(page)).toEqual(first);

  await page.reload();
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.waitForTimeout(200);
  expect(await seen(page)).toMatchObject(LARGE);
});

test('an unknown saved size becomes Standard', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('afterburn-arena:settings', JSON.stringify({ size: 'huge', arena: 'dunes' })));
  await menu(page);
  expect(await seen(page)).toMatchObject(STANDARD);
  await button(page, 'Settings').click();
  await expect(page.locator('[data-key=arena] output')).toHaveText('Dunes');
});

test('a paused match keeps its size, and a restart or rematch takes the new one', async ({ page }) => {
  await start(page);
  await until(page, 'play');
  await page.keyboard.press('Escape');
  const ball = () => page.evaluate(() => JSON.stringify([window.game.match.ball.pos, window.game.match.clock]));
  const before = await ball();
  await button(page, 'Settings').click();
  await expect(page.locator('.hint.size')).toHaveText('A new arena size applies from the next start.');
  await change(page);
  await page.waitForTimeout(150);
  expect(await ball()).toBe(before);
  expect(await seen(page)).toMatchObject(STANDARD);
  await page.keyboard.press('Escape');
  await button(page, 'Resume').click();
  await page.waitForTimeout(150);
  expect(await seen(page)).toMatchObject(STANDARD);

  await page.keyboard.press('Escape');
  await button(page, 'Restart').click();
  await page.waitForTimeout(150);
  expect(await seen(page)).toMatchObject(LARGE);

  await page.keyboard.press('Escape');
  await button(page, 'Settings').click();
  await change(page);
  await page.keyboard.press('Escape');
  await button(page, 'Resume').click();
  await page.evaluate(() => { const m = window.game.match; m.score = [1, 0]; m.clock = 0.05; m.timer = 0.01; });
  await expect(button(page, 'Rematch')).toBeVisible({ timeout: 15_000 });
  expect(await seen(page)).toMatchObject(LARGE);
  await page.waitForTimeout(700);
  await button(page, 'Rematch').click();
  await page.waitForTimeout(150);
  expect(await seen(page)).toMatchObject(STANDARD);
});

test('free play uses the chosen size, and training the standard one', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('afterburn-arena:settings', JSON.stringify({ size: 'large' })));
  await menu(page);
  await button(page, 'Free play').click();
  await page.waitForTimeout(150);
  expect(await seen(page)).toMatchObject(LARGE);
  await page.keyboard.press('Escape');
  await button(page, 'Quit to menu').click();

  await button(page, 'Training').click();
  await page.locator('#menu button').first().click();
  await page.waitForTimeout(150);
  expect(await seen(page)).toMatchObject(STANDARD);
  await page.keyboard.press('Escape');
  await button(page, 'Settings').click();
  await expect(page.locator('.hint.size')).toHaveText('Training always uses the Standard size.');
  await page.keyboard.press('Escape');
  await button(page, 'Quit to menu').click();
  await page.waitForTimeout(150);
  expect(await seen(page)).toMatchObject(LARGE);

  await button(page, 'Play').first().click();
  await page.waitForFunction(() => window.game.mode === 'match');
  expect(await seen(page)).toMatchObject(LARGE);
});

test('all settings fit into a small window during a paused match', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await start(page);
  await page.keyboard.press('KeyM');
  await page.keyboard.press('Escape');
  await button(page, 'Settings').click();
  for (const height of [720, 762]) {
    await page.setViewportSize({ width: 1280, height });
    for (const part of ['.hint.size', '.hint.sound', '#menu .rows > :last-child']) await expect(page.locator(part)).toBeInViewport({ ratio: 1 });
    expect(await page.locator('#menu').evaluate((m) => m.clientHeight - m.scrollHeight)).toBeGreaterThanOrEqual(0);
  }
});
