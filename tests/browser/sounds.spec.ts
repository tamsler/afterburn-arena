import { expect, test } from '@playwright/test';
import type { Lab } from '../../dev/sounds';

declare global { interface Window { lab: Lab } }

/** Every sound is rendered without speakers and measured. This finds broken sounds, not ugly ones. */
test.beforeEach(async ({ page }) => {
  await page.goto('http://localhost:4198/');
  await page.waitForFunction(() => window.lab);
});

test('measures a known tone correctly', async ({ page }) => {
  const m = await page.evaluate(() => window.lab.tone());
  expect(m.valid).toBe(true);
  expect(m.peak).toBeCloseTo(0.5, 1);
  expect(m.seconds).toBeCloseTo(0.5, 1);
  expect(m.pitch).toBeGreaterThan(210); // 440 Hz for half of the second measured
  expect(m.pitch).toBeLessThan(230);
});

test('every short sound is audible, clean and ends', async ({ page }) => {
  const all = await page.evaluate(async () => {
    const list = await Promise.all(window.lab.names.map(async (n) => [n, await window.lab.shot(n)] as const));
    return Object.fromEntries(list);
  });
  for (const [name, m] of Object.entries(all)) {
    expect(m.valid, name).toBe(true);
    expect(m.peak, name).toBeGreaterThan(0.03);
    expect(m.peak, name).toBeLessThan(2);
    expect(m.seconds, name).toBeGreaterThan(0.03);
    expect(m.seconds, name).toBeLessThan(3);
  }
  // A large pad is fuller: longer, and with more in it.
  expect(all.padLarge.rms).toBeGreaterThan(all.padSmall.rms * 1.5);
  expect(all.padLarge.seconds).toBeGreaterThan(all.padSmall.seconds * 1.5);
});

test('harder hits, bounces and landings are louder and deeper', async ({ page }) => {
  for (const name of ['hit', 'bounce', 'bounceGlass', 'land', 'landGlass'] as const) {
    const [soft, hard] = await page.evaluate((n) => Promise.all([window.lab.shot(n, 0.1, 1, 1), window.lab.shot(n, 1, 1, 1)]), name);
    expect(hard.rms).toBeGreaterThan(soft.rms * 2.5);
    expect(hard.peak).toBeGreaterThan(soft.peak * 2);
    // Pitch counts cycles over a fixed second, so compare cycles per second of sound.
    // The crunch of soil has no pitch to count, so take the sounds without it.
    if (name === 'hit' || name === 'bounceGlass') expect(hard.pitch / hard.seconds).toBeLessThan((soft.pitch / soft.seconds) * 0.75);
  }
});

test('sounds of the ground stay below a hard hit, and any strength can be played', async ({ page }) => {
  const [hit, ...ground] = await page.evaluate(() => Promise.all((['hit', 'soil', 'land', 'landGlass', 'bounce', 'bounceGlass'] as const).map((n) => window.lab.shot(n, 1, 1, 2))));
  for (const m of ground) {
    expect(m.peak).toBeLessThan(hit.peak * 0.7);
    expect(m.rms).toBeLessThan(hit.rms * 0.7);
  }
  const none = await page.evaluate(() => Promise.all(window.lab.names.map((n) => window.lab.shot(n, 0, 1, 1))));
  expect(none.every((m) => m.valid)).toBe(true);
});

test('soil slows down with a replay, and is not heard again when a demolished car comes back', async ({ page }) => {
  const [normal, slow, back, idle] = await page.evaluate(() => {
    const { car, comeback } = window.lab;
    const torn = { tear: 1, flame: 0 };
    return Promise.all([car({ speed: 14 }, 1, torn), car({ speed: 14 }, 0.3, torn), comeback(), car({})]);
  });
  expect(slow.bright).toBeLessThan(normal.bright * 0.75);
  expect(back.rms).toBeGreaterThan(idle.rms * 0.5);
  expect(back.bright).toBeLessThan(idle.bright * 1.5);
});

test('glass sounds brighter than turf, and turf longer', async ({ page }) => {
  for (const name of ['bounce', 'land'] as const) for (const strength of [0.2, 0.6, 1]) {
    const [turf, glass] = await page.evaluate(([n, k]) => Promise.all([window.lab.shot(n, k, 1, 1), window.lab.shot(`${n}Glass`, k, 1, 1)]), [name, strength] as const);
    expect(glass.bright, `${name} ${strength}`).toBeGreaterThan(turf.bright * 1.4);
    expect(turf.seconds, `${name} ${strength}`).toBeGreaterThan(glass.seconds * 1.15);
  }
});

test('tires tear the turf louder the harder they slip, below boost, and squeal on glass only', async ({ page }) => {
  const c = await page.evaluate(async () => {
    const { car } = window.lab;
    const tear = (t: number, more = {}) => car({ speed: 14, ...more }, 1, { tear: t, flame: 0 });
    const [none, light, medium, full, boost, slideOnTurf, slideOnGlass, wreck, flame] = await Promise.all([
      car({ speed: 14 }), tear(0.2), tear(0.6), tear(1), car({ speed: 14, boosting: true }), car({ speed: 14, sliding: true }),
      car({ speed: 14, sliding: true, up: { x: 1, y: 0, z: 0 } }), tear(1, { demolished: true }), car({ speed: 14, boosting: true }, 1, { tear: 0, flame: 1 }),
    ]);
    return { none, light, medium, full, boost, slideOnTurf, slideOnGlass, wreck, flame };
  });
  for (const [name, m] of Object.entries(c)) expect(m.valid, name).toBe(true);
  // What the tires add to the engine.
  const added = (m: { rms: number }) => Math.sqrt(Math.max(0, m.rms ** 2 - c.none.rms ** 2));
  expect(added(c.light)).toBeGreaterThan(0.004);
  expect(added(c.medium)).toBeGreaterThan(added(c.light) * 1.5);
  expect(added(c.full)).toBeGreaterThan(added(c.medium) * 1.2);
  expect(added(c.full)).toBeLessThan(added(c.boost));
  // Without any slip a slide on turf is no different from driving.
  expect(added(c.slideOnTurf)).toBeLessThan(0.002);
  expect(added(c.slideOnGlass)).toBeGreaterThan(0.006);
  expect(c.wreck.rms).toBeLessThan(0.0005);
  // A flame at the floor is louder and deeper than one in the open air.
  expect(c.flame.rms).toBeGreaterThan(c.boost.rms * 1.1);
  expect(c.flame.bright).toBeLessThan(c.boost.bright * 0.8);
});

test('sand hisses where turf crackles, just as loud, and follows the slip', async ({ page }) => {
  const c = await page.evaluate(async () => {
    const { car, shot } = window.lab;
    const tear = (t: number, ground: 'turf' | 'sand') => car({ speed: 14 }, 1, { tear: t, flame: 0 }, ground);
    const flame = (ground: 'turf' | 'sand') => car({ speed: 14, boosting: true }, 1, { tear: 0, flame: 1 }, ground);
    const [none, light, full, turf, blown, blownTurf, squeal, squealTurf] = await Promise.all([
      tear(0, 'sand'), tear(0.2, 'sand'), tear(1, 'sand'), tear(1, 'turf'), flame('sand'), flame('turf'),
      car({ speed: 14, sliding: true, up: { x: 1, y: 0, z: 0 } }, 1, undefined, 'sand'), car({ speed: 14, sliding: true, up: { x: 1, y: 0, z: 0 } }),
    ]);
    const hits = await Promise.all((['land', 'bounce', 'soil'] as const).map(async (n) => ({ n, sand: await shot(n, 1, 1, 3, 'sand'), turf: await shot(n, 1, 1, 3) })));
    const glass = await Promise.all((['sand', 'turf'] as const).map((g) => shot('landGlass', 1, 1, 1, g)));
    return { none, light, full, turf, blown, blownTurf, squeal, squealTurf, hits, glass };
  });
  const added = (m: { rms: number }) => Math.sqrt(Math.max(0, m.rms ** 2 - c.none.rms ** 2));
  expect(added(c.light)).toBeGreaterThan(0.004);
  expect(added(c.full)).toBeGreaterThan(added(c.light) * 1.8);
  expect(added(c.full) / added(c.turf)).toBeGreaterThan(0.6);
  expect(added(c.full) / added(c.turf)).toBeLessThan(1.2);
  expect(c.full.bright).toBeGreaterThan(c.turf.bright * 1.5);
  expect(c.blown.bright).toBeGreaterThan(c.blownTurf.bright * 1.2);
  for (const { n, sand, turf } of c.hits) {
    expect(sand.valid, n).toBe(true);
    expect(sand.bright, n).toBeGreaterThan(turf.bright * 1.15);
    expect(sand.rms / turf.rms, n).toBeGreaterThan(0.6);
    expect(sand.rms / turf.rms, n).toBeLessThan(1.3);
  }
  // Glass is glass everywhere.
  expect(c.squeal.rms).toBeCloseTo(c.squealTurf.rms, 6);
  expect(c.glass[0].rms).toBeCloseTo(c.glass[1].rms, 6);
});

test('a voice that is replaced falls silent', async ({ page }) => {
  expect((await page.evaluate(() => window.lab.replaced())).rms).toBeLessThan(1e-5);
});

test('snow creaks deeper than turf and sand, just as loud, and follows the slip', async ({ page }) => {
  const c = await page.evaluate(async () => {
    const { car, shot } = window.lab;
    const tear = (t: number, ground: 'turf' | 'sand' | 'snow') => car({ speed: 14 }, 1, { tear: t, flame: 0 }, ground);
    const [none, light, full, turf, sand, squeal, squealTurf] = await Promise.all([
      tear(0, 'snow'), tear(0.2, 'snow'), tear(1, 'snow'), tear(1, 'turf'), tear(1, 'sand'),
      car({ speed: 14, sliding: true, up: { x: 1, y: 0, z: 0 } }, 1, undefined, 'snow'), car({ speed: 14, sliding: true, up: { x: 1, y: 0, z: 0 } }),
    ]);
    const hits = await Promise.all((['land', 'bounce', 'soil'] as const).map(async (n) => ({ n, snow: await shot(n, 1, 1, 3, 'snow'), turf: await shot(n, 1, 1, 3) })));
    const soft = await shot('land', 0.2, 1, 3, 'snow');
    return { none, light, full, turf, sand, squeal, squealTurf, hits, soft };
  });
  const added = (m: { rms: number }) => Math.sqrt(Math.max(0, m.rms ** 2 - c.none.rms ** 2));
  expect(added(c.light)).toBeGreaterThan(0.004);
  expect(added(c.full)).toBeGreaterThan(added(c.light) * 1.8);
  expect(added(c.full) / added(c.turf)).toBeGreaterThan(0.6);
  expect(added(c.full) / added(c.turf)).toBeLessThan(1.3);
  expect(c.full.bright).toBeLessThan(c.turf.bright * 0.85);
  expect(c.full.bright).toBeLessThan(c.sand.bright * 0.6);
  for (const { n, snow, turf } of c.hits) {
    expect(snow.valid, n).toBe(true);
    expect(snow.rms / turf.rms, n).toBeGreaterThan(0.6);
    expect(snow.rms / turf.rms, n).toBeLessThan(1.3);
  }
  expect(c.soft.rms).toBeLessThan(c.hits[0].snow.rms * 0.7);
  expect(c.squeal.rms).toBeCloseTo(c.squealTurf.rms, 6);
});

test('the show after a goal is heard in every arena, below the explosion and the horn', async ({ page }) => {
  // When each show has something to say, in seconds after the goal.
  const parts = { neon: [[0.05, 0.4], [0.55, 0.9], [1.1, 1.4]], daylight: [[0.05, 0.25], [0.3, 0.5], [1.2, 1.35]], dunes: [[0.4, 0.8], [0.9, 1.3], [1.7, 2.1]], aurora: [[0.05, 0.2], [0.5, 0.8], [1.1, 1.4]] } as const;
  const all = await page.evaluate(async (parts) => {
    const { show } = window.lab;
    const [goal, explosion, horn] = await Promise.all((['goal', 'explosion', 'horn'] as const).map((what) => show('neon', what, 0, 3.2)));
    return { goal, explosion, horn, shows: await Promise.all((Object.keys(parts) as (keyof typeof parts)[]).map(async (arena) => ({
      arena, whole: await show(arena, 'show', 0, 3.2), after: await show(arena, 'show', 3.2, 3.8),
      heard: await Promise.all(parts[arena].map(([from, to]) => show(arena, 'show', from, to))),
    }))) };
  }, parts);
  for (const { arena, whole, after, heard } of all.shows) {
    expect(whole.valid, arena).toBe(true);
    expect(whole.peak, arena).toBeLessThan(all.explosion.peak * 0.6);
    expect(whole.rms, arena).toBeLessThan(all.explosion.rms * 0.6);
    expect(whole.rms, arena).toBeLessThan(all.horn.rms * 0.8);
    for (const part of heard) expect(part.rms, arena).toBeGreaterThan(all.goal.rms * 0.12);
    expect(after.rms, arena).toBeLessThan(0.001);
  }
});

test('slow motion makes sounds lower and longer', async ({ page }) => {
  const [normal, slow, engine, slowEngine] = await page.evaluate(() => Promise.all([
    window.lab.shot('hit', 1, 1), window.lab.shot('hit', 1, 0.3), window.lab.car({ speed: 20 }), window.lab.car({ speed: 20 }, 0.3),
  ]));
  expect(slow.seconds).toBeGreaterThan(normal.seconds * 1.8);
  expect(slow.pitch / slow.seconds).toBeLessThan((normal.pitch / normal.seconds) * 0.75);
  expect(slowEngine.pitch).toBeLessThan(engine.pitch * 0.75);
});

test('cars sound like what they are doing', async ({ page }) => {
  const c = await page.evaluate(async () => {
    const { car } = window.lab;
    const [idle, fast, coasting, boost, slide, air, wreck] = await Promise.all([
      car({}), car({ speed: 22, throttle: 1 }), car({ speed: 14 }), car({ speed: 14, boosting: true }),
      car({ speed: 14, sliding: true, up: { x: 1, y: 0, z: 0 } }), car({ speed: 14, supersonic: true }), car({ speed: 14, boosting: true, demolished: true }),
    ]);
    return { idle, fast, coasting, boost, slide, air, wreck };
  });
  for (const [name, m] of Object.entries(c)) expect(m.valid, name).toBe(true);
  expect(c.idle.rms).toBeGreaterThan(0.002);
  expect(c.fast.pitch).toBeGreaterThan(c.idle.pitch * 1.5);
  expect(c.boost.rms).toBeGreaterThan(c.coasting.rms * 1.5);
  expect(c.slide.rms).toBeGreaterThan(c.coasting.rms * 1.02);
  expect(c.air.rms).toBeGreaterThan(c.coasting.rms * 1.02);
  expect(c.wreck.rms).toBeLessThan(0.0005);
});

test('the crowd swells near a goal, roars for one and settles again', async ({ page }) => {
  const [calm, danger, goal, after] = await page.evaluate(() => Promise.all([
    window.lab.crowd(0), window.lab.crowd(1), window.lab.crowd(0, 1, 0.1), window.lab.crowd(0, 1, 12),
  ]));
  expect(calm.rms).toBeGreaterThan(0.004);
  expect(danger.rms).toBeGreaterThan(calm.rms * 1.8);
  expect(goal.rms).toBeGreaterThan(danger.rms * 1.3);
  expect(after.rms).toBeLessThan(calm.rms * 1.2);
});

test('nothing clips when everything happens at once', async ({ page }) => {
  for (const ground of ['turf', 'sand', 'snow'] as const) {
    const m = await page.evaluate((g) => window.lab.everything(g), ground);
    expect(m.valid).toBe(true);
    expect(m.peak).toBeLessThan(0.99);
    expect(m.peak).toBeGreaterThan(0.3);
  }
});
