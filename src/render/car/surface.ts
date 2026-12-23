import * as THREE from 'three';
import type { Shapes, Spot, Surface } from './shapes';
import { steps, vec } from './shapes';

/** A value that changes along the car. Z points to the front. */
export type Curve = (z: number) => number;

/** A smooth curve through points, listed from back to front, that never swings beyond its neighbors. */
export function curve(...keys: [z: number, value: number][]): Curve {
  const n = keys.length;
  const slope = keys.slice(1).map(([z, v], i) => (v - keys[i][1]) / (z - keys[i][0]));
  const tangent = keys.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === n - 1) return slope[n - 2];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (z) => {
    if (z <= keys[0][0]) return keys[0][1];
    if (z >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (z > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0];
    const t = (z - keys[i][0]) / h;
    const u = 1 - t;
    return keys[i][1] * (1 + 2 * t) * u * u + tangent[i] * h * t * u * u + keys[i + 1][1] * (3 - 2 * t) * t * t - tangent[i + 1] * h * t * t * u;
  };
}

/** A smooth line through points in a cross-section, with `t` from 0 at the first to 1 at the last. */
export function through(points: [number, number][], before: [number, number], after: [number, number], t: number): [number, number] {
  const all = [before, ...points, after];
  const last = points.length - 1;
  const i = Math.min(last - 1, Math.floor(t * last));
  const f = t * last - i;
  const at = (k: 0 | 1) => {
    const [a, b, c, d] = [all[i][k], all[i + 1][k], all[i + 2][k], all[i + 3][k]];
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
  };
  return [at(0), at(1)];
}

/** Gives a surface its directions by looking at the points close by. The surface faces along dA × dB. */
export function facing(at: (a: number, b: number) => THREE.Vector3, [a0, a1]: [number, number], range: [number, number] | ((a: number) => [number, number])): Surface {
  const e = 1e-3;
  return (a, b) => {
    const [b0, b1] = typeof range === 'function' ? range(a) : range;
    const da = at(Math.min(a1, a + e), b).sub(at(Math.max(a0, a - e), b));
    const db = at(a, Math.min(b1, b + e)).sub(at(a, Math.max(b0, b - e)));
    return { p: at(a, b), n: da.cross(db).normalize() };
  };
}

export interface Arch { z: number; y: number; r: number }

/** The outer skin of a car's left side, as curves along the car. */
export interface Outline {
  from: number;
  to: number;
  /** Height on the center line. */
  centerY: Curve;
  /** The highest line of the fenders. */
  crestX: Curve;
  crestY: Curve;
  /** The sharp line along the side, where the upper surface meets the side. */
  waistX: Curve;
  waistY: Curve;
  /** The lower edge. */
  sillX: Curve;
  sillY: Curve;
  /** How far the doors are drawn in between waist and sill. */
  tuck: Curve;
  /** How far the ends are swept, for a rounded nose and tail when seen from above. */
  sweep: Curve;
  arches: Arch[];
}

/**
 * The skin of a car. `top` runs from the center line (0) to the waist (1), and `side` from there down, by height.
 * Every part that sits on the car asks one of them where it is, so that it can neither float nor be buried.
 */
export class Skin {
  readonly top: Surface;
  readonly side: Surface;

  constructor(readonly o: Outline) {
    const range: [number, number] = [o.from, o.to];
    this.top = facing((z, t) => this.topPoint(z, t), range, [0, 1]);
    // Facing outward means running upward first, so the height counts downward here.
    const side = facing((z, down) => this.sidePoint(z, -down), range, (z) => [-o.waistY(z), -o.sillY(z)]);
    this.side = (z, y) => side(z, -y);
  }

  private sweep(x: number, y: number, z: number): THREE.Vector3 {
    return vec(x, y, z + this.o.sweep(z) * x * x);
  }

  private topPoint(z: number, t: number): THREE.Vector3 {
    const { o } = this;
    const [c, kx, ky, wx, wy] = [o.centerY(z), o.crestX(z), o.crestY(z), o.waistX(z), o.waistY(z)];
    const valley: [number, number] = [kx * 0.55, c + (ky - c) * 0.32];
    const [x, y] = through(
      [[0, c], valley, [kx, ky], [kx + (wx - kx) * 0.74, wy + (ky - wy) * 0.68], [wx, wy]],
      [-valley[0], valley[1]], [wx + (wx - kx) * 0.02, wy - (ky - wy) * 0.6], t,
    );
    return this.sweep(x, y, z);
  }

  private sidePoint(z: number, y: number): THREE.Vector3 {
    const { o } = this;
    const [top, low] = [o.waistY(z), o.sillY(z)];
    const u = (top - y) / (top - low);
    return this.sweep(o.waistX(z) + (o.sillX(z) - o.waistX(z)) * u - o.tuck(z) * Math.sin(Math.PI * Math.min(1, Math.max(0, u))), y, z);
  }

  /** Height of the lower edge of the side: the sill, or the arch over a wheel. */
  edge(z: number): number {
    let y = this.o.sillY(z);
    for (const a of this.o.arches) {
      const h = a.r * a.r - (z - a.z) ** 2;
      if (h > 0) y = Math.max(y, a.y + Math.sqrt(h));
    }
    return y;
  }

  /** Where on the upper surface something at distance `x` from the center line stands. */
  across(z: number, x: number): number {
    let [lo, hi] = [0, 1];
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (this.topPoint(z, mid).x < x) lo = mid; else hi = mid; }
    return lo;
  }

  /** Angles at which an arch meets the sill, measured from the front. */
  span(a: Arch): [number, number] {
    const meets = (end: number) => {
      let [lo, hi] = [end, Math.PI / 2];
      for (let i = 0; i < 30; i++) {
        const v = (lo + hi) / 2;
        if (a.y + a.r * Math.sin(v) < this.o.sillY(a.z + a.r * Math.cos(v))) lo = v; else hi = v;
      }
      return hi;
    };
    return [meets(-0.3), meets(Math.PI + 0.3)];
  }

  /** The underside, from the center line (0) to the sill (1). */
  under(z: number, t: number): THREE.Vector3 {
    return this.sweep(this.o.sillX(z) * t, this.o.sillY(z), z);
  }

  /** Places along the car that are sampled: evenly, and closely around the arches so that they come out round. */
  private places(n: number): number[] {
    const { o } = this;
    const near = o.arches.flatMap((a) => { const [p, q] = this.span(a); return steps(p, q, 24).map((v) => a.z + a.r * Math.cos(v)); });
    const free = steps(o.from, o.to, n).filter((z) => o.arches.every((a) => Math.abs(z - a.z) > a.r));
    return [...free, ...near].sort((a, b) => a - b).filter((z, i, all) => i === 0 || z - all[i - 1] > 1e-6);
  }

  /** Adds the painted skin. The side changes to the darker shade below the line `split`. */
  build(s: Shapes, split: Curve): void {
    const { o } = this;
    s.grid('paint', this.top, steps(o.from, o.to, 50), steps(0, 1, 16));
    const zs = this.places(44);
    // Add the places where the line of the darker shade runs into an arch.
    const above = (z: number) => this.edge(z) - split(z);
    for (let i = zs.length - 1; i > 0; i--) {
      let [lo, hi] = [zs[i - 1], zs[i]];
      if (above(lo) * above(hi) >= 0) continue;
      const rising = above(hi) > 0;
      for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (above(mid) > 0 === rising) hi = mid; else lo = mid; }
      zs.splice(i, 0, lo);
    }
    const strip = (from: Curve, to: Curve, rows: number): Surface => (z, v) => this.side(z, from(z) + (to(z) - from(z)) * (v / rows));
    const upperEnd = (z: number) => Math.min(o.waistY(z), Math.max(split(z), this.edge(z)));
    s.grid('paint', strip(o.waistY, upperEnd, 4), zs, steps(0, 4, 4));
    s.grid('shade', strip(upperEnd, (z) => Math.min(upperEnd(z), this.edge(z)), 3), zs, steps(0, 3, 3));
  }

  /** A trim of some `width` around each arch, and the dark well behind it, which reaches in to `inner`. */
  buildArches(s: Shapes, inner: number, width = 0.011): void {
    for (const a of this.o.arches) {
      const [p, q] = this.span(a);
      const angles = steps(p, q, 22);
      const on = (v: number, r: number, out: number): THREE.Vector3 => {
        const [z, y] = [a.z + r * Math.cos(v), a.y + r * Math.sin(v)];
        const spot = this.side(Math.min(this.o.to, Math.max(this.o.from, z)), Math.max(this.o.sillY(z), Math.min(y, this.o.waistY(z))));
        return spot.p.setX(spot.p.x + out);
      };
      const heart = vec(0.4, a.y, a.z);
      // The ends of the car are swept, so the underside is not straight where it meets the well.
      for (const v of [p, q]) {
        const [z, e] = [a.z + a.r * Math.cos(v), on(v, a.r, 0)];
        s.quad('dark', vec(inner, e.y, e.z), this.under(z, inner / this.o.sillX(z)), this.under(z, 1), e, vec(0, 1, a.z));
      }
      for (let i = 0; i < angles.length - 1; i++) {
        const ring = (v: number) => [on(v, a.r, -0.004), on(v, a.r, 0.007), on(v, a.r + width, 0.007), on(v, a.r + width + 0.005, -0.002)];
        const [g, h] = [ring(angles[i]), ring(angles[i + 1])];
        for (let k = 0; k < 3; k++) {
          // The first face looks at the wheel, the others look away from the car.
          const inside = k === 0 ? g[0].clone().sub(heart).multiplyScalar(2).add(heart) : vec(0, g[k].y - 0.05 * Math.sin(angles[i]), g[k].z);
          s.quad('dark', g[k], h[k], h[k + 1], g[k + 1], inside);
        }
        // The well: its ceiling, and the wall that closes it toward the middle of the car.
        const deep = (e: THREE.Vector3) => vec(inner, e.y, e.z);
        s.quad('dark', g[0], h[0], deep(h[0]), deep(g[0]), g[0].clone().sub(heart).multiplyScalar(2).add(heart));
        const low = (e: THREE.Vector3) => vec(inner, this.o.sillY(e.z) - 0.002, e.z);
        s.quad('dark', deep(g[0]), deep(h[0]), low(h[0]), low(g[0]), vec(0, a.y, a.z));
      }
    }
  }

  /** Closes one end with a recessed dark face inside a painted rim, and returns the outline of the recess. */
  buildEnd(s: Shapes, front: boolean, rim: number, depth: number): THREE.Vector3[] {
    const { o } = this;
    const z = front ? o.to : o.from;
    const dir = front ? 1 : -1;
    const outer = [
      ...steps(0, 1, 16).map((t) => this.top(z, t).p),
      ...steps(o.waistY(z), o.sillY(z), 8).slice(1).map((y) => this.side(z, y).p),
      ...steps(1, 0, 10).slice(1).map((t) => { const e = this.side(z, o.sillY(z)).p; return this.sweep(e.x * t, e.y, z); }),
    ];
    const middle = vec(0, (o.centerY(z) + o.sillY(z)) / 2, z);
    const inset = outer.map((p) => {
      const q = p.clone();
      const w = o.waistX(z);
      q.x = p.x * (1 - rim / w);
      q.y = middle.y + (p.y - middle.y) * Math.max(0.2, 1 - rim / Math.abs(o.centerY(z) - middle.y));
      return q;
    });
    const back = inset.map((p) => p.clone().setZ(p.z - dir * depth));
    const behind = middle.clone().setZ(z - dir);
    const floor = middle.clone().setZ(middle.z - dir * depth);
    for (let i = 0; i < outer.length - 1; i++) {
      s.quad('paint', outer[i], outer[i + 1], inset[i + 1], inset[i], behind);
      s.quad('dark', inset[i], inset[i + 1], back[i + 1], back[i], inset[i].clone().sub(middle).multiplyScalar(3).add(middle));
      s.flat('dark', back[i], back[i + 1], floor, behind);
    }
    return back;
  }
}

/** A narrow line on a surface, through the given places. */
export function ribbon(s: Shapes, finish: Parameters<Shapes['grid']>[0], surface: Surface, line: [number, number][], width: number, lift: number): void {
  const spots = line.map(([a, b]) => surface(a, b));
  const edge = (i: number, side: number): Spot => {
    const { p, n } = spots[i];
    const along = spots[Math.min(spots.length - 1, i + 1)].p.clone().sub(spots[Math.max(0, i - 1)].p);
    return { p: p.clone().addScaledVector(along.cross(n).normalize(), (side * width) / 2).addScaledVector(n, lift), n };
  };
  for (let i = 0; i < spots.length - 1; i++) {
    s.tri(finish, edge(i, -1), edge(i + 1, -1), edge(i + 1, 1));
    s.tri(finish, edge(i, -1), edge(i + 1, 1), edge(i, 1));
  }
}
