import { expect, type Page } from '@playwright/test';
import type { Chain } from '../../src/audio/mixer';
import { addPad, alone, start, tap, test, until } from './helpers';

/** The parts of the sound that these tests listen in on. */
interface Inside {
  running: boolean;
  blocked: boolean;
  shots: { count: number };
  rig: { ctx: AudioContext; chain: Chain };
  shoot(cue: { name: string }, at: { gain: number; pan: number }, rate: number, to: AudioNode): void;
}
declare global { interface Window { played: { name: string; rate: number; pan: number }[] } }

const running = (page: Page) => page.waitForFunction(() => (window.game.sound as unknown as Inside).running);

/** Average level over a third of a second at a point in the output chain. */
const level = (page: Page, at: 'arenaOut' | 'crowdOut' | 'allOut') => page.evaluate(async (point) => {
  const { ctx, chain } = (window.game.sound as unknown as Inside).rig;
  const probe = ctx.createAnalyser();
  probe.fftSize = 2048;
  chain[point].connect(probe);
  const data = new Float32Array(probe.fftSize);
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 45));
    probe.getFloatTimeDomainData(data);
    sum += data.reduce((a, x) => a + x * x, 0) / data.length;
  }
  chain[point].disconnect(probe);
  return Math.sqrt(sum / 8);
}, at);

/** Keep a list of the short sounds that play. */
const listen = (page: Page) => page.evaluate(() => {
  const s = window.game.sound as unknown as Inside;
  const shoot = s.shoot.bind(s);
  window.played = [];
  s.shoot = (cue, at, rate, to) => { window.played.push({ name: cue.name, rate, pan: at.pan }); shoot(cue, at, rate, to); };
});
const played = (page: Page) => page.evaluate(() => window.played.map((p) => p.name));

const SILENT = 0.0005;

test('starts with the first key press, and falls silent for pause, lost focus and the menu', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  expect(await page.evaluate(() => (window.game.sound as unknown as Inside).blocked)).toBe(true);
  await page.keyboard.press('ArrowDown');
  await running(page);
  await page.waitForTimeout(500);
  expect(await level(page, 'arenaOut')).toBeLessThan(SILENT);
  expect(await level(page, 'crowdOut')).toBeGreaterThan(0.002);

  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.mode === 'match');
  await alone(page);
  await until(page, 'play');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  expect(await level(page, 'arenaOut')).toBeGreaterThan(0.01);

  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  expect(await level(page, 'arenaOut')).toBeLessThan(SILENT);
  expect(await level(page, 'crowdOut')).toBeLessThan(SILENT);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  expect(await level(page, 'arenaOut')).toBeGreaterThan(0.003);

  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(400);
  expect(await level(page, 'arenaOut')).toBeLessThan(SILENT);
  await page.locator('button', { hasText: 'Quit to menu' }).click();
  await page.waitForTimeout(400);
  expect(await level(page, 'arenaOut')).toBeLessThan(SILENT);
  expect(await level(page, 'crowdOut')).toBeGreaterThan(0.002);
});

test('tears the turf while tires slip, also in the replay, and not while driving gently', async ({ page }) => {
  await start(page);
  await running(page);
  await alone(page);
  await until(page, 'play');
  await listen(page);
  /** Note how hard the player's voice is told to tear at each frame. */
  await page.evaluate(() => {
    const voice = (window.game.sound as unknown as { cars: { update(...a: unknown[]): void }[] }).cars[0];
    const real = voice.update.bind(voice);
    const heard: number[] = [];
    voice.update = (...a) => { heard.push((a[3] as { tear: number } | undefined)?.tear ?? 0); real(...a); };
    Object.assign(window, { heard });
  });
  const most = () => page.evaluate(() => {
    const { heard } = window as unknown as { heard: number[] };
    return Math.max(0, ...heard.splice(0));
  });
  await page.waitForTimeout(300);
  expect(await most()).toBeLessThan(0.02);
  await page.evaluate(() => {
    const m = window.game.match;
    const c = m.cars[0];
    Object.assign(c.pos, { x: -10, y: 0.3, z: 20 });
    c.rot = { x: 0, y: 0, z: 0, w: 1 };
    c.vel = { x: 12, y: 0, z: 8 };
  });
  await page.keyboard.down('KeyK');
  await page.waitForTimeout(500);
  expect(await most()).toBeGreaterThan(0.5);
  await page.keyboard.up('KeyK');

  await page.evaluate(() => {
    const m = window.game.match;
    Object.assign(m.ball.pos, { x: 0, y: 1, z: 48 });
    m.ball.vel = { x: 0, y: 0, z: 20 };
    m.lastTouch = [0, null];
  });
  await page.waitForFunction(() => window.game.playback !== null);
  expect(await played(page)).toEqual(expect.arrayContaining(['explosion', 'soil', 'horn']));
  await page.evaluate(() => { window.played = []; });
  await most();
  await until(page, 'countdown');
  expect(await most()).toBeGreaterThan(0.5);
  expect(await played(page)).toContain('soil');
});

test('stops while the tab is hidden and comes back with it', async ({ page }) => {
  await start(page);
  await running(page);
  const hide = (hidden: boolean) => page.evaluate((h) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: h });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await hide(true);
  await page.waitForFunction(() => (window.game.sound as unknown as Inside).rig.ctx.state === 'suspended');
  await hide(false);
  await running(page);
});

test('sounds a goal, slows its replay down and stops when it is skipped', async ({ page }) => {
  await start(page);
  await running(page);
  await alone(page);
  await until(page, 'play');
  await listen(page);
  await page.evaluate(() => {
    const m = window.game.match;
    Object.assign(m.ball.pos, { x: 0, y: 1, z: 46 });
    Object.assign(m.ball.vel, { x: 0, y: 0, z: 20 });
  });
  await until(page, 'goal');
  await page.waitForFunction(() => window.played.length > 1);
  expect(await played(page)).toEqual(expect.arrayContaining(['explosion', 'horn']));

  await page.waitForFunction(() => window.game.playback !== null);
  await page.evaluate(() => { window.played = []; });
  await page.waitForFunction(() => window.played.some((p) => p.name === 'explosion'));
  const again = await page.evaluate(() => window.played);
  expect(again.find((p) => p.name === 'explosion')!.rate).toBeLessThan(0.5);
  expect(again.map((p) => p.name)).not.toContain('horn');

  await page.evaluate(() => { window.played = []; });
  await page.keyboard.press('Space');
  await until(page, 'countdown');
  await page.waitForFunction(() => window.played.length > 0);
  expect((await played(page))[0]).toBe('count');
  // Only the new countdown is left: everything from the replay has been stopped.
  expect(await page.evaluate(() => (window.game.sound as unknown as Inside).shots.count)).toBe(1);
});

test('ticks through the last seconds, then plays the result without droning on', async ({ page }) => {
  await start(page);
  await running(page);
  await alone(page);
  await until(page, 'play');
  await listen(page);
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyJ');
  await page.evaluate(() => { const m = window.game.match; m.clock = 2.5; m.score[0] = 1; Object.assign(m.ball.pos, { x: 30, y: 0.93, z: 0 }); });
  await until(page, 'over');
  const names = await played(page);
  expect(names.filter((n) => n === 'tick')).toHaveLength(3); // at 3, 2 and 1
  expect(names).toContain('win');
  await page.waitForTimeout(2300);
  expect(await level(page, 'arenaOut')).toBeLessThan(SILENT);
});

test('mutes with M, says so, and remembers it with the volumes', async ({ page }) => {
  await start(page);
  await running(page);
  await alone(page);
  await until(page, 'play');
  expect(await level(page, 'allOut')).toBeGreaterThan(0.001);
  await page.keyboard.press('KeyM');
  await expect(page.locator('.feed')).toContainText('Sound off');
  await page.waitForTimeout(200);
  expect(await level(page, 'allOut')).toBeLessThan(SILENT);

  await page.keyboard.press('Escape');
  await expect(page.locator('.hint .off')).toBeVisible();
  await page.locator('button', { hasText: 'Settings' }).click();
  await page.locator('[data-key=crowd] [data-step="-1"]').click();
  for (let i = 0; i < 9; i++) await page.locator('[data-key=volume] [data-step="-1"]').click();
  await expect(page.locator('[data-key=volume] output')).toHaveText('Off'); // and not back round to 100%
  await page.locator('[data-key=volume] [data-step="1"]').click();
  await page.reload();
  await expect(page.locator('.hint .off')).toBeVisible();
  await page.locator('button', { hasText: 'Settings' }).click();
  await expect(page.locator('[data-key=volume] output')).toHaveText('10%');
  await expect(page.locator('[data-key=crowd] output')).toHaveText('50%');
  await page.keyboard.press('KeyM');
  await expect(page.locator('.hint .off')).toBeHidden();
  await running(page);
  await page.waitForTimeout(300);
  expect(await level(page, 'allOut')).toBeGreaterThan(0.00002); // a distant crowd at 10%
});

test('lets a new crowd volume be heard while the match is paused', async ({ page }) => {
  await start(page);
  await running(page);
  await page.keyboard.press('Escape');
  await page.locator('button', { hasText: 'Settings' }).click();
  await page.waitForTimeout(500);
  expect(await level(page, 'allOut')).toBeLessThan(SILENT);
  await page.locator('[data-key=crowd] [data-step="1"]').click();
  expect(await level(page, 'allOut')).toBeGreaterThan(0.002);
});

test('plays the click of a choice that starts a match to its end', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.keyboard.press('ArrowDown');
  await running(page);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(500);
  const left = await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
    return { mode: window.game.mode, count: (window.game.sound as unknown as Inside).shots.count };
  });
  expect(left).toEqual({ mode: 'match', count: 1 });
});

/** A gamepad that tests can press. */
test('makes menu sounds for keyboard, mouse and gamepad', async ({ page }) => {
  await addPad(page);
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.keyboard.press('ArrowDown');
  await running(page);
  await listen(page);
  const heard = async () => { const names = await played(page); await page.evaluate(() => { window.played = []; }); return names; };
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  expect(await heard()).toEqual(['menuMove', 'menuChange']);
  await page.locator('button', { hasText: 'Controls' }).click();
  await page.keyboard.press('Escape');
  expect(await heard()).toEqual(['menuMove', 'menuPick', 'menuBack']);
  await tap(page, 13);
  await tap(page, 15);
  expect(await heard()).toEqual(['menuMove', 'menuChange']);
  await tap(page, 8);
  expect(await page.evaluate(() => window.game.settings.muted)).toBe(true);
});

test('asks gamepad players for a key press when the browser holds sound back', async ({ page }) => {
  await addPad(page);
  await page.addInitScript(() => {
    Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'suspended' });
  });
  await page.goto('/?debug');
  await expect(page.locator('.hint .wait')).toBeVisible();
  await tap(page, 0);
  await page.waitForFunction(() => window.game.mode === 'match');
  await expect(page.locator('.feed')).toContainText('Press a key or click to turn on sound');
});

for (const [how, breakIt] of [
  ['missing', () => { Object.defineProperty(window, 'AudioContext', { value: undefined }); }],
  ['broken', () => { Object.defineProperty(window, 'AudioContext', { value: class { constructor() { throw new Error('no device'); } } }); }],
] as const) {
  test(`plays in silence when browser sound is ${how}`, async ({ page }) => {
    await page.addInitScript(breakIt);
    await start(page);
    await alone(page);
    await until(page, 'play');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => window.game.match.cars[0].hasJumped);
    await page.keyboard.press('KeyM');
    await expect(page.locator('.feed')).toContainText('Sound off');
    expect(await page.evaluate(() => (window.game.sound as unknown as Inside).blocked)).toBe(false);
  });
}
