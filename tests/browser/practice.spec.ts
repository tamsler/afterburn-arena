import { expect, type Page } from '@playwright/test';
import type { FreePlay } from '../../src/practice/free';
import type { Training } from '../../src/practice/training';
import { alone, start, test, until } from './helpers';

const open = async (page: Page) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
};
const choose = (page: Page, name: string) => page.locator('#menu button', { hasText: name }).click();
const free = async (page: Page) => { await open(page); await choose(page, 'Free play'); await page.waitForFunction(() => window.game.mode === 'practice'); };
const train = async (page: Page, pack: string) => { await open(page); await choose(page, 'Training'); await choose(page, pack); await page.waitForFunction(() => window.game.mode === 'practice'); };
const ball = (page: Page) => page.evaluate(() => ({ ...window.game.match.ball.pos }));

/** Put the ball in a goal, after starting the try. */
const score = async (page: Page, end: 1 | -1) => {
  await page.waitForFunction(() => (window.game.practice as Training).state === 'waiting');
  await page.waitForTimeout(550);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => (window.game.practice as Training).state === 'running');
  await page.keyboard.up('KeyW');
  await page.evaluate((z) => { Object.assign(window.game.match.ball.pos, { x: 0, y: 1, z }); }, end * 53);
  await page.waitForFunction(() => (window.game.practice as Training).state === 'showing');
};

test('free play: drive at once, score, reset, bring the ball, and choose the boost', async ({ page }) => {
  await free(page);
  await expect(page.locator('.score')).toBeHidden();
  await expect(page.locator('.drill')).toBeHidden();
  await expect(page.locator('.prompts')).toContainText('Bring the ball');
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyJ');
  await page.waitForFunction(() => window.game.match.cars[0].vel.z > 5);
  await expect(page.locator('[data-id=boost]')).toHaveText('100');

  await page.keyboard.press('KeyF');
  const [b, c] = await page.evaluate(() => [window.game.match.ball.pos.z, window.game.match.cars[0].pos.z]);
  expect(b - c).toBeGreaterThan(2);
  expect(b - c).toBeLessThan(6);
  await page.keyboard.press('KeyR');
  expect((await ball(page)).z).toBeCloseTo(0, 0);
  await page.keyboard.up('KeyW');
  await page.keyboard.up('KeyJ');

  await page.evaluate(() => { Object.assign(window.game.match.ball.pos, { x: 0, y: 1, z: 53 }); });
  await expect(page.locator('.call')).toContainText('Goal');
  const began = Date.now();
  await page.waitForFunction(() => window.game.match.ball.active && window.game.match.ball.pos.z < 1);
  expect(Date.now() - began).toBeLessThan(2100);
  expect(await page.evaluate(() => window.game.playback)).toBeNull();

  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toContainText('Boost');
  await expect(page.locator('#menu')).not.toContainText('Restart');
  await page.keyboard.press('KeyR'); // does nothing behind a menu
  await page.locator('[data-key=freeBoost] [data-step="1"]').click();
  await expect(page.locator('[data-key=freeBoost] output')).toHaveText('Normal');
  await page.keyboard.press('Escape');
  await page.keyboard.down('KeyJ');
  await page.waitForFunction(() => window.game.match.cars[0].boost < 90);
  await page.keyboard.up('KeyJ');
  await free(page); // the choice is still there after a reload
  expect(await page.evaluate(() => (window.game.practice as FreePlay).match.config.unlimitedBoost)).toBe(false);
});

test('training: waits, repeats a miss, goes on after a goal, and keeps the best result', async ({ page }) => {
  await train(page, 'Shooting');
  await expect(page.locator('.drill')).toContainText('Shot 1 of 8: Standing ball');
  await expect(page.locator('.drill')).toContainText('0 made on the first try. Starts when you move.');
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => (window.game.practice as Training).state)).toBe('waiting');
  await score(page, -1);
  await expect(page.locator('.call')).toContainText('Missed');
  await score(page, 1);
  await expect(page.locator('.call')).toContainText('Goal');
  await expect(page.locator('.drill')).toContainText('Shot 2 of 8');
  await score(page, 1);
  await expect(page.locator('.call')).toContainText('On the first try');
  await expect(page.locator('.drill')).toContainText('Shot 3 of 8');
  await expect(page.locator('.drill')).toContainText('1 made on the first try');
  for (let i = 0; i < 6; i++) await page.keyboard.press('KeyF');
  await expect(page.locator('#menu .outcome')).toHaveText('1 of 8 made on the first try. New best!');
  await expect(page.locator('.shots .made')).toHaveCount(1);

  // Losing focus must not open the pause menu on top of the result.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.press('KeyP');
  await expect(page.locator('#menu h2')).toHaveText('Shooting');
  await choose(page, 'Try again');
  await expect(page.locator('.drill')).toContainText('Shot 1 of 8');
  await page.keyboard.press('Escape');
  await choose(page, 'Restart pack');
  await page.waitForFunction(() => !window.game.paused);
  for (let i = 0; i < 8; i++) await page.keyboard.press('KeyF');
  await expect(page.locator('#menu .outcome')).toHaveText('0 of 8 made on the first try');
  await choose(page, 'Other packs');
  await expect(page.locator('#menu h2')).toHaveText('Training');
  await page.reload();
  await choose(page, 'Training');
  await expect(page.locator('#menu button', { hasText: 'Shooting' })).toContainText('Best 1 of 8');
  await expect(page.locator('#menu button', { hasText: 'Saves' })).toContainText('8 shots');
});

test('starts practice after a 2v2 match, and never draws the ball on its way to a new place', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { window.game.settings.mode = 2; });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.match.cars.length === 4 && window.game.mode === 'match');
  // The practice controls do nothing in a match.
  const before = await page.evaluate(() => JSON.stringify(window.game.match.ball.pos));
  await page.keyboard.press('KeyR');
  await page.keyboard.press('KeyF');
  expect(await page.evaluate(() => JSON.stringify(window.game.match.ball.pos))).toBe(before);

  await page.keyboard.press('Escape');
  await choose(page, 'Quit to menu');
  await choose(page, 'Free play');
  await expect(page.locator('.tag')).toHaveCount(0);
  // Note every place where the ball is drawn while it is moved by small and large steps.
  const strays = await page.evaluate(async () => {
    const { game } = window;
    const render = game.world.render.bind(game.world);
    let strays = 0;
    game.world.render = (frame, ...rest) => {
      const p = game.match.ball.pos;
      if (Math.hypot(frame.ball.pos.x - p.x, frame.ball.pos.z - p.z) > 0.3) strays++;
      render(frame, ...rest);
    };
    const wait = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    for (let i = 0; i < 20; i++) {
      Object.assign(game.match.ball.pos, { x: (i % 5) - 2, z: i });
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyR' }));
      await wait();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }));
      await wait();
    }
    return strays;
  });
  expect(strays).toBe(0);
});

test('ignores the practice controls while a match is being played', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await page.evaluate(() => { Object.assign(window.game.match.ball.pos, { x: 15, z: 15 }); });
  await page.keyboard.press('KeyR');
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(100);
  const p = await ball(page);
  expect(p.x).toBeCloseTo(15, 0);
  expect(p.z).toBeCloseTo(15, 0);
});

test('keeps a result on screen when Space is held or pressed late, and saves only finished packs', async ({ page }) => {
  await train(page, 'Aerials');
  await score(page, 1);
  await page.keyboard.press('Escape');
  await choose(page, 'Quit to menu');
  await choose(page, 'Training');
  await expect(page.locator('#menu button', { hasText: 'Aerials' })).toContainText('8 shots');
  await choose(page, 'Aerials');
  await page.keyboard.down('Space');
  for (let i = 0; i < 8; i++) await page.keyboard.press('KeyF');
  for (let i = 0; i < 10; i++) { await page.keyboard.down('Space'); await page.waitForTimeout(80); }
  await page.keyboard.up('Space');
  await expect(page.locator('#menu .outcome')).toBeVisible();

  // Another tab saves a better result in the meantime.
  await page.evaluate(() => localStorage.setItem('afterburn-arena:training', '{"aerials":5,"saves":4}'));
  await page.keyboard.press('Space');
  await expect(page.locator('#menu')).toBeHidden();
  for (let i = 0; i < 8; i++) await page.keyboard.press('KeyF');
  await expect(page.locator('#menu .outcome')).toHaveText('0 of 8 made on the first try');
  await choose(page, 'Main menu');
  await choose(page, 'Training');
  await expect(page.locator('#menu button', { hasText: 'Aerials' })).toContainText('Best 5 of 8');
  await expect(page.locator('#menu button', { hasText: 'Saves' })).toContainText('Best 4 of 8');
});

test('has a quieter crowd than a match', async ({ page }) => {
  // How far the crowd is turned up, apart from its own reactions and the volume settings.
  const crowd = () => page.evaluate(() => (window.game.sound as unknown as { rig: { chain: { crowdGate: { target: number } } } }).rig.chain.crowdGate.target);
  await free(page);
  await page.waitForFunction(() => window.game.sound.running);
  await expect.poll(crowd).toBe(0.5);
  await start(page);
  await page.waitForFunction(() => window.game.sound.running);
  await expect.poll(crowd).toBe(1);
});

test('practices with a gamepad: D-pad for the ball, stick only for the car', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = {
      connected: true, mapping: 'standard', id: 'Test pad', index: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })),
    };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
  const set = (i: number, on: boolean) => page.evaluate(([n, v]) => {
    (window as unknown as { pad: { buttons: object[] } }).pad.buttons[n as number] = { pressed: v, value: v ? 1 : 0, touched: v };
  }, [i, on] as const);
  const tap = async (i: number) => { await set(i, true); await page.waitForTimeout(60); await set(i, false); await page.waitForTimeout(60); };
  const stick = (y: number) => page.evaluate((v) => { (window as unknown as { pad: { axes: number[] } }).pad.axes[1] = v; }, y);
  await open(page);
  for (let i = 0; i < 4; i++) await tap(13);
  await tap(0);
  await page.waitForFunction(() => window.game.mode === 'practice');
  await expect(page.locator('.prompts')).toContainText('D-pad down');
  await page.evaluate(() => { Object.assign(window.game.match.ball.pos, { x: 20, z: 20 }); });
  for (const y of [-1, 0, 1, 0]) { await stick(y); await page.waitForTimeout(80); }
  expect((await ball(page)).x).toBeCloseTo(20, 0);
  await tap(12);
  expect((await ball(page)).z).toBeCloseTo(-13, 0);
  await tap(13);
  expect((await ball(page)).z).toBeCloseTo(0, 0);

  await tap(9);
  await expect(page.locator('#menu h2')).toHaveText('Paused');
  for (let i = 0; i < 4; i++) await tap(13);
  await tap(0);
  for (let i = 0; i < 5; i++) await tap(13);
  await tap(0);
  await expect(page.locator('#menu h2')).toHaveText('Training');
  await tap(1);
  await expect(page.locator('#menu h1')).toBeVisible();
});

test('starts without results when storage is damaged or blocked', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('afterburn-arena:training', '{"shooting":99,"saves":"x","aerials":3}'));
  await open(page);
  await choose(page, 'Training');
  await expect(page.locator('#menu')).toContainText('Best 3 of 8');
  await expect(page.locator('#menu small', { hasText: '8 shots' })).toHaveCount(2);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await train(page, 'Saves');
  for (let i = 0; i < 8; i++) await page.keyboard.press('KeyF');
  await expect(page.locator('#menu .outcome')).toContainText('0 of 8');
});

test('practice has its own result sounds, and a reset stops what was playing', async ({ page }) => {
  await train(page, 'Shooting');
  await page.waitForFunction(() => window.game.sound.running);
  await page.evaluate(() => {
    const s = window.game.sound as unknown as { shoot(cue: { name: string }, ...rest: unknown[]): void };
    const shoot = s.shoot.bind(s);
    Object.assign(window, { heard: [] });
    s.shoot = (cue, ...rest) => { (window as unknown as { heard: string[] }).heard.push(cue.name); shoot(cue, ...rest); };
  });
  const heard = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard);
  await score(page, 1);
  expect(await heard()).toEqual(expect.arrayContaining(['explosion', 'horn', 'made']));
  await page.keyboard.press('KeyR');
  expect(await page.evaluate(() => (window.game.sound as unknown as { shots: { count: number } }).shots.count)).toBe(0);
  await score(page, -1);
  expect(await heard()).toContain('missed');
});

test('a match still starts normally after practice', async ({ page }) => {
  await free(page);
  await page.keyboard.press('Escape');
  await choose(page, 'Quit to menu');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.mode === 'match' && window.game.match.phase === 'countdown');
  await expect(page.locator('.score')).toBeVisible();
  await expect(page.locator('.prompts')).toBeHidden();
  await start(page);
});
