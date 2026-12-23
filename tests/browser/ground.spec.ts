import { expect, type Page } from '@playwright/test';
import { alone, start, test, until } from './helpers';

/** The parts of the marks on the floor that a test looks into. */
interface Inside { effects: { ground: { marks: { count: number; filled: number; capacity: number; data: { array: Float32Array } } } } }
/** Marks on the floor at the moment shown, all marks that are kept, and scorched patches among them. */
const floor = (page: Page) => page.evaluate(() => {
  const m = (window.game.world as unknown as Inside).effects.ground.marks;
  let patches = 0;
  for (let i = 0; i < m.filled; i++) if (m.data.array[i * 16 + 15] === 2) patches++;
  return { count: m.count, kept: m.filled, patches, capacity: m.capacity };
});
/** Slide sideways across the middle of the field. */
const slide = async (page: Page) => {
  await page.evaluate(() => {
    const c = window.game.match.cars[0];
    Object.assign(c.pos, { x: -10, y: 0.3, z: 20 });
    c.rot = { x: 0, y: 0, z: 0, w: 1 };
    c.vel = { x: 12, y: 0, z: 8 };
  });
  await page.keyboard.down('KeyK');
  await expect.poll(async () => (await floor(page)).count).toBeGreaterThan(20);
  await page.keyboard.up('KeyK');
};

test('marks stay after a goal, are shown as they were in its replay, and are gone in a rematch', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await slide(page);
  await page.evaluate(() => {
    const m = window.game.match;
    Object.assign(m.ball.pos, { x: 0, y: 1, z: 48 });
    m.ball.vel = { x: 0, y: 0, z: 20 };
    m.lastTouch = [0, null];
  });
  await until(page, 'goal');
  await expect.poll(async () => (await floor(page)).patches).toBe(1);
  await page.waitForFunction(() => window.game.playback !== null);
  const during = await floor(page);
  expect(during.count).toBeLessThan(during.kept);
  await until(page, 'countdown');
  const later = await floor(page);
  expect(later).toMatchObject({ kept: during.kept, patches: 1 });

  await page.keyboard.press('Escape');
  await page.locator('#menu button', { hasText: 'Restart match' }).click();
  await until(page, 'countdown');
  expect(await floor(page)).toMatchObject({ count: 0, kept: 0 });
});

test('marks stay when the quality changes', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await slide(page);
  await page.keyboard.press('Escape');
  const before = await floor(page);
  await page.locator('#menu button', { hasText: 'Settings' }).click();
  await page.locator('[data-key=quality] [data-step="-1"]').click();
  const now = await floor(page);
  expect(now.capacity).not.toBe(before.capacity);
  expect(now.kept).toBe(before.kept);
});

test('trying goal explosions in the menu leaves no patches', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.locator('#menu button', { hasText: 'Your car' }).click();
  await page.locator('[data-key=blast]').hover();
  await expect.poll(async () => (await floor(page)).patches).toBe(1);
  await page.keyboard.press('Escape');
  expect((await floor(page)).patches).toBe(0);
});
