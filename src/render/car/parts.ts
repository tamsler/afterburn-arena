import * as THREE from 'three';
import { steps, vec, type Finish, type Shapes, type Surface } from './shapes';
import { curve, facing, ribbon, through, type Curve, type Skin } from './surface';

/** Parts that several bodies have. All are built for the left side and mirrored by `Shapes.both`. */

/** A thin plate that stands upright along the car. */
export function plate(s: Shapes, finish: Finish, outline: [z: number, y: number][], x: number, thick: number): void {
  const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  // The outline is drawn in the plane of length and height, and has its thickness across the car.
  g.applyMatrix4(new THREE.Matrix4().makeBasis(vec(0, 0, 1), vec(0, 1, 0), vec(-1, 0, 0)));
  g.translate(x + thick / 2, 0, 0);
  s.add(finish, g);
}

/** A straight bar between two places. */
export function rod(s: Shapes, finish: Finish, from: THREE.Vector3, to: THREE.Vector3, thick: number, deep = thick): void {
  const along = to.clone().sub(from);
  const place = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(vec(1, 0, 0), along.clone().normalize()));
  s.add(finish, new THREE.BoxGeometry(along.length(), thick, deep), place.setPosition(from.clone().lerp(to, 0.5)));
}

/** A round lamp that faces forward: a ring of light around a small bright core, in a dark housing. */
export function roundLamp(s: Shapes, x: number, y: number, z: number, r: number): void {
  const at = (dz: number) => new THREE.Matrix4().makeTranslation(x, y, z + dz);
  s.add('dark', new THREE.CylinderGeometry(r, r, 0.044, 18).rotateX(Math.PI / 2), at(-0.022));
  s.add('lamp', new THREE.TorusGeometry(r * 0.86, r * 0.055, 3, 22), at(0.001), true);
  s.add('beam', new THREE.CircleGeometry(r * 0.42, 18), at(0.0015));
  s.add('steel', new THREE.RingGeometry(r * 0.46, r * 0.58, 20), at(0.0012));
}

export interface CanopyShape {
  from: number;
  to: number;
  roof: Curve;
  /** Half the width of the roof, and of the canopy where it meets the body. */
  topX: Curve;
  baseX: Curve;
  /** How far the edge of the roof is below its middle, as a part of the height. Small for a flat roof. */
  edge?: number;
  bulge?: number;
}

/** The part with the windows. `t` runs from the middle of the roof (0) over its edge (0.5) down to the body (1). */
export function canopy(skin: Skin, { from, to, roof, topX, baseX, edge = 0.15, bulge = 0.014 }: CanopyShape): Surface {
  const at = (z: number, t: number) => {
    const [r, kx, bx] = [roof(z), topX(z), baseX(z)];
    const by = skin.top(z, skin.across(z, bx)).p.y - 0.012;
    const drop = Math.max(0.004, r - by);
    const [x, y] = through(
      [[0, r], [kx * 0.62, r - drop * edge * 0.2], [kx, r - drop * edge], [(kx + bx) / 2 + bulge, r - drop * 0.55], [bx, by]],
      [-kx * 0.62, r - drop * edge * 0.2], [bx + 0.03, by - drop * 0.45], t,
    );
    return vec(x, y, z);
  };
  return facing(at, [from, to], [0, 1]);
}

type Edge = (t: number) => number;
/** A window in a dark frame. */
export function pane(s: Shapes, on: Surface, from: Edge, to: Edge, ts: [number, number], frame = 0.009): void {
  s.panel('dark', on, (t) => from(t) - frame, (t) => to(t) + frame, [Math.max(0, ts[0] - frame * 2), ts[1] + frame * 1.6], 0.0016, 12, 6);
  s.panel('glass', on, from, to, ts, 0.0036, 12, 6);
}

/** A line between two panels of the body. */
export const seam = (s: Shapes, on: Surface, line: [number, number][]): void => ribbon(s, 'dark', on, line, 0.0045, 0.0012);

/** A mirror on an arm. */
export function mirror(s: Shapes, root: THREE.Vector3, head: THREE.Vector3, size = 1): void {
  const reach = head.clone().sub(root).normalize().multiplyScalar(0.006);
  rod(s, 'dark', root.clone().sub(reach), head.clone().add(reach), 0.006, 0.016);
  s.add('paint', new THREE.SphereGeometry(1, 14, 9), new THREE.Matrix4().makeScale(0.034 * size, 0.019 * size, 0.026 * size).setPosition(head.x, head.y, head.z - 0.002), true);
  s.box('glass', 0.046 * size, 0.022 * size, 0.008, head.x, head.y, head.z - 0.002 - 0.021 * size);
}

/** The underside from nose to tail. It leaves room for the wheels in their arches, and for the diffuser. */
export function floor(s: Shapes, skin: Skin): void {
  const { from, to, arches } = skin.o;
  const wells = arches.map((a) => skin.span(a).map((v) => a.z + a.r * Math.cos(v)));
  const [tail, start] = [Math.min(...wells.flat()), -0.455];
  const cuts = [tail, start, ...wells.flat()];
  const zs = [...steps(from, to, 22), ...cuts].sort((a, b) => a - b).filter((z, i, all) => i === 0 || z - all[i - 1] > 1e-6);
  for (let i = 0; i < zs.length - 1; i++) {
    const [p, q] = [zs[i], zs[i + 1]];
    const mid = (p + q) / 2;
    // Between these two, the diffuser closes the car.
    if (mid > tail && mid < start) continue;
    const inWell = wells.some(([front, rear]) => mid < front && mid > rear);
    const at = (z: number, t: number) => skin.under(z, inWell ? (t * 0.225) / skin.o.sillX(z) : t);
    const ts = steps(0, 1, inWell ? 1 : 4);
    for (let k = 0; k < ts.length - 1; k++) s.quad('dark', at(p, ts[k]), at(p, ts[k + 1]), at(q, ts[k + 1]), at(q, ts[k]), vec(0, 1, mid));
  }
}

/** A skirt along the sill, with a line of light on it. */
export function skirt(s: Shapes, skin: Skin, from: number, to: number): void {
  const zs = steps(from, to, 14);
  const section = (z: number) => {
    const { x } = skin.side(z, skin.o.sillY(z) + 0.005).p;
    return [vec(x - 0.03, -0.13, z), vec(x + 0.014, -0.136, z), vec(x + 0.022, -0.15, z), vec(x + 0.018, -0.163, z), vec(x - 0.03, -0.163, z)];
  };
  for (let i = 0; i < zs.length - 1; i++) {
    const [g, h] = [section(zs[i]), section(zs[i + 1])];
    const inside = vec((g[0].x + h[0].x) / 2, -0.148, (zs[i] + zs[i + 1]) / 2);
    for (let k = 0; k < 4; k++) s.quad('dark', g[k], h[k], h[k + 1], g[k + 1], inside);
    const lit = (p: THREE.Vector3[]) => [p[1].clone().lerp(p[2], 0.1).add(vec(0.0025, 0, 0)), p[1].clone().lerp(p[2], 0.7).add(vec(0.0025, 0, 0))];
    if (i > 0 && i < zs.length - 2) s.quad('neon', lit(g)[0], lit(h)[0], lit(h)[1], lit(g)[1], inside);
  }
  for (const end of [zs[0], zs[zs.length - 1]]) {
    const p = section(end);
    const inside = vec(p[0].x, -0.148, (from + to) / 2);
    s.quad('dark', p[0], p[1], p[2], p[3], inside);
    s.flat('dark', p[0], p[3], p[4], inside);
  }
}

/** A flat blade under the nose. Its edge is at `front` in the middle and swept back by `sweep`. Its sides stay ahead of the wheels. */
export function splitter(s: Shapes, front: number, sweep: number, half: number): void {
  const lip = (x: number) => front - sweep * x * x;
  const xs = [...steps(0, 0.215, 5), ...steps(0.215, half, 5).slice(1)];
  const [hi, lo] = [-0.143, -0.155];
  for (let i = 0; i < xs.length - 1; i++) {
    const [a, b] = [xs[i], xs[i + 1]];
    const back = a < 0.21 ? 0.5 : 0.622;
    const inside = vec((a + b) / 2, -0.149, (back + lip(b)) / 2);
    s.quad('dark', vec(a, hi, back), vec(b, hi, back), vec(b, hi, lip(b)), vec(a, hi, lip(a)), inside);
    s.quad('dark', vec(a, lo, back), vec(b, lo, back), vec(b, lo, lip(b)), vec(a, lo, lip(a)), inside);
    s.quad('dark', vec(a, hi, lip(a)), vec(b, hi, lip(b)), vec(b, lo, lip(b)), vec(a, lo, lip(a)), inside);
    s.quad('dark', vec(a, hi, back), vec(b, hi, back), vec(b, lo, back), vec(a, lo, back), inside);
  }
  s.quad('dark', vec(half, hi, 0.622), vec(half, hi, lip(half)), vec(half, lo, lip(half)), vec(half, lo, 0.622), vec(0, -0.149, 0.625));
}

/** A level slat across a grille, from the middle out to `half`. */
export function slat(s: Shapes, y: number, half: number, z: (x: number) => number, high = 0.005): void {
  const xs = steps(0, half, 6);
  for (let k = 0; k < xs.length - 1; k++) {
    const [a, b] = [xs[k], xs[k + 1]];
    for (const inside of [vec(0, y, 0), vec(0, y, 2)]) {
      s.quad('steel', vec(a, y, z(a)), vec(b, y, z(b)), vec(b, y + high, z(b) - 0.004), vec(a, y + high, z(a) - 0.004), inside);
    }
  }
}

/** A tail light from the middle out to `half`, `deep` thick. */
export function tailBar(s: Shapes, half: number, y: (x: number) => number, z: (x: number) => number, high = 0.01, deep = 0.032): void {
  const xs = steps(0, half, 10);
  for (let k = 0; k < xs.length - 1; k++) {
    const [a, b] = [xs[k], xs[k + 1]];
    const at = (x: number, up: number, back: number) => vec(x, y(x) + up, z(x) + back);
    s.quad('tail', at(a, 0, 0), at(b, 0, 0), at(b, high, 0), at(a, high, 0), vec(0, 0, 0));
    for (const h of [0, high]) s.quad('tail', at(a, h, 0), at(b, h, 0), at(b, h, deep), at(a, h, deep), vec(a, h === 0 ? 1 : -1, -0.6));
    if (k === xs.length - 2) s.quad('tail', at(b, 0, 0), at(b, high, 0), at(b, high, deep), at(b, 0, deep), vec(0, y(b), z(b)));
  }
}

/** Exhaust with a ring of light. Its place is the same on every body, because flames and trails start there. */
export function exhaust(s: Shapes): void {
  const [x, y] = [0.13, 0.03];
  const pipe = new THREE.LatheGeometry([[0.05, 0.03], [0.058, -0.03], [0.066, -0.03], [0.066, 0.015]].map(([r, l]) => new THREE.Vector2(r, l)), 32).rotateX(Math.PI / 2);
  s.add('dark', pipe, new THREE.Matrix4().makeTranslation(x, y, -0.64));
  s.add('dark', new THREE.CircleGeometry(0.05, 24).rotateY(Math.PI), new THREE.Matrix4().makeTranslation(x, y, -0.61));
  s.add('neon', new THREE.TorusGeometry(0.054, 0.0038, 5, 28), new THREE.Matrix4().makeTranslation(x, y, -0.671), true);
}

/** A floor that rises to the rear, with fins. */
export function diffuser(s: Shapes, fins: number[] = [0.055, 0.155, 0.25]): void {
  s.quad('dark', vec(0, -0.15, -0.44), vec(0.225, -0.15, -0.44), vec(0.3, -0.055, -0.655), vec(0, -0.055, -0.655), vec(0, 1, -0.5));
  for (const x of fins) plate(s, 'dark', [[-0.45, -0.149], [-0.5, -0.158], [-0.662, -0.1], [-0.668, -0.05], [-0.64, -0.05]], x, 0.007);
}

export interface WingShape { y: number; z: number; half: number; chord: number; rise?: number; light?: boolean; finish?: Finish }

/** An airfoil. It is thin on top, bulges below, and rises to the rear and outward. */
export function wing(s: Shapes, { y: y0, z: z0, half, chord, rise = 0.24, light = true, finish = 'accent' }: WingShape): void {
  /** Half the thickness at a part `c` of the length. */
  const thick = (c: number) => 0.085 * (1.48 * Math.sqrt(c) - 0.63 * c - 1.76 * c * c + 1.42 * c ** 3 - 0.51 * c ** 4);
  const point = (x: number, c: number, up: number) => {
    const h = (up > 0 ? 0.35 : -1) * thick(c) * 1.3 + rise * c * c + 0.03 * c;
    return vec(x, y0 + h * chord + 0.012 * (x / half) ** 2, z0 + chord / 2 - c * chord);
  };
  const xs = steps(0, half, 8);
  const cs = steps(0, 1, 14).map((t) => (1 - Math.cos(Math.PI * t)) / 2);
  for (let i = 0; i < cs.length - 1; i++) s.quad(finish, point(half, cs[i], 1), point(half, cs[i + 1], 1), point(half, cs[i + 1], -1), point(half, cs[i], -1), vec(0, y0, z0));
  for (const up of [1, -1]) {
    const face = facing((x, c) => point(x, c, up), [0, half], [0, 1]);
    s.grid(finish, (x, c) => { const { p, n } = face(x, c); return { p, n: n.y * up < 0 ? n.negate() : n }; }, xs, cs);
  }
  if (!light) return;
  for (let i = 0; i < xs.length - 1; i++) {
    const [a, b] = [point(xs[i], 1, 1), point(xs[i + 1], 1, 1)];
    const off = (p: THREE.Vector3, dy: number) => p.clone().add(vec(0, dy, -0.002));
    s.quad('neon', off(a, -0.002), off(b, -0.002), off(b, 0.004), off(a, 0.004), vec(0, y0, 0));
  }
}

/** A scoop on the hood: it rises toward the front and has a dark opening there, with a line of light below. */
export function scoop(s: Shapes, on: Surface, back: number, front: number, t: number, high: number): void {
  const at = (z: number, k: number, up: number) => { const { p, n } = on(z, k); return p.clone().addScaledVector(n, up); };
  const lift = curve([back, 0.001], [back + (front - back) * 0.6, high * 0.85], [front, high]);
  const zs = steps(back, front, 8);
  const ks = steps(0, t, 5);
  const top = facing((z, k) => at(z, k, lift(z)), [back, front], [0, t]);
  s.grid('paint', top, zs, ks);
  const middle = at((back + front) / 2, 0, 0);
  for (let i = 0; i < zs.length - 1; i++) {
    s.quad('paint', at(zs[i], t, -0.004), at(zs[i + 1], t, -0.004), at(zs[i + 1], t, lift(zs[i + 1])), at(zs[i], t, lift(zs[i])), middle);
  }
  for (let j = 0; j < ks.length - 1; j++) {
    s.quad('dark', at(front, ks[j], -0.004), at(front, ks[j + 1], -0.004), at(front, ks[j + 1], high), at(front, ks[j], high), middle);
    const lit = (k: number, up: number) => at(front, k, up).add(vec(0, 0, 0.0015));
    if (j < ks.length - 2) s.quad('neon', lit(ks[j], high * 0.4), lit(ks[j + 1], high * 0.4), lit(ks[j + 1], high * 0.58), lit(ks[j], high * 0.58), middle);
  }
}
