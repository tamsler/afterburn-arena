import * as THREE from 'three';
import { ARENA } from '../../sim/constants';
import { both, mirror, Parts, type Look, type P2, type P3 } from './parts';

const { goalHalfWidth: GW, goalHeight: GH } = ARENA;
const WHITE: Look = { color: 0xe9edf2, metal: 0.15, rough: 0.35 };
const STEEL: Look = { color: 0x8d97a5, metal: 0.7, rough: 0.35 };

/** The display over the bar, and the size of its dots. Its middle is at x = 0. */
export const DISPLAY = { half: 8.3, low: GH + 0.55, high: GH + 2.08, dot: 0.17 };
/** The banners hang from here. */
export const BANNER = { top: 10.9, long: 5.8 };

/** Daylight: white posts and a net, under an arch of steel with banners and a display. */
export function stadiumGoal(): THREE.BufferGeometry {
  const p = new Parts();
  const [X, Z] = [[10.6, 12.1], [0.35, 1.3]];
  both((s) => {
    p.tube([s * (GW + 0.42), 0, 0.32], [s * (GW + 0.42), GH + 0.6, 0.32], 0.24, WHITE, 18);
    // Square masts of tubes with diagonal braces.
    for (const x of X) for (const z of Z) p.tube([s * x, 0, z], [s * x, 11.6, z], 0.1, WHITE);
    for (let i = 0; i < 8; i++) {
      const y = i * 1.45;
      p.tube([s * X[i % 2], y, Z[0]], [s * X[(i + 1) % 2], y + 1.45, Z[0]], 0.055, WHITE, 6);
      p.tube([s * X[0], y, Z[0]], [s * X[1], y, Z[0]], 0.05, WHITE, 6);
      p.tube([s * X[1], y, Z[i % 2]], [s * X[1], y + 1.45, Z[(i + 1) % 2]], 0.05, WHITE, 6);
    }
    p.box(2.1, 0.5, 1.3, [s * 11.35, 0.25, 0.82], STEEL);
    p.box(1.9, 0.22, 1.25, [s * 11.35, 11.7, 0.83], STEEL);

    // A long banner on an arm beside each mast, free to wave both ways.
    const x = s * 13;
    p.tube([s * 12.1, BANNER.top + 0.06, 0.8], [s * 13.75, BANNER.top + 0.06, 0.8], 0.06, STEEL);
    p.add(new THREE.BoxGeometry(1.25, BANNER.long, 0.03, 1, 40, 1).translate(x, BANNER.top - BANNER.long / 2, 0.8), { color: 0x141414, rough: 0.9, kind: 'cloth', glow: 0.62 });
    for (const top of [9.6, 8.7]) for (const [a, b] of [[-0.4, 0], [0, 0.4]] as const) {
      // Chevrons made of short pieces, so that they wave with the cloth.
      const drop = (t: number) => top - 0.62 * (1 - Math.abs(t) / 0.4);
      for (let i = 0; i < 4; i++) {
        const [t0, t1] = [a + ((b - a) * i) / 4, a + ((b - a) * (i + 1)) / 4];
        p.box(Math.hypot(t1 - t0, drop(t1) - drop(t0)) * 1.15, 0.17, 0.05, [x + (t0 + t1) / 2, (drop(t0) + drop(t1)) / 2, 0.8], { ...WHITE, kind: 'cloth' }, Math.atan2(drop(t1) - drop(t0), t1 - t0));
      }
    }
    p.tube([x - 0.62, BANNER.top - BANNER.long, 0.8], [x + 0.62, BANNER.top - BANNER.long, 0.8], 0.05, { ...STEEL, kind: 'cloth' }, 6);
  });

  // The arch between the masts: two tubes with a zigzag.
  const arch = (r: number): P2[] => Array.from({ length: 27 }, (_, i) => [Math.cos((Math.PI * i) / 26) * 11.35, 8.1 + Math.sin((Math.PI * i) / 26) * r]);
  const [low, high] = [arch(3.6), arch(5)];
  const deep = ([x, y]: P2): P3 => [x, y, 0.62];
  for (let i = 1; i < low.length; i++) {
    for (const a of [low, high]) p.tube(deep(a[i - 1]), deep(a[i]), 0.13, WHITE);
    p.tube(deep((i % 2 ? low : high)[i - 1]), deep((i % 2 ? high : low)[i]), 0.05, WHITE, 6);
  }

  // The display, hung from the arch.
  p.slab(mirror([[8.9, GH + 0.35], [8.55, GH + 2.28], [0, GH + 2.28]]), 0.12, 0.5, { color: 0x10151d, rough: 0.4, metal: 0.4 });
  p.box(DISPLAY.half * 2, DISPLAY.high - DISPLAY.low, 0.02, [0, (DISPLAY.high + DISPLAY.low) / 2, 0.115], { color: 0x05070a, rough: 0.5, kind: 'display', glow: 1.7 });
  for (let i = -4; i <= 4; i++) p.tube([i * 2, GH + 2.2, 0.5], [i * 2, 8.1 + 3.6 * Math.sqrt(1 - ((i * 2) / 11.35) ** 2), 0.62], 0.03, STEEL, 5);
  return p.done();
}
