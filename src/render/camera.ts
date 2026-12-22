import { sampleArena, surface } from '../sim/arena';
import { ARENA } from '../sim/constants';
import {
  add, clamp, clone, cross, damp, dot, len, lerp, lerpV, norm, onPlane, qAxisAngle, qRotate, scale, smoothstep, sub,
  v3, type Vec3,
} from '../sim/math';
import type { CarFrame, Frame } from '../replay/frame';
import type { Clip } from '../replay/replay';

export interface CameraPose { pos: Vec3; look: Vec3; up: Vec3; fov: number }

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

function pushClear(p: Vec3): void {
  for (let i = 0; i < 6; i++) {
    sampleArena(p.x, p.y, p.z, s);
    if (s.d >= MARGIN - 1e-3) return;
    const push = MARGIN - s.d;
    p.x += s.nx * push; p.y += s.ny * push; p.z += s.nz * push;
  }
}

/**
 * Bring a camera position inside the arena, with a clear view of `from`. It slides along a wall
 * rather than moving straight toward the car, which would put it inside the car.
 */
export function keepInside(from: Vec3, to: Vec3): Vec3 {
  const target = clone(to);
  pushClear(target);
  const path = sub(target, from);
  const total = len(path);
  const dir = norm(path);
  let t = 0;
  while (t < total) {
    const p = add(from, scale(dir, t));
    const { d } = sampleArena(p.x, p.y, p.z, s);
    if (d < MARGIN * 0.4 && t > 0) break;
    t += Math.max(d * 0.8, 0.05);
  }
  const out = add(from, scale(dir, Math.min(t, total)));
  pushClear(out);
  return out;
}

/** Rotate `from` toward `to`, turning about `axis` when they point opposite ways. */
function turnToward(from: Vec3, to: Vec3, amount: number, axis: Vec3): Vec3 {
  const angle = Math.acos(clamp(dot(from, to), -1, 1));
  if (angle < 1e-4) return to;
  let a = cross(from, to);
  if (len(a) < 0.05) a = onPlane(axis, from);
  return norm(qRotate(qAxisAngle(norm(a), angle * amount), from));
}

export class ChaseCamera {
  ballCam = true;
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
    this.clock += dt;
    const speed = len(car.vel);
    const forward = qRotate(car.rot, v3(0, 0, 1));
    const surfaceUp = car.grounded ? car.up : v3(0, 1, 0);
    const following = this.ballCam || car.demolished;
    this.mix += ((following ? 1 : 0) - this.mix) * damp(9, dt);

    // Car view: look where the car is heading.
    let ahead = forward;
    if (!car.grounded || car.sliding) ahead = speed > 3 ? norm(car.vel) : this.dir;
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
      this.dir = target; this.up = wantUp; this.stretch = 0; this.kick = 0; this.mix = following ? 1 : 0;
      this.fresh = false;
    } else {
      this.dir = turnToward(this.dir, target, damp(following ? 11 : 8, dt), v3(0, 1, 0));
      this.up = turnToward(this.up, wantUp, damp(7, dt), forward);
    }

    const fast = smoothstep(8, 23, speed);
    this.stretch += ((car.boosting ? 0.5 : 0) + fast * 0.35 - this.stretch) * damp(4, dt);
    this.kick += (fast * 8 + (car.supersonic ? 5 : 0) - this.kick) * damp(5, dt);

    const lift = 1.05 + o.distance * 0.08;
    const anchor = add(car.pos, scale(this.up, 0.55));
    const goal = add(add(car.pos, scale(this.dir, -(o.distance + this.stretch))), scale(this.up, lift));
    let pos = keepInside(anchor, goal);
    // With no room behind the car, rise away from its surface to keep it in view.
    const room = len(sub(pos, anchor));
    const least = Math.min(2, o.distance * 0.7);
    if (room < least) {
      const away = norm(add(scale(surfaceUp, 1.5), scale(this.dir, -0.5)));
      pos = keepInside(anchor, add(pos, scale(away, least - room + 0.6)));
    }
    // Aim a little below the horizon in car view, and at the ball line in ball view.
    const tilt = lerp(0.14, 0.1, this.mix);
    let view = norm(sub(this.dir, scale(this.up, tilt)));
    // Beside a wall the camera cannot sit straight behind the car, so turn to keep the car in view.
    const toCar = norm(sub(car.pos, pos));
    const off = Math.acos(clamp(dot(view, toCar), -1, 1));
    if (off > CAR_IN_VIEW) view = turnToward(view, toCar, (off - CAR_IN_VIEW) / off, this.up);
    const look = add(pos, view);

    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    if (o.shake && this.trauma > 0) {
      const a = this.trauma * this.trauma * 0.09;
      const n = (seed: number) => Math.sin(this.clock * (47 + seed * 13) + seed * 9) * Math.sin(this.clock * (29 + seed * 7));
      look.x += n(1) * a; look.y += n(2) * a; look.z += n(3) * a;
    }
    return { pos, look, up: clone(this.up), fov: Math.min(o.fov + this.kick, 125) };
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
        v3(side * (ARENA.goalHalfWidth + 5), 2.2, end * (ARENA.halfLength - 9)),
        v3(side * 4, 1.1, end * (ARENA.halfLength + ARENA.goalDepth - 1.2)),
        v3(side * 14, 9, end * (ARENA.halfLength - 16)),
      ];
      offset = spots[this.variant % spots.length];
      look = frame.ball.active ? ball : last.ball.pos;
      fov = 64;
    }
    const aim = sub(look, base);
    if (shot !== this.lastShot || !this.aim || !this.offset) { this.aim = aim; this.offset = offset; this.lastShot = shot; }
    this.aim = lerpV(this.aim, aim, damp(12, dt));
    this.offset = lerpV(this.offset, offset, damp(5, dt));
    const pos = keepInside(shot === 0 ? add(base, v3(0, 0.5, 0)) : look, add(base, this.offset));
    return { pos, look: add(base, this.aim), up: v3(0, 1, 0), fov };
  }
}

/** Slow sweep round the arena, behind the menu. */
export class OrbitCamera {
  private angle = 0.6;
  private look = v3(0, 2, 0);

  update(frame: Frame, dt: number): CameraPose {
    this.angle += dt * 0.05;
    this.look = lerpV(this.look, v3(frame.ball.pos.x * 0.5, 2, frame.ball.pos.z * 0.5), damp(0.8, dt));
    const pos = v3(Math.sin(this.angle) * 27, 7.5 + Math.sin(this.angle * 1.7) * 2.5, Math.cos(this.angle) * 36);
    return { pos, look: clone(this.look), up: v3(0, 1, 0), fov: 78 };
  }
}
