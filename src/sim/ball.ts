import { surface, type Field } from './arena';
import { BALL, DT, GRAVITY } from './constants';
import { add, addTo, clone, cross, dot, len, norm, qIdentity, qIntegrate, scale, sub, v3, type Vec3 } from './math';
import type { BallState, Team } from './types';

export const createBall = (): BallState => ({
  pos: v3(0, BALL.radius, 0), vel: v3(), rot: qIdentity(), spin: v3(), active: true,
});

export interface BallContact { strength: number; pos: Vec3; normal: Vec3; floor: boolean }

const s = surface();

/** Push the ball out of the arena surface and bounce it. Returns the contact, if any. */
export function collideBall(ball: BallState, field: Field): BallContact | null {
  let contact: BallContact | null = null;
  let floor = false;
  let best = 0;
  // The nearest surface is resolved first; a second pass handles edges between two surfaces.
  for (let pass = 0; pass < 3; pass++) {
    field.sample(ball.pos.x, ball.pos.y, ball.pos.z, s);
    const depth = BALL.radius - s.d;
    if (depth <= 0) break;
    const n = v3(s.nx, s.ny, s.nz);
    addTo(ball.pos, n, depth);
    const vn = dot(ball.vel, n);
    if (vn < 0) {
      const bounce = vn < -0.6 ? BALL.restitution : 0;
      const jn = -(1 + bounce) * vn;
      addTo(ball.vel, n, jn);
      // Friction at the contact point trades sliding for spin.
      const arm = scale(n, -BALL.radius);
      const slip = add(ball.vel, cross(ball.spin, arm));
      const slipT = sub(slip, scale(n, dot(slip, n)));
      const slipSpeed = len(slipT);
      if (slipSpeed > 1e-4) {
        const stop = slipSpeed * (2 / 7); // impulse that ends slipping for a solid sphere
        const jt = Math.min(stop, BALL.friction * jn);
        const imp = scale(slipT, -jt / slipSpeed);
        addTo(ball.vel, imp);
        addTo(ball.spin, cross(arm, imp), 1 / (0.4 * BALL.radius * BALL.radius));
      }
    }
    if (n.y > 0.7) floor = true;
    const strength: number = Math.max(0, -vn);
    if (strength >= best) {
      best = strength;
      contact = { strength, pos: add(ball.pos, scale(n, -BALL.radius)), normal: n, floor };
    }
  }
  if (contact) contact.floor = floor;
  return contact;
}

/** Advance the ball by one step, ignoring cars. Bots use this for prediction. */
export function stepBall(ball: BallState, field: Field): BallContact | null {
  ball.vel.y -= GRAVITY * DT;
  const drag = 1 - BALL.airDrag * DT;
  ball.vel = scale(ball.vel, drag);
  limitBall(ball);
  addTo(ball.pos, ball.vel, DT);
  ball.rot = qIntegrate(ball.rot, ball.spin, DT);
  const contact = collideBall(ball, field);
  if (contact) {
    const roll = 1 - BALL.rollDrag * DT;
    ball.vel = scale(ball.vel, roll);
    ball.spin = scale(ball.spin, roll);
    if (contact.floor && len(ball.vel) < 0.04) { ball.vel = v3(); ball.spin = v3(); }
  }
  return contact;
}

export function limitBall(ball: BallState): void {
  const speed = len(ball.vel);
  if (speed > BALL.maxSpeed) ball.vel = scale(ball.vel, BALL.maxSpeed / speed);
  const maxSpin = BALL.maxSpeed / BALL.radius;
  if (len(ball.spin) > maxSpin) ball.spin = scale(norm(ball.spin), maxSpin);
}

/** The team whose goal the whole ball has entered, or null. */
export function ballInGoal(ball: BallState, field: Field): Team | null {
  if (Math.abs(ball.pos.z) - BALL.radius <= field.halfLength) return null;
  return ball.pos.z < 0 ? 0 : 1;
}

/**
 * The ball has come down, which ends play once time is up. It can also come to rest a little higher
 * than the floor, on the curve below a wall.
 */
export const ballIsDown = ({ pos, vel }: BallState): boolean =>
  pos.y < BALL.radius + 0.05 || (vel.x === 0 && vel.y === 0 && vel.z === 0);

export interface BallSample { t: number; pos: Vec3; vel: Vec3 }

/** Where the ball will go if nothing touches it. Stops early if it enters a goal. */
export function predictBall(
  ball: BallState, field: Field, seconds: number, every = 6,
): { samples: BallSample[]; goal: Team | null; goalTime: number } {
  const b: BallState = { ...ball, pos: clone(ball.pos), vel: clone(ball.vel), spin: clone(ball.spin) };
  const samples: BallSample[] = [{ t: 0, pos: clone(b.pos), vel: clone(b.vel) }];
  const steps = Math.round(seconds / DT);
  for (let i = 1; i <= steps; i++) {
    stepBall(b, field);
    if (i % every === 0) samples.push({ t: i * DT, pos: clone(b.pos), vel: clone(b.vel) });
    const goal = ballInGoal(b, field);
    if (goal !== null) return { samples, goal, goalTime: i * DT };
  }
  return { samples, goal: null, goalTime: Infinity };
}
