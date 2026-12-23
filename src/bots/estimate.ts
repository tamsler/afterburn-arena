import type { BallSample } from '../sim/ball';
import { forwardOf } from '../sim/car';
import { BALL, CAR, GRAVITY } from '../sim/constants';
import { clamp, dot, len, norm, sub, v3, type Vec3 } from '../sim/math';
import type { CarState } from '../sim/types';

export const flat = (v: Vec3): Vec3 => v3(v.x, 0, v.z);

/** Roughly how long the car needs to drive to a point. */
export function travelTime(c: CarState, target: Vec3, topSpeed: number = CAR.maxSpeed): number {
  const to = flat(sub(target, c.pos));
  const d = Math.max(0, len(to) - 1.3);
  const dir = norm(to, forwardOf(c));
  const facing = norm(flat(forwardOf(c)), v3(0, 0, 1));
  const angle = Math.acos(clamp(dot(facing, dir), -1, 1));
  const boosted = c.boost > 20;
  const top = Math.min(topSpeed, boosted ? 21 : CAR.cruiseSpeed);
  const accel = boosted ? 16 : 8;
  const v = clamp(dot(c.vel, dir), -8, top);
  const ramp = (top - v) / accel;
  const rampDist = v * ramp + 0.5 * accel * ramp * ramp;
  const drive = d < rampDist
    ? (-v + Math.sqrt(Math.max(0, v * v + 2 * accel * d))) / accel
    : ramp + (d - rampDist) / top;
  let t = drive + Math.max(0, angle - 0.25) * 0.42;
  if (!c.grounded && c.pos.y > 0.8) {
    t += ((c.vel.y + Math.sqrt(Math.max(0, c.vel.y ** 2 + 2 * GRAVITY * c.pos.y))) / GRAVITY) * 0.5;
  }
  return t;
}

export interface Intercept { t: number; pos: Vec3; vel: Vec3; reachable: boolean }

/** The first moment the car can be where the ball will be, for balls no higher than `maxHeight`. */
export function findIntercept(
  c: CarState, samples: BallSample[], maxHeight: number, topSpeed?: number,
): Intercept {
  let lowest = samples[samples.length - 1];
  for (const s of samples) {
    if (s.pos.y > Math.max(maxHeight, BALL.radius + 0.3)) continue;
    if (travelTime(c, s.pos, topSpeed) <= s.t) return { t: s.t, pos: s.pos, vel: s.vel, reachable: true };
    lowest = s;
  }
  return { t: Math.max(lowest.t, travelTime(c, lowest.pos, topSpeed)), pos: lowest.pos, vel: lowest.vel, reachable: false };
}

/** Acceleration needed after a jump to meet a point at time `t`, or null if boost cannot do it. */
export function aerialDemand(c: CarState, target: Vec3, t: number, jumping: boolean): Vec3 | null {
  if (t < 0.15) return null;
  const vy = c.vel.y + (jumping ? CAR.jumpSpeed + CAR.jumpHoldAccel * CAR.jumpHoldTime : 0);
  const need = v3(
    (2 * (target.x - c.pos.x - c.vel.x * t)) / (t * t),
    (2 * (target.y - c.pos.y - vy * t + 0.5 * GRAVITY * t * t)) / (t * t),
    (2 * (target.z - c.pos.z - c.vel.z * t)) / (t * t),
  );
  return len(need) < CAR.boostAccel * 0.92 ? need : null;
}

/** Where to point the nose so that boost, which also swings the flight path toward it, gives this acceleration. */
export function noseFor(c: CarState, need: Vec3): Vec3 {
  const speed = Math.hypot(c.vel.x, c.vel.z);
  if (speed < 0.5) return norm(need);
  const [x, z] = [c.vel.x / speed, c.vel.z / speed];
  // Across the flight path boost does more, so less of the nose has to point that way.
  const across = need.x * z - need.z * x;
  const less = across * (CAR.boostAccel / (CAR.boostAccel + CAR.airSteer * speed) - 1);
  return norm(v3(need.x + z * less, need.y, need.z - x * less));
}
