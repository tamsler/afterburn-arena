import * as THREE from 'three';
import { CAR } from '../../sim/constants';
import { Shapes, steps, vec, type Meshes, type Spot } from './shapes';

const R = CAR.wheelRadius;
/** Half the width of the tire. */
export const TIRE = 0.055;
const BLOCKS = 30;

/** A point on a wheel: `x` toward the outside, `r` from the axle, `v` around it. */
const at = (x: number, r: number, v: number) => vec(x, r * Math.sin(v), r * Math.cos(v));

/** Turns an outline of [x, r] points around the axle, smooth around it and flat across. */
function lathe(s: Shapes, finish: Parameters<Shapes['grid']>[0], line: [number, number][], around: number, inward = false): void {
  for (let k = 0; k < line.length - 1; k++) {
    const [[x0, r0], [x1, r1]] = [line[k], line[k + 1]];
    const len = Math.hypot(x1 - x0, r1 - r0) * (inward ? -1 : 1);
    const [nx, nr] = [-(r1 - r0) / len, (x1 - x0) / len];
    s.grid(finish, (v, t): Spot => ({ p: at(x0 + (x1 - x0) * t, r0 + (r1 - r0) * t, v), n: at(nx, nr, v) }), steps(0, Math.PI * 2, around), [0, 1]);
  }
}

/** The left wheel, with its outside toward +X, and its mirror image. */
function buildWheel(): { wheels: [Meshes, Meshes]; calipers: [Meshes, Meshes] } {
  const s = new Shapes();
  // Tire: a carcass, with two rows of tread blocks on it that are offset from each other.
  lathe(s, 'tire', [[-TIRE, 0.12], [-TIRE, R - 0.014], [-TIRE + 0.008, R - 0.007], [TIRE - 0.008, R - 0.007], [TIRE, R - 0.014], [TIRE + 0.001, 0.142], [TIRE - 0.004, 0.122]], 40);
  const step = (Math.PI * 2) / BLOCKS;
  for (let i = 0; i < BLOCKS; i++) for (const [x0, x1, shift] of [[-TIRE + 0.004, -0.004, 0], [0.004, TIRE - 0.004, 0.5]]) {
    const [v0, v1] = [(i + shift) * step, (i + shift + 0.68) * step];
    // The blocks point slightly forward toward the middle.
    const skew = (x: number) => (Math.abs(x) < 0.01 ? 0.22 * step : 0);
    const c = (x: number, r: number, v: number) => at(x, r, v + skew(x));
    const [lo, hi] = [R - 0.009, R];
    const inside = at((x0 + x1) / 2, R - 0.02, (v0 + v1) / 2);
    s.quad('tire', c(x0, hi, v0), c(x1, hi, v0), c(x1, hi, v1), c(x0, hi, v1), inside);
    for (const v of [v0, v1]) s.quad('tire', c(x0, lo, v), c(x1, lo, v), c(x1, hi, v), c(x0, hi, v), inside);
    for (const x of [x0, x1]) s.quad('tire', c(x, lo, v0), c(x, lo, v1), c(x, hi, v1), c(x, hi, v0), inside);
  }
  // Rim: a polished lip, a dark barrel behind it, and a wall that closes it toward the car.
  lathe(s, 'spokes', [[TIRE - 0.004, 0.123], [TIRE + 0.001, 0.12], [TIRE + 0.001, 0.112], [TIRE - 0.008, 0.108]], 40);
  lathe(s, 'dark', [[TIRE - 0.008, 0.108], [-0.03, 0.104], [-0.03, 0.01]], 32, true);
  lathe(s, 'dark', [[-0.03, 0.104], [-TIRE, 0.12]], 32);
  // Brake disc with a hub.
  lathe(s, 'steel', [[-0.004, 0.092], [0.006, 0.092], [0.006, 0.045]], 32);
  lathe(s, 'dark', [[0.006, 0.045], [0.014, 0.04], [0.014, 0.012]], 24);
  // Five double spokes, drawn in toward the hub.
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) {
    const v = (i / 5) * Math.PI * 2 + Math.PI / 2;
    const beam = (r: number, x: number, away: number, wide: number, thick: number) => {
      const across = v + Math.PI / 2;
      const p = (dx: number, w: number) => at(x + dx, r, v).add(at(0, side * away + w, across));
      return [p(0, -wide), p(0, wide), p(-thick, wide), p(-thick, -wide)];
    };
    const rings = [beam(0.014, 0.032, 0.008, 0.008, 0.016), beam(0.06, 0.04, 0.0125, 0.0068, 0.013), beam(0.114, TIRE - 0.004, 0.0265, 0.0085, 0.013)];
    for (let k = 0; k < 2; k++) {
      const [g, h] = [rings[k], rings[k + 1]];
      const inside = [...g, ...h].reduce((sum, p) => sum.add(p), vec(0, 0, 0)).divideScalar(8);
      for (let j = 0; j < 4; j++) s.quad('spokes', g[j], h[j], h[(j + 1) % 4], g[(j + 1) % 4], inside);
    }
  }
  lathe(s, 'dark', [[0.022, 0.024], [0.034, 0.021], [0.036, 0.0]], 20);
  // The light at the edge of the rim.
  s.add('neon', new THREE.TorusGeometry(0.1225, 0.0026, 4, 40).rotateY(Math.PI / 2).translate(TIRE + 0.001, 0, 0), undefined, true);

  // The caliper grips the disc from behind and stays put while the wheel turns.
  const c = new Shapes();
  const arc = steps(2.35, 3.3, 8);
  for (let i = 0; i < arc.length - 1; i++) {
    const ring = (v: number) => [at(-0.014, 0.06, v), at(0.021, 0.06, v), at(0.019, 0.099, v), at(-0.014, 0.099, v)];
    const [g, h] = [ring(arc[i]), ring(arc[i + 1])];
    const inside = at(0.003, 0.08, (arc[i] + arc[i + 1]) / 2);
    for (let j = 0; j < 4; j++) c.quad('accent', g[j], h[j], h[(j + 1) % 4], g[(j + 1) % 4], inside);
    if (i === 0) c.quad('accent', g[0], g[1], g[2], g[3], inside);
    if (i === arc.length - 2) c.quad('accent', h[0], h[1], h[2], h[3], inside);
  }
  return { wheels: [s.meshes(), s.meshes(true)], calipers: [c.meshes(), c.meshes(true)] };
}

/** All bodies use the same wheels. */
export const WHEEL = buildWheel();
