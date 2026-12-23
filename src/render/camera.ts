import { FIELDS, surface, type Field } from '../sim/arena';
import { ARENA } from '../sim/constants';
import {
  add, clamp, clone, cross, damp, dot, len, lerp, lerpV, norm, onPlane, qAxisAngle, qRotate, scale, smoothstep, sub,
  v3, type Vec3,
} from '../sim/math';
import type { CarFrame, Frame } from '../replay/frame';
import type { Clip } from '../replay/replay';

export interface CameraPose {
  /** Moves the picture sideways, by half the screen width at 1, to make room for a menu. */
  shift?: number; pos: Vec3; look: Vec3; up: Vec3; fov: number }

export interface CameraOptions {
  distance: number;
  /** Horizontal field of view in degrees. */
  fov: number;
  shake: boolean;
}

const s = surface();
const MARGIN = 0.35;
/** Largest angle allowed between the view direction and the car. */
const CAR_IN_VIEW = 0.45;

function pushClear(p: Vec3, field: Field): void {
  for (let i = 0; i < 6; i++) {
    field.sample(p.x, p.y, p.z, s);
    if (s.d >= MARGIN - 1e-3) return;
    const push = MARGIN - s.d;
    p.x += s.nx * push; p.y += s.ny * push; p.z += s.nz * push;
  }
}

/**
 * Bring a camera position inside the arena, with a clear view of `from`. It slides along a wall
 * rather than moving straight toward the car, which would put it inside the car.
 */
export function keepInside(from: Vec3, to: Vec3, field: Field): Vec3 {
  const target = clone(to);
  pushClear(target, field);
  const path = sub(target, from);
  const total = len(path);
  const dir = norm(path);
  let t = 0;
  while (t < total) {
    const p = add(from, scale(dir, t));
    const { d } = field.sample(p.x, p.y, p.z, s);
    if (d < MARGIN * 0.4 && t > 0) break;
    t += Math.max(d * 0.8, 0.05);
  }
  const out = add(from, scale(dir, Math.min(t, total)));
  pushClear(out, field);
  return out;
}

/** Rotate `from` toward `to`, turning about `axis` when they point opposite ways. */
function turnToward(from: Vec3, to: Vec3, amount: number, axis: Vec3): Vec3 {
  const angle = Math.acos(clamp(dot(from, to), -1, 1));
  if (angle < 1e-4) return to;
  let a = cross(from, to);
  // Only opposite directions leave the axis open. Nearly equal ones have a short but correct one.
  if (len(a) < 0.05 && angle > 1) a = onPlane(axis, from);
  return norm(qRotate(qAxisAngle(norm(a), angle * amount), from));
}

/** How quickly the camera catches up with the car, in 1/seconds. */
const FOLLOW = 11;
/** Farthest the camera may lag behind the car's movement, in meters. */
const MAX_LAG = 0.9;
/** Largest shake, in meters of movement of a point one meter ahead. */
const SHAKE = 0.03;

export class ChaseCamera {
  ballCam = true;
  /** Direction and up vector on their way to `dir` and `up`. Easing twice avoids sudden starts. */
  private dirEase = v3(0, 0, 1);
  private upEase = v3(0, 1, 0);
  /** Where the followed point is relative to the car, and its velocity. */
  private lag = v3();
  private lagVel = v3();
  private lastPos = v3();
  /** How far walls push the camera from where it would like to be. */
  private pushed = v3();
  private dir = v3(0, 0, 1);
  private up = v3(0, 1, 0);
  private stretch = 0;
  private kick = 0;
  private trauma = 0;
  private mix = 1;
  private clock = 0;
  private fresh = true;

  /** Jump to the car instead of gliding there, after a kickoff or respawn. */
  snap(): void { this.fresh = true; }

  shake(amount: number): void { this.trauma = Math.min(1, this.trauma + amount); }

  update(frame: Frame, car: CarFrame, dt: number, o: CameraOptions): CameraPose {
    const field = FIELDS[frame.size];
    this.clock += dt;
    const speed = len(car.vel);
    const forward = qRotate(car.rot, v3(0, 0, 1));
    const surfaceUp = car.grounded ? car.up : v3(0, 1, 0);
    const following = this.ballCam || car.demolished;
    this.mix += ((following ? 1 : 0) - this.mix) * damp(9, dt);

    // Car view: look where the car is heading.
    let ahead = forward;
    if (!car.grounded || car.sliding) {
      // At low speed the direction of travel says little, so keep looking the same way.
      ahead = norm(lerpV(this.dir, norm(car.vel, this.dir), smoothstep(3, 10, speed)), this.dir);
    }
    if (!car.grounded) ahead = norm(v3(ahead.x, clamp(ahead.y, -0.5, 0.4), ahead.z), this.dir);

    // Ball view: look along the line from the car to the ball.
    const toBall = norm(sub(frame.ball.pos, car.pos), this.dir);
    const flatLen = Math.hypot(toBall.x, toBall.z) || 1e-6;
    const y = clamp(toBall.y, -0.55, 0.72);
    const k = Math.sqrt(1 - y * y) / flatLen;
    const ballDir = v3(toBall.x * k, y, toBall.z * k);

    const target = norm(lerpV(ahead, ballDir, smoothstep(0, 1, this.mix)), this.dir);
    // In ball view the horizon stays mostly level, even while driving on walls.
    const wantUp = norm(lerpV(surfaceUp, v3(0, 1, 0), 0.7 * this.mix));
    if (this.fresh) {
      this.dir = this.dirEase = target; this.up = this.upEase = wantUp; this.lastPos = clone(car.pos);
      this.lag = v3(); this.lagVel = clone(car.vel); this.pushed = v3(); this.stretch = 0; this.kick = 0; this.mix = following ? 1 : 0;
      this.fresh = false;
    } else {
      // A ball close by changes direction quickly, so follow it more gently.
      const near = following ? smoothstep(1, 7, len(sub(frame.ball.pos, car.pos))) : 1;
      const turn = damp(following ? 8 + 6 * near : 11, dt);
      this.dirEase = turnToward(this.dirEase, target, turn, v3(0, 1, 0));
      this.dir = turnToward(this.dir, this.dirEase, turn, v3(0, 1, 0));
      this.upEase = turnToward(this.upEase, wantUp, damp(10, dt), forward);
      this.up = turnToward(this.up, this.upEase, damp(10, dt), forward);
      this.follow(car, dt);
    }
    const center = add(car.pos, this.lag);

    const fast = smoothstep(8, 23, speed);
    this.stretch += ((car.boosting ? 0.35 : 0) + fast * 0.35 - this.stretch) * damp(2.5, dt);
    this.kick += (fast * 8 + (car.supersonic ? 3 : 0) - this.kick) * damp(2.5, dt);

    const lift = 1.05 + o.distance * 0.08;
    const anchor = add(car.pos, scale(this.up, 0.55));
    const goal = add(add(center, scale(this.dir, -(o.distance + this.stretch))), scale(this.up, lift));
    let clear = keepInside(anchor, goal, field);
    // With no room behind the car, rise away from its surface to keep it in view.
    const room = len(sub(clear, anchor));
    const least = Math.min(2, o.distance * 0.7);
    if (room < least) {
      const away = norm(add(scale(surfaceUp, 1.5), scale(this.dir, -0.5)));
      clear = keepInside(anchor, add(clear, scale(away, (least - room) * 1.6)), field);
    }
    // Move in from a wall quickly and back out slowly.
    const push = sub(clear, goal);
    this.pushed = lerpV(this.pushed, push, dt > 0 ? damp(len(push) > len(this.pushed) ? 20 : 5, dt) : 1);
    const pos = add(goal, this.pushed);
    pushClear(pos, field);
    // Aim a little below the horizon in car view, and at the ball line in ball view.
    const tilt = lerp(0.14, 0.1, this.mix);
    let view = norm(sub(this.dir, scale(this.up, tilt)));
    // Beside a wall the camera cannot sit straight behind the car, so turn to keep the car in view.
    const toCar = norm(sub(car.pos, pos));
    const off = Math.acos(clamp(dot(view, toCar), -1, 1));
    if (off > CAR_IN_VIEW) view = turnToward(view, toCar, (off - CAR_IN_VIEW) / off, this.up);
    const look = add(pos, view);

    this.trauma = Math.max(0, this.trauma - dt * 2);
    if (o.shake && this.trauma > 0) {
      const a = this.trauma * this.trauma * SHAKE;
      const n = (seed: number) => Math.sin(this.clock * (23 + seed * 6) + seed * 9) * Math.sin(this.clock * (14 + seed * 3));
      look.x += n(1) * a; look.y += n(2) * a; look.z += n(3) * a;
    }
    return { pos, look, up: clone(this.up), fov: Math.min(o.fov + this.kick, 125) };
  }

  /**
   * Trail the car on a critically damped spring. It matches the car's velocity, so it does not fall
   * behind at speed, but jumps, landings, flips and bumps are rounded off.
   */
  private follow(car: CarFrame, dt: number): void {
    // Start from where the point was, seen from a car moving steadily at its present velocity.
    const at = add(this.lag, sub(add(this.lastPos, scale(car.vel, dt)), car.pos));
    const rate = add(sub(this.lagVel, car.vel), scale(at, FOLLOW));
    const decay = Math.exp(-FOLLOW * dt);
    this.lag = scale(add(at, scale(rate, dt)), decay);
    this.lagVel = add(car.vel, sub(scale(rate, decay), scale(this.lag, FOLLOW)));
    const far = len(this.lag);
    if (far > MAX_LAG) this.lag = scale(this.lag, MAX_LAG / far);
    this.lastPos = clone(car.pos);
  }
}

/** Camera for goal replays: a close tracking shot, then a fixed view as the ball goes in. */
export class ReplayCamera {
  private aim: Vec3 | null = null;
  private offset: Vec3 | null = null;
  private lastShot = -1;

  constructor(private readonly clip: Clip, private readonly scorer: number | null, private readonly variant: number) {}

  update(frame: Frame, dt: number): CameraPose {
    const { goalTime, shotTime } = this.clip;
    const field = FIELDS[frame.size];
    const last = this.clip.frames.find((f) => f.time >= goalTime - 0.05) ?? frame;
    const end = Math.sign(last.ball.pos.z) || 1;
    const side = this.variant % 2 ? 1 : -1;
    const cut = Math.max(shotTime + 0.25, goalTime - 1.3);
    const shot = frame.time < cut && this.scorer !== null ? 0 : 1;
    const car = this.scorer !== null ? frame.cars[this.scorer] : null;
    const ball = frame.ball.pos;

    // The camera is an offset from a moving base, so easing the offset never lets it fall behind.
    let base = v3();
    let offset: Vec3;
    let look: Vec3;
    let fov: number;
    if (shot === 0 && car) {
      const toBall = norm(v3(ball.x - car.pos.x, 0, ball.z - car.pos.z), v3(0, 0, end));
      const across = v3(toBall.z * side, 0, -toBall.x * side);
      const drift = (frame.time - (goalTime - 5.5)) * 0.25;
      const reach = Math.min(len(sub(ball, car.pos)), 12) * 0.3;
      offset = add(scale(toBall, -3.6 + drift), add(scale(across, 2.4), v3(0, 1.1, 0)));
      base = car.pos;
      look = add(car.pos, add(scale(toBall, reach), v3(0, 0.5, 0)));
      fov = 78;
    } else {
      const spots = [
        v3(side * (ARENA.goalHalfWidth + 5), 2.2, end * (field.halfLength - 9)),
        v3(side * 4, 1.1, end * (field.halfLength + ARENA.goalDepth - 1.2)),
        v3(side * 14, 9, end * (field.halfLength - 16)),
      ];
      offset = spots[this.variant % spots.length];
      look = frame.ball.active ? ball : last.ball.pos;
      fov = 64;
    }
    const aim = sub(look, base);
    if (shot !== this.lastShot || !this.aim || !this.offset) { this.aim = aim; this.offset = offset; this.lastShot = shot; }
    this.aim = lerpV(this.aim, aim, damp(12, dt));
    this.offset = lerpV(this.offset, offset, damp(5, dt));
    const pos = keepInside(shot === 0 ? add(base, v3(0, 0.5, 0)) : look, add(base, this.offset), field);
    return { pos, look: add(base, this.aim), up: v3(0, 1, 0), fov };
  }
}

/** Slow sweep round the arena, behind the menu. */
export class OrbitCamera {
  private angle = 0.6;
  private look = v3(0, 2, 0);

  update(frame: Frame, dt: number): CameraPose {
    this.angle += dt * 0.05;
    const { halfWidth, halfLength } = FIELDS[frame.size];
    this.look = lerpV(this.look, v3(frame.ball.pos.x * 0.5, 2, frame.ball.pos.z * 0.5), damp(0.8, dt));
    const pos = v3(Math.sin(this.angle) * (halfWidth - 13), 7.5 + Math.sin(this.angle * 1.7) * 2.5, Math.cos(this.angle) * (halfLength - 15));
    return { pos, look: clone(this.look), up: v3(0, 1, 0), fov: 78 };
  }
}
