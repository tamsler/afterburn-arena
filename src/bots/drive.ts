import { surface, type Field } from '../sim/arena';
import { curve, forwardOf, rightOf, upOf } from '../sim/car';
import { ARENA, CAR } from '../sim/constants';
import {
  add, clamp, dist, dot, len, norm, onPlane, qInvRotate, qLook, qMul, scale, sub, v3, type Quat, type Vec3,
} from '../sim/math';
import { neutralInput, type CarState, type ControlInput } from '../sim/types';
import { flat } from './estimate';

/** Angle to a point in the plane of the car's wheels. Positive is to the right. */
export function bearing(c: CarState, target: Vec3): number {
  const l = qInvRotate(c.rot, sub(target, c.pos));
  return Math.atan2(-l.x, l.z);
}

/** Keep a driving target inside the field, and lead cars out of a goal through its mouth. */
export function routeTarget(c: CarState, target: Vec3, { halfWidth: W, halfLength: L }: Field): Vec3 {
  const { goalHalfWidth: G } = ARENA;
  const inGoal = Math.abs(c.pos.z) > L - 0.5;
  const end = Math.sign(c.pos.z);
  if (inGoal && target.z * end < L - 1) {
    const x = clamp(c.pos.x * 0.7 + target.x * 0.1, -G + 2, G - 2);
    if (Math.abs(target.x) > G - 2) return v3(x, 0, end * (L - 5));
  }
  if (Math.abs(target.z) > L - 1.5 && Math.abs(target.x) < G - 1) return target;
  return v3(clamp(target.x, -W + 2, W - 2), target.y, clamp(target.z, -L + 2, L - 2));
}

export interface DriveOptions { speed: number; boost: boolean }

/** Steer and throttle toward a point. */
export function driveTo(c: CarState, target: Vec3, field: Field, { speed, boost }: DriveOptions): ControlInput {
  const out = neutralInput();
  const to = routeTarget(c, target, field);
  const angle = bearing(c, to);
  const vf = dot(c.vel, forwardOf(c));
  const yawRate = -dot(c.spin, upOf(c));
  out.steer = clamp(angle * 3.2 - yawRate * 0.18, -1, 1);

  if (Math.abs(c.pos.z) > field.halfLength - 1 && Math.abs(angle) > 1.7) {
    // There is no room to turn round in a goal, so back out of it.
    const rear = angle - Math.sign(angle) * Math.PI;
    return { ...out, throttle: -1, steer: clamp(-rear * 3, -1, 1) };
  }

  let want = speed;
  // Slow down when the target lies inside the turning circle, or the car would orbit it.
  const radius = 1 / curve(CAR.turn, Math.abs(vf));
  const center = add(c.pos, scale(rightOf(c), Math.sign(angle || 1) * radius));
  if (Math.abs(angle) > 0.35 && dist(center, to) < radius * 1.02) want = Math.min(want, 6);
  if (Math.abs(angle) > 1.6) { want = Math.min(want, 11); out.slide = vf > 6; }

  out.throttle = vf < want - 0.3 ? 1 : vf > want + 2 ? -0.8 : clamp((want - vf) * 0.5 + 0.15, 0, 1);
  out.boost = boost && Math.abs(angle) < 0.28 && want > vf + 1.5 && vf > 7 && vf < CAR.maxSpeed - 0.4;
  return out;
}

/** Air controls that turn the car to an orientation and hold it. */
export function orient(c: CarState, want: Quat): ControlInput {
  const out = neutralInput();
  const q = qMul(want, { x: -c.rot.x, y: -c.rot.y, z: -c.rot.z, w: c.rot.w });
  const s = q.w < 0 ? -1 : 1;
  const half = Math.hypot(q.x, q.y, q.z);
  const angle = 2 * Math.atan2(half, Math.abs(q.w));
  const axis = half > 1e-6 ? scale(v3(q.x, q.y, q.z), (s * angle) / half) : v3();
  const e = qInvRotate(c.rot, axis);
  const w = qInvRotate(c.rot, c.spin);
  out.pitch = clamp(-(e.x * 4.5 - w.x * 0.95), -1, 1);
  out.yaw = clamp(-(e.y * 4.5 - w.y * 1.05), -1, 1);
  out.roll = clamp(e.z * 3 - w.z * 0.35, -1, 1);
  return out;
}

const s = surface();

/** Turn the wheels toward the surface the car is about to land on. */
export function landing(c: CarState, field: Field): ControlInput {
  const ahead = add(c.pos, scale(c.vel, 0.35));
  field.sample(ahead.x, clamp(ahead.y, 0.1, ARENA.height - 0.1), ahead.z, s);
  const up = s.d < 2.5 ? v3(s.nx, s.ny, s.nz) : v3(0, 1, 0);
  const travel = onPlane(len(flat(c.vel)) > 2 ? flat(c.vel) : forwardOf(c), up);
  return orient(c, qLook(norm(travel, onPlane(forwardOf(c), up)), up));
}
