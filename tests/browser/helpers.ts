import { expect, test as base, type Page } from '@playwright/test';
import type { Game } from '../../src/game';

declare global { interface Window { game: Game } }

/** Every test fails if the page logs an error. */
export const test = base.extend<{ errors: string[] }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e.stack)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
});

export const phase = (page: Page) => page.evaluate(() => window.game.match.phase);
export const until = (page: Page, name: string) => page.waitForFunction((n) => window.game.match.phase === n, name, { timeout: 15_000 });
export const start = async (page: Page) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.mode === 'match');
};
/** Skip the countdown and take the bots out, so that a test is not at their mercy. */
export const alone = (page: Page) => page.evaluate(() => {
  const m = window.game.match;
  m.timer = 0.01;
  for (const c of m.cars.slice(m.config.teamSize)) { c.demolished = true; c.respawn = 999; }
});
/** A pretend gamepad. `tap` presses one of its buttons. */
export const addPad = (page: Page) => page.addInitScript(() => {
  const pad = {
    connected: true, mapping: 'standard', id: 'Test pad', index: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })),
  };
  Object.assign(window, { setPad: (i: number, v: number) => { pad.buttons[i] = { pressed: v > 0, value: v, touched: v > 0 }; } });
  navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
});
export const tap = async (page: Page, i: number) => {
  for (const v of [1, 0]) {
    await page.evaluate(([n, x]) => (window as unknown as { setPad(n: number, x: number): void }).setPad(n, x), [i, v]);
    await page.waitForTimeout(60);
  }
};
