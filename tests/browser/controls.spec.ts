import { expect, type Page } from '@playwright/test';
import { addPad, alone, start, tap, test, until } from './helpers';

const cell = (page: Page, action: string, device: 'keyboard' | 'gamepad' = 'keyboard') => page.locator(`.keys button[data-name=${action}][data-of=${device}]`);
const status = (page: Page) => page.locator('.status');
const open = async (page: Page) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.getByRole('button', { name: 'Controls' }).click();
};
const assign = async (page: Page, action: string, key: string) => {
  await cell(page, action).click();
  await expect(cell(page, action)).toHaveText('Press a key');
  await page.keyboard.press(key);
};
const me = (page: Page) => page.evaluate(() => { const c = window.game.match.cars[0]; return { throttle: c.throttle, boosting: c.boosting, y: c.pos.y }; });
const muted = (page: Page) => page.evaluate(() => window.game.settings.muted);
const play = async (page: Page) => {
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await alone(page);
  await until(page, 'play');
};

test('changes a key with the keyboard alone, plays with it and keeps it after a reload', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(cell(page, 'boost')).toHaveText('Press a key');
  await page.keyboard.press('KeyT');
  await expect(cell(page, 'boost')).toHaveText('T');
  await expect(status(page)).toContainText('"Boost" is now on T.');
  await page.reload();
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.getByRole('button', { name: 'Controls' }).click();
  await expect(cell(page, 'boost')).toHaveText('T');
  await play(page);
  await page.keyboard.down('KeyJ');
  await page.waitForTimeout(150);
  expect((await me(page)).boosting).toBe(false);
  await page.keyboard.down('KeyT');
  await expect.poll(async () => (await me(page)).boosting).toBe(true);
});

test('swaps, refuses and resets', async ({ page }) => {
  await open(page);
  await assign(page, 'boost', 'KeyK');
  await expect(cell(page, 'slide')).toHaveText('J');
  await expect(status(page)).toContainText('"Powerslide" moved to J');
  await assign(page, 'noseDown', 'KeyL');
  await expect(status(page)).toContainText('Move that first');
  await expect(cell(page, 'noseDown')).toHaveText('W');

  await cell(page, 'jump').click();
  for (const key of ['Control', 'Alt', 'Tab', 'Enter', 'F5', 'CapsLock']) {
    await page.keyboard.press(key);
    await expect(status(page)).toContainText('cannot be used');
    await expect(cell(page, 'jump')).toHaveText('Press a key');
  }
  await page.keyboard.press('Shift');
  await expect(cell(page, 'jump')).toHaveText('Left Shift');

  const reset = page.locator('.rows button').first();
  await reset.click();
  await expect(reset).toHaveText('Press again to reset');
  await cell(page, 'boost').hover(); // thinking better of it
  await expect(reset).toHaveText('Reset to defaults');
  await expect(cell(page, 'jump')).toHaveText('Left Shift');
  await reset.click();
  await reset.click();
  await expect(cell(page, 'jump')).toHaveText('Space');
  await expect(cell(page, 'slide')).toHaveText('K');
});

test('gives the captured key no other effect until it is let go', async ({ page }) => {
  await open(page);
  await cell(page, 'boost').click();
  await page.keyboard.down('KeyM');
  await page.keyboard.down('KeyM'); // the key repeats
  await expect(cell(page, 'boost')).toHaveText('M');
  expect(await muted(page)).toBe(false);
  await page.keyboard.up('KeyM');

  await cell(page, 'camera').click();
  await page.keyboard.down('ArrowDown');
  await page.keyboard.down('ArrowDown');
  await expect(cell(page, 'camera')).toHaveText('Down arrow');
  await expect(cell(page, 'camera')).toHaveClass(/focus/);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.press('ArrowDown'); // in menus it still moves
  await expect(cell(page, 'mute')).toHaveClass(/focus/);
  await page.keyboard.press('KeyJ'); // where the sound switch went
  expect(await muted(page)).toBe(true);
});

test('keeps the old control when canceled', async ({ page }) => {
  await open(page);
  const wait = async () => { await cell(page, 'boost').click(); await expect(cell(page, 'boost')).toHaveText('Press a key'); };
  await wait();
  await page.keyboard.press('Escape');
  await expect(cell(page, 'boost')).toHaveText('J');
  await wait();
  await page.mouse.click(1200, 600);
  await expect(cell(page, 'boost')).toHaveText('J');
  await wait();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(cell(page, 'boost')).toHaveText('J');
  await page.keyboard.press('KeyT');
  await expect(cell(page, 'boost')).toHaveText('J');
  await cell(page, 'boost', 'gamepad').click();
  await expect(status(page)).toContainText('Connect a gamepad');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('changes buttons with a gamepad alone, and menus keep theirs', async ({ page }) => {
  await addPad(page);
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await tap(page, 12); // up, round to Controls
  await tap(page, 0);
  await expect(cell(page, 'forward', 'gamepad')).toHaveClass(/focus/);
  await tap(page, 13); // reverse
  await tap(page, 13); // over the steering rows to jump
  await expect(cell(page, 'jump', 'gamepad')).toHaveClass(/focus/);
  await tap(page, 0);
  await expect(cell(page, 'jump', 'gamepad')).toHaveText('Press a button');
  await tap(page, 1); // B is taken, not "back"
  await expect(cell(page, 'jump', 'gamepad')).toHaveText('B');
  await expect(cell(page, 'boost', 'gamepad')).toHaveText('A');
  await tap(page, 14); // to the keyboard column
  await tap(page, 0);
  await expect(cell(page, 'jump')).toHaveText('Press a key');
  await tap(page, 1); // here B cancels
  await expect(cell(page, 'jump')).toHaveText('Space');
  await tap(page, 1); // and here it goes back
  await tap(page, 0); // Play
  await expect.poll(() => page.evaluate(() => window.game.mode)).toBe('match');
  await alone(page);
  await until(page, 'play');
  const before = (await me(page)).y;
  await tap(page, 1);
  await expect.poll(async () => (await me(page)).y).toBeGreaterThan(before + 0.2);
});

test('shows changed controls in every prompt', async ({ page }) => {
  await addPad(page);
  await open(page);
  await assign(page, 'camera', 'KeyV');
  await assign(page, 'primary', 'KeyT');
  await assign(page, 'jump', 'KeyI');
  await assign(page, 'mute', 'KeyO');
  await page.keyboard.press('KeyO');
  await expect(page.locator('.hint.sound')).toContainText('Press O');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Free play' }).click();
  await expect(page.locator('#hud .cam')).toContainText('V');
  await expect(page.locator('[data-id=key1]')).toHaveText('T');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Controls' }).click();
  await cell(page, 'camera', 'gamepad').click();
  await expect(cell(page, 'camera', 'gamepad')).toHaveText('Press a button');
  await tap(page, 11);
  await expect(cell(page, 'camera', 'gamepad')).toHaveText('Right stick press');
  await tap(page, 1);
  await tap(page, 1);
  await expect(page.locator('#hud .cam')).toContainText('Right stick press');
});

test('changes a control during a match, and skips a replay with the new jump key', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Controls' }).click();
  await assign(page, 'jump', 'KeyI');
  await assign(page, 'forward', 'KeyT');
  await expect(cell(page, 'noseDown')).toHaveText('T');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(100);
  expect((await me(page)).throttle).toBe(0);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyT');
  await expect.poll(async () => (await me(page)).throttle).toBe(1);
  await page.keyboard.up('KeyT');
  await page.evaluate(() => { Object.assign(window.game.match.ball.pos, { x: 0, y: 1, z: 55 }); });
  await page.waitForFunction(() => window.game.playback !== null, undefined, { timeout: 15_000 });
  await expect(page.locator('[data-id=skip]')).toHaveText('I to skip');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Controls' }).click();
  await assign(page, 'jump', 'KeyU');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-id=skip]')).toHaveText('U to skip');
  await page.keyboard.press('Space');
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.game.playback !== null)).toBe(true);
  await page.keyboard.press('KeyU');
  await page.waitForFunction(() => window.game.playback === null);
});

test('passes over controls that are fixed, also with the mouse', async ({ page }) => {
  await addPad(page);
  await open(page);
  await cell(page, 'back', 'gamepad').hover();
  await expect(cell(page, 'back', 'gamepad')).toHaveClass(/focus/);
  await page.locator('.keys tr[data-row="2"] .fixed').hover();
  await expect(cell(page, 'left')).toHaveClass(/focus/);
  await page.keyboard.press('Enter');
  await expect(cell(page, 'left')).toHaveText('Press a key');
  await page.keyboard.press('Escape');
  await page.locator('.keys tr[data-row="2"] .fixed').click(); // nothing to change here
  await expect(cell(page, 'left')).toHaveText('A');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
});

test('keeps two open tabs in step, and shows the arrows that drive as well', async ({ page, context }) => {
  await open(page);
  const second = await context.newPage();
  await open(second);
  const shown = (p: Page) => p.locator('.keys tr[data-row="0"] td, .keys tr[data-row="2"] td').allInnerTexts().then((t) => t.map((x) => x.replace(/\s+/g, ' ')).filter((x) => !/stick|RT/i.test(x)));
  expect(await shown(page)).toEqual(['W or ↑', 'A or ←']);
  await second.bringToFront();
  for (const [a, k] of [['forward', 'ArrowUp'], ['left', 'ArrowLeft']]) await assign(second, a, k);
  expect(await shown(second)).toEqual(['Up arrow', 'Left arrow']);
  await page.bringToFront();
  await expect(cell(page, 'forward')).toHaveText('Up arrow');
  expect(await shown(page)).toEqual(['Up arrow', 'Left arrow']);
  // A change here keeps the ones from the other tab, which forgets what it said and asked before.
  const reset = second.locator('button', { hasText: /reset/i });
  await second.bringToFront();
  await reset.click();
  await expect(reset).toHaveText('Press again to reset');
  await page.bringToFront();
  await assign(page, 'camera', 'KeyC');
  await second.bringToFront();
  await expect(cell(second, 'camera')).toHaveText('C');
  await expect(reset).toHaveText('Reset to defaults');
  await expect(second.locator('.status')).not.toContainText('is now on');
  await second.reload();
  await second.getByRole('button', { name: 'Controls' }).click();
  await expect(cell(second, 'camera')).toHaveText('C');
  await expect(cell(second, 'forward')).toHaveText('Up arrow');
});

test('never covers a key with the one that works as well', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 720 });
  await open(page);
  await assign(page, 'pause', 'ShiftRight');
  const gap = await page.evaluate(() => {
    const button = document.querySelector('.keys button[data-name=pause][data-of=keyboard]')!;
    const inner = button.getBoundingClientRect().right - parseFloat(getComputedStyle(button).paddingRight);
    return document.querySelector('[data-also=pause]')!.getBoundingClientRect().left - inner;
  });
  expect(gap).toBeGreaterThanOrEqual(0);
});

test('shows the character printed on the key', async ({ page }) => {
  await open(page);
  await cell(page, 'boost').click();
  // On a German keyboard, the key in the place of Y types a Z.
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyY', key: 'z', bubbles: true, cancelable: true })));
  await expect(cell(page, 'boost')).toHaveText('Z');
});

test('says when the sound switch is on a key that menus use', async ({ page }) => {
  await open(page);
  await page.keyboard.press('KeyM');
  await expect(page.locator('.hint.sound')).toContainText('Press M to turn it on', { useInnerText: true });
  await assign(page, 'mute', 'ArrowUp');
  await expect(page.locator('.hint.sound')).toContainText('Press Up arrow during play to turn it on', { useInnerText: true });
});

test('fits the window, and scrolls with the selected row where it cannot', async ({ page }) => {
  await open(page);
  const fits = () => page.evaluate(() => { const m = document.querySelector('#menu')!; return m.scrollHeight <= m.clientHeight; });
  expect(await fits()).toBe(true);
  await page.keyboard.press('KeyM'); // adds a line about the sound
  await expect(page.locator('.hint.sound .off')).toBeVisible();
  expect(await fits()).toBe(true);
  // No name of a key or button is cut off.
  await assign(page, 'boost', 'ArrowRight');
  expect(await page.evaluate(() => [...document.querySelectorAll('.keys button, .keys th')].filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent))).toEqual([]);
  await page.setViewportSize({ width: 640, height: 420 });
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown');
  const seen = () => page.locator('[data-row].focus').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; });
  expect(await seen()).toBe(true);
  for (let i = 0; i < 9; i++) await page.keyboard.press('ArrowUp');
  expect(await seen()).toBe(true);
});
