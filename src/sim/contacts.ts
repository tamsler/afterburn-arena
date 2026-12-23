import { surface, type Field } from './arena';
import { limitBall } from './ball';
import { BALL, BUMP, CAR, HIT } from './constants';
import { curve, forwardOf, inverseMassAt, limitCar, pushCar, spinFromImpulse, upOf, velocityAt } from './car';
import {
  add, addTo, clamp, clone, cross, dot, len, norm, onPlane, qInvRotate, qRotate, scale, sub, v3, type Vec3,
} from './math';
import type { BallState, CarState, SimEvent } from './types';

const { half: H, boxOffsetY: OY } = CAR;

/** Points on the body box tested against the arena. Extra points along the sides catch goal posts. */
const BODY_POINTS: Vec3[] = [];
for (const y of [-1, 1]) {
  for (const z of [-1, -0.5, 0, 0.5, 1]) for (const x of [-1, 1]) BODY_POINTS.push(v3(x * H.x, OY + y * H.y, z * H.z));
  for (const z of [-1, 1]) BODY_POINTS.push(v3(0, OY + y * H.y, z * H.z));
}
const BODY_REACH = Math.hypot(H.x, H.y + OY, H.z);
const s = surface();

export const boxCenter = (c: CarState): Vec3 => add(c.pos, scale(upOf(c), OY));

export function carArena(c: CarState, field: Field): void {
  if (field.sample(c.pos.x, c.pos.y, c.pos.z, s).d > BODY_REACH) return;
  for (let pass = 0; pass < 4; pass++) {
    let depth = 0;
    let arm = v3();
    let n = v3();
    for (const p of BODY_POINTS) {
      const a = qRotate(c.rot, p);
      field.sample(c.pos.x + a.x, c.pos.y + a.y, c.pos.z + a.z, s);
      if (-s.d > depth) { depth = -s.d; arm = a; n = v3(s.nx, s.ny, s.nz); }
    }
    if (depth <= 0) return;
    addTo(c.pos, n, depth);
    c.bodyContact = 0.1;
    c.bodyNormal = n;
    const v = velocityAt(c, arm);
    const vn = dot(v, n);
    if (vn >= 0) continue;
    const bounce = vn < -2 ? CAR.bodyRestitution : 0;
    const jn = (-(1 + bounce) * vn) / inverseMassAt(c, arm, n);
    pushCar(c, arm, scale(n, jn));
    const t = onPlane(v, n);
    const slip = len(t);
    if (slip > 1e-3) {
      const dir = scale(t, -1 / slip);
      pushCar(c, arm, scale(dir, Math.min(CAR.bodyFriction * jn, slip / inverseMassAt(c, arm, dir))));
    }
  }
}

/** Resolve a car touching the ball. Returns true if this counts as a new hit. */
export function carBall(c: CarState, ball: BallState, events: SimEvent[]): boolean {
  const center = boxCenter(c);
  const rel = sub(ball.pos, center);
  if (dot(rel, rel) > (BALL.radius + BODY_REACH) ** 2) return false;
  const local = qInvRotate(c.rot, rel);
  const close = v3(clamp(local.x, -H.x, H.x), clamp(local.y, -H.y, H.y), clamp(local.z, -H.z, H.z));
  const gap = sub(local, close);
  const d = len(gap);
  if (d >= BALL.radius) return false;
  const n = qRotate(c.rot, d > 1e-6 ? scale(gap, 1 / d) : v3(0, 1, 0));
  const point = add(center, qRotate(c.rot, close));
  const arm = sub(point, c.pos);
  const depth = BALL.radius - d;
  const total = CAR.mass + BALL.mass;
  addTo(ball.pos, n, (depth * CAR.mass) / total);
  addTo(c.pos, n, (-depth * BALL.mass) / total);

  const vRel = sub(ball.vel, velocityAt(c, arm));
  const vn = dot(vRel, n);
  if (vn >= 0) return false;
  const before = clone(ball.vel);
  const approach = len(sub(ball.vel, c.vel));
  const j = -vn / (1 / BALL.mass + inverseMassAt(c, arm, n) / CAR.mass);
  addTo(ball.vel, n, j / BALL.mass);
  pushCar(c, arm, scale(n, -j / CAR.mass));
  // A little friction, so the ball picks up spin from glancing hits.
  const t = onPlane(vRel, n);
  addTo(ball.spin, cross(n, t), 0.25 / BALL.radius);

  let isHit = false;
  if (c.hitCooldown <= 0) {
    c.hitCooldown = HIT.cooldown;
    isHit = true;
    const fwd = forwardOf(c);
    let dir = sub(ball.pos, c.pos);
    dir.y *= HIT.lift;
    dir = norm(dir);
    dir = norm(add(dir, scale(fwd, -dot(dir, fwd) * HIT.noseReduction)));
    addTo(ball.vel, dir, approach * curve(HIT.curve, approach));
  }
  limitBall(ball);
  limitCar(c);
  if (isHit) {
    events.push({ type: 'hit', car: c.id, strength: len(sub(ball.vel, before)), pos: point, normal: n });
  }
  return isHit;
}

interface Overlap { n: Vec3; depth: number; point: Vec3 }

const corners = (c: CarState, center: Vec3): Vec3[] => {
  const out: Vec3[] = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    out.push(add(center, qRotate(c.rot, v3(x * H.x, y * H.y, z * H.z))));
  }
  return out;
};
const inside = (c: CarState, center: Vec3, p: Vec3): boolean => {
  const l = qInvRotate(c.rot, sub(p, center));
  return Math.abs(l.x) <= H.x + 0.02 && Math.abs(l.y) <= H.y + 0.02 && Math.abs(l.z) <= H.z + 0.02;
};

/** Separating-axis test between two car bodies. The normal points from `a` to `b`. */
export function overlapCars(a: CarState, b: CarState): Overlap | null {
  const ca = boxCenter(a);
  const cb = boxCenter(b);
  const between = sub(cb, ca);
  if (dot(between, between) > (2 * Math.hypot(H.x, H.y, H.z)) ** 2) return null;
  const axes = (c: CarState) => [qRotate(c.rot, v3(1, 0, 0)), upOf(c), forwardOf(c)];
  const aa = axes(a);
  const ab = axes(b);
  const h = [H.x, H.y, H.z];
  const reach = (ax: Vec3[], n: Vec3) =>
    h[0] * Math.abs(dot(ax[0], n)) + h[1] * Math.abs(dot(ax[1], n)) + h[2] * Math.abs(dot(ax[2], n));
  let depth = Infinity;
  let best = v3();
  const test = (n: Vec3): boolean => {
    const l = len(n);
    if (l < 1e-4) return true;
    n = scale(n, 1 / l);
    const gap = dot(between, n);
    const o = reach(aa, n) + reach(ab, n) - Math.abs(gap);
    if (o <= 0) return false;
    if (o < depth) { depth = o; best = gap < 0 ? scale(n, -1) : n; }
    return true;
  };
  for (const n of [...aa, ...ab]) if (!test(n)) return null;
  for (const p of aa) for (const q of ab) if (!test(cross(p, q))) return null;

  const touching = [
    ...corners(a, ca).filter((p) => inside(b, cb, p)),
    ...corners(b, cb).filter((p) => inside(a, ca, p)),
  ];
  let point = scale(add(ca, cb), 0.5);
  if (touching.length) {
    point = v3();
    for (const p of touching) addTo(point, p, 1 / touching.length);
  }
  return { n: best, depth, point };
}

/** True if `a` is driving its front into `b` fast enough to destroy it. */
function demolishes(a: CarState, b: CarState, point: Vec3): boolean {
  if (!a.supersonic || a.team === b.team) return false;
  const local = qInvRotate(a.rot, sub(point, a.pos));
  if (local.z < H.z * 0.45) return false;
  const toB = norm(sub(b.pos, a.pos));
  return dot(norm(a.vel), toB) > 0.6 && dot(sub(a.vel, b.vel), toB) > 4;
}

/** Resolve two cars touching. Returns the ids of cars demolished by the contact. */
export function carCar(a: CarState, b: CarState, events: SimEvent[]): { car: number; by: number }[] {
  const o = overlapCars(a, b);
  if (!o) return [];
  const demos: { car: number; by: number }[] = [];
  if (demolishes(a, b, o.point)) demos.push({ car: b.id, by: a.id });
  if (demolishes(b, a, o.point)) demos.push({ car: a.id, by: b.id });
  if (demos.length) return demos;

  addTo(a.pos, o.n, -o.depth / 2);
  addTo(b.pos, o.n, o.depth / 2);
  const armA = sub(o.point, a.pos);
  const armB = sub(o.point, b.pos);
  const vn = dot(sub(velocityAt(b, armB), velocityAt(a, armA)), o.n);
  if (vn >= 0) return demos;
  const j = (-(1 + BUMP.restitution) * vn) / (inverseMassAt(a, armA, o.n) + inverseMassAt(b, armB, o.n));
  // Spin from car contacts is softened, which keeps bumps readable.
  const push = (c: CarState, arm: Vec3, imp: Vec3) => {
    addTo(c.vel, imp);
    addTo(c.spin, spinFromImpulse(c.rot, arm, imp), 0.4);
  };
  push(a, armA, scale(o.n, -j));
  push(b, armB, scale(o.n, j));

  const strength = -vn;
  if (strength > BUMP.minSpeed && a.bumpCooldown <= 0 && b.bumpCooldown <= 0) {
    a.bumpCooldown = b.bumpCooldown = BUMP.cooldown;
    // The car that was driven into gets an extra shove.
    const aIn = dot(a.vel, o.n) + j;
    const bIn = -(dot(b.vel, o.n) - j);
    const victim = aIn >= bIn ? b : a;
    const dir = victim === b ? o.n : scale(o.n, -1);
    addTo(victim.vel, dir, strength * BUMP.push);
    addTo(victim.vel, v3(0, 1, 0), strength * BUMP.lift);
    events.push({ type: 'bump', a: a.id, b: b.id, strength, pos: o.point });
  }
  limitCar(a);
  limitCar(b);
  return demos;
}
