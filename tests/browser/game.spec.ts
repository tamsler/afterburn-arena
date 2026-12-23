import { expect, type Page } from '@playwright/test';
import pkg from '../../package.json' with { type: 'json' };
import { alone, phase, start, test, until } from './helpers';

test('plays from the menu through a goal, replay and result to a rematch', async ({ page }) => {
  await start(page);
  await expect(page.locator('.score')).toBeVisible();
  expect(await phase(page)).toBe('countdown');
  await expect(page.locator('.count')).toHaveText(/[123]/);
  await alone(page);
  await until(page, 'play');

  // Drive into the ball with real keys and score.
  await page.evaluate(() => {
    const m = window.game.match;
    const c = m.cars[0];
    Object.assign(c.pos, { x: 0, y: 0.29, z: 30 });
    c.rot = { x: 0, y: 0, z: 0, w: 1 };
    Object.assign(m.ball.pos, { x: 0, y: 0.93, z: 38 });
  });
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyJ');
  await until(page, 'goal');
  await page.keyboard.up('KeyJ');
  await page.keyboard.up('KeyW');
  await expect(page.locator('.call')).toContainText('You scored');
  await expect(page.locator('[data-id=blue]')).toHaveText('1');

  await page.waitForFunction(() => window.game.playback !== null);
  await expect(page.locator('.replay')).toBeVisible();
  await expect(page.locator('.replay')).toContainText('Your goal');
  const clock = await page.locator('.clock').textContent();
  await page.waitForTimeout(700);
  await page.keyboard.press('Space');
  await until(page, 'countdown');
  await expect(page.locator('.replay')).toBeHidden();
  expect(await page.locator('.clock').textContent()).toBe(clock);

  await alone(page);
  await until(page, 'play');
  await page.evaluate(() => { window.game.match.clock = 0.05; });
  await until(page, 'over');
  await expect(page.locator('#menu h2')).toHaveText('Victory');
  await expect(page.locator('tr.me')).toContainText('You');
  await page.keyboard.press('Space'); // a jump that comes too late must not close the result
  await expect(page.locator('#menu h2')).toHaveText('Victory');
  await page.waitForTimeout(650);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.match.phase === 'countdown' && window.game.match.score[0] === 0);
  await expect(page.locator('[data-id=blue]')).toHaveText('0');
});

test('lets a replay run to its end on its own', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await page.evaluate(() => {
    const m = window.game.match;
    Object.assign(m.ball.pos, { x: 0, y: 1, z: 48 });
    m.ball.vel = { x: 0, y: 0, z: 20 };
    m.lastTouch = [0, null];
  });
  await until(page, 'replay');
  await until(page, 'countdown');
  expect(await page.evaluate(() => window.game.match.score)).toEqual([1, 0]);
});

test('starts 2v2 with a teammate and two opponents', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-key=mode] output')).toHaveText('2v2');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.mode === 'match');
  expect(await page.evaluate(() => window.game.match.cars.map((c) => c.team))).toEqual([0, 0, 1, 1]);
  await expect(page.locator('.tag')).toHaveCount(3);
});

test('jumps once for a quick tap, and toggles the camera', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.game.match.cars[0].hasJumped);
  expect(await page.evaluate(() => window.game.match.cars[0].hasSecond)).toBe(true);
  await expect(page.locator('.cam')).toContainText('Ball cam');
  await page.keyboard.press('KeyL');
  await expect(page.locator('.cam')).toContainText('Car cam');
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('pauses on Escape and on losing focus, and lets go of held keys', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu h2')).toHaveText('Paused');
  const frozen = await page.evaluate(() => window.game.match.tick);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.game.match.tick)).toBe(frozen);
  await page.keyboard.press('Enter');
  await page.waitForFunction((t) => window.game.match.tick > t, frozen);

  await page.keyboard.down('KeyW');
  await page.waitForTimeout(200);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#menu h2')).toHaveText('Paused');
  await page.locator('button', { hasText: 'Resume' }).click();
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.game.match.cars[0].throttle)).toBe(0);
});

test('can be paused before the first frame of a match', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  // Both keys arrive between two frames. The match has fewer cars than the menu's.
  await page.evaluate(() => {
    for (const code of ['Enter', 'Escape']) window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  });
  await expect(page.locator('#menu h2')).toHaveText('Paused');
  await page.waitForTimeout(200);
});

test('lists every control for keyboard and gamepad', async ({ page }) => {
  await page.goto('/?debug');
  await page.locator('button', { hasText: 'Controls' }).click();
  const rows = page.locator('#menu table tbody tr');
  await expect(rows).toHaveCount(16);
  for (const row of await rows.all()) {
    await expect(row).toBeVisible();
    for (const i of [0, 1]) await expect(row.locator('td').nth(i)).toHaveText(/\S/);
  }
  for (const text of ['Boost', 'Sound on or off', 'reset, or restart a shot']) await expect(page.locator('#menu table')).toContainText(text);
});

test('remembers settings after a reload', async ({ page }) => {
  await page.goto('/?debug');
  await page.locator('button', { hasText: 'Settings' }).click();
  await page.locator('[data-key=quality] [data-step="-1"]').click();
  await page.locator('[data-key=shake] [data-step="1"]').click();
  await expect(page.locator('[data-key=quality] output')).toHaveText('Medium');
  await page.reload();
  await page.locator('button', { hasText: 'Settings' }).click();
  await expect(page.locator('[data-key=quality] output')).toHaveText('Medium');
  await expect(page.locator('[data-key=shake] output')).toHaveText('Off');
});

test('runs with storage blocked', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
  });
  await start(page);
  expect(await page.evaluate(() => window.game.settings.minutes)).toBe(5);
});

test('explains when WebGL 2 is missing', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto('/');
  await expect(page.locator('#error')).toBeVisible();
  await expect(page.locator('#error')).toContainText('WebGL 2');
});

test('plays with a gamepad, from the menu to driving', async ({ page }) => {
  await page.addInitScript(() => {
    const pad = {
      connected: true, mapping: 'standard', id: 'Test pad', index: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })),
    };
    Object.assign(window, { pad, setPad: (i: number, v: number) => { pad.buttons[i] = { pressed: v > 0, value: v, touched: v > 0 }; } });
    navigator.getGamepads = () => [pad as unknown as Gamepad, null, null, null];
  });
  const button = (i: number, v: number) => page.evaluate(([n, x]) => (window as unknown as { setPad(n: number, x: number): void }).setPad(n, x), [i, v]);
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await button(0, 1);
  await page.waitForFunction(() => window.game.mode === 'match');
  await button(0, 0);
  await alone(page);
  await until(page, 'play');
  await expect(page.locator('.cam')).toContainText('Y  Ball cam');
  await button(7, 1);
  await page.waitForFunction(() => Math.hypot(window.game.match.cars[0].vel.x, window.game.match.cars[0].vel.z) > 5);
  await button(9, 1);
  await expect(page.locator('#menu h2')).toHaveText('Paused');
});

// A change in the number of lights makes Three.js rebuild every lit material, which freezes the game.
test('hides a demolished car without changing the number of lights', async ({ page }) => {
  await start(page);
  const lights = () => page.evaluate(() => {
    let n = 0;
    window.game.world.scene.traverseVisible((o) => { if ('isLight' in o) n++; });
    return n;
  });
  const wrecked = () => page.evaluate(() => {
    let meshes = 0;
    window.game.world.cars[1].group.traverseVisible((o) => { if ('isMesh' in o) meshes++; });
    return meshes === 0;
  });
  const before = await lights();
  expect(await wrecked()).toBe(false);
  await alone(page);
  await expect.poll(wrecked).toBe(true);
  expect(await lights()).toBe(before);
});

test('shows its version in the main menu only', async ({ page }) => {
  await page.goto('/?debug');
  const version = page.locator('.version');
  await expect(version).toHaveText(`v${pkg.version}`);
  await expect(version).toHaveAttribute('href', `https://github.com/tamsler/afterburn-arena/releases/tag/v${pkg.version}`);
  for (const [width, height] of [[1280, 720], [1000, 480], [700, 600], [420, 640]]) {
    await page.setViewportSize({ width, height });
    await version.scrollIntoViewIfNeeded();
    const box = (await version.boundingBox())!;
    expect(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height).toBe(true);
    for (const row of await page.locator('[data-row]').all()) {
      const r = (await row.boundingBox())!;
      const apart = r.x + r.width <= box.x || box.x + box.width <= r.x || r.y + r.height <= box.y || box.y + box.height <= r.y;
      expect(apart, `${width}x${height}`).toBe(true);
    }
    // A click must reach the link.
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.className, { x: box.x + box.width / 2, y: box.y + box.height / 2 })).toBe('version');
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator('#menu button', { hasText: 'Settings' }).click();
  await expect(version).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(version).toBeVisible();
  await page.locator('#menu button', { hasText: 'Free play' }).click();
  await expect(page.locator('#menu')).toBeHidden();
  await expect(version).toBeHidden();
});

/** Score at once, and wait for the replay. */
const toReplay = async (page: Page) => {
  await page.evaluate(() => {
    const m = window.game.match;
    Object.assign(m.ball.pos, { x: 0, y: 1, z: 48 });
    m.ball.vel = { x: 0, y: 0, z: 20 };
    m.lastTouch = [0, null];
  });
  await page.waitForFunction(() => window.game.playback !== null);
};

test('keeps driving with keys held through a replay or a pause', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await page.keyboard.down('KeyW');
  const throttle = () => page.evaluate(() => window.game.match.cars[0].throttle);
  await expect.poll(throttle).toBe(1);
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu h2')).toHaveText('Paused');
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu')).toBeHidden();
  await page.waitForTimeout(150);
  expect(await throttle()).toBe(1);

  await toReplay(page);
  await page.keyboard.press('Space');
  await until(page, 'countdown');
  await alone(page);
  await until(page, 'play');
  await expect.poll(throttle).toBe(1);
});

test('leaves the replay and the camera alone behind the pause menu', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await page.evaluate(() => { window.game.bindings.setKey('jump', 'KeyT'); });
  await toReplay(page);
  await page.keyboard.press('Escape');
  const inside = () => page.evaluate(() => {
    const g = window.game as unknown as { chase: { ballCam: boolean }; playback: unknown; lastPose: { fov: number }; world: { camera: { fov: number } } };
    return { ballCam: g.chase.ballCam, playing: g.playback !== null, fov: g.world.camera.fov };
  });
  const before = await inside();
  await page.keyboard.press('KeyL');
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(100);
  expect(await inside()).toEqual(before);
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyT');
  await until(page, 'countdown');
});

test('keeps the view when paused at full speed, and shows a new field of view on top of it', async ({ page }) => {
  await start(page);
  await alone(page);
  await until(page, 'play');
  await page.evaluate(() => { window.game.match.config.unlimitedBoost = true; });
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyJ');
  await page.waitForFunction(() => window.game.match.cars[0].supersonic);
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  const fov = () => page.evaluate(() => {
    const g = window.game as unknown as { lastPose: { fov: number }; view(b: number, dt: number): { pose: { fov: number } } };
    return { play: g.lastPose.fov, paused: g.view(1, 0).pose.fov, set: window.game.settings.fov };
  });
  const a = await fov();
  expect(a.play).toBeGreaterThan(a.set + 2);
  expect(a.paused).toBeCloseTo(a.play);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('[data-key=fov] [data-step="-1"]').click();
  const b = await fov();
  expect(b.set).toBeLessThan(a.set);
  expect(b.paused).toBeCloseTo(a.play + b.set - a.set);
});

test('starts another match behind the menu when one ends, without leaving the screen', async ({ page }) => {
  await page.goto('/?debug');
  await page.waitForFunction(() => window.game?.mode === 'menu');
  await page.getByRole('button', { name: 'Settings' }).click();
  await until(page, 'play');
  const seed = await page.evaluate(() => { const m = window.game.match; m.score = [1, 0]; m.phase = 'over'; m.winner = 0; return m.config.seed; });
  await page.waitForFunction((s) => window.game.match.config.seed !== s && window.game.match.phase === 'countdown', seed);
  await expect(page.locator('#menu h2')).toHaveText('Settings');
});

test('follows a change of the display, and frees what a change of quality replaces', async ({ page }) => {
  await start(page);
  const size = () => page.evaluate(() => {
    const c = document.querySelector('canvas')!;
    return c.width / innerWidth;
  });
  await page.evaluate(() => { window.game.world.setQuality('high'); });
  const before = await size();
  await page.evaluate(() => {
    Object.defineProperty(window, 'devicePixelRatio', { value: devicePixelRatio / 2, configurable: true });
    window.dispatchEvent(new Event('resize'));
  });
  expect(await size()).toBeCloseTo(before / 2, 1);

  // The buffers of repeated shapes are freed only when the shape itself is told to go.
  const freed = await page.evaluate(() => {
    type Shape = { dispose(): void; addEventListener(type: 'dispose', f: () => void): void; material: unknown };
    const { world } = window.game;
    const parts = world as unknown as { arena: { crowd: Shape }; effects: { chunkMesh: Shape } };
    const { material } = parts.arena.crowd;
    const gone: string[] = [];
    parts.arena.crowd.addEventListener('dispose', () => gone.push('crowd'));
    parts.effects.chunkMesh.addEventListener('dispose', () => gone.push('chunks'));
    world.setQuality('low');
    return { gone: gone.sort(), same: parts.arena.crowd.material === material };
  });
  expect(freed).toEqual({ gone: ['chunks', 'crowd'], same: true });
});
