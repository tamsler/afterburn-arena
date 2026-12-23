import type { CarFrame } from '../../replay/frame';
import { CAR } from '../../sim/constants';
import { qInvRotate, type Vec3 } from '../../sim/math';
import type { Model } from './model';

/** How the body of a car moves on its springs, and how its wheels turn. Only for drawing: play does not depend on it. */
const HEIGHT = { pull: 16, damping: 0.42 };
const LEAN = { pull: 13, damping: 0.5 };
/** The most the body leans sideways and lengthwise, in radians, and the acceleration at which it gets close to that. */
const ROLL = { most: 0.17, at: 34 };
const PITCH = { most: 0.1, at: 22 };
/** How much of the speed of a landing goes into the springs, and the limit. */
const LANDING = { share: 0.26, most: 1.9 };
const STEP = 1 / 240;
/** The clear space kept between body and tire, and between body and floor. */
const GAP = 0.006;
/** How fast a push reaches the springs. It spreads a knock over some time, so that it counts the same at every frame rate. */
const PUSH = 30;
/** Above this speed, driven wheels no longer spin when a car starts. */
const TOP_START = 8;

class Spring {
  value = 0;
  speed = 0;
  constructor(private readonly k: { pull: number; damping: number }) {}
  step(target: number, h: number): void {
    const { pull, damping } = this.k;
    this.speed += (pull * pull * (target - this.value) - 2 * damping * pull * this.speed) * h;
    this.value += this.speed * h;
  }
  reset(): void { this.value = this.speed = 0; }
}

export class CarMotion {
  private readonly up = new Spring(HEIGHT);
  private readonly side = new Spring(LEAN);
  private readonly along = new Spring(LEAN);
  /** The push on the body, sideways and lengthwise, as an acceleration. */
  private push = { x: 0, z: 0 };
  /** False until the wheels have taken on the speed of the ground. */
  private rolling = false;
  private last: { pos: Vec3; vel: Vec3; grounded: boolean } | null = null;
  /** What the body needs to be raised by, to stay clear of tires and floor. */
  private lift = 0;
  /** Angles of the front and the rear wheels, and how fast their edges move. */
  front = 0;
  rear = 0;
  frontSpeed = 0;
  rearSpeed = 0;

  get heave(): number { return this.up.value + this.lift; }
  get roll(): number { return this.side.value; }
  get pitch(): number { return this.along.value; }

  /** Starts level at the next frame, for a car that was taken away or put somewhere else. */
  reset(): void {
    this.last = null;
    for (const s of [this.up, this.side, this.along]) s.reset();
    this.lift = 0;
    this.push = { x: 0, z: 0 };
    this.rolling = false;
  }

  /**
   * `wheelY` holds the height of each wheel's center in the car.
   */
  update(c: CarFrame, dt: number, wheelY: number[], { fender, wheelX, belly }: Pick<Model, 'fender' | 'wheelX' | 'belly'>): void {
    if (this.last) {
      const moved = Math.hypot(c.pos.x - this.last.pos.x, c.pos.y - this.last.pos.y, c.pos.z - this.last.pos.z);
      const speed = Math.max(Math.hypot(c.vel.x, c.vel.y, c.vel.z), Math.hypot(this.last.vel.x, this.last.vel.y, this.last.vel.z));
      if (moved > 0.5 + speed * dt * 1.5) this.reset();
    }
    const local = qInvRotate(c.rot, c.vel);
    // Also while time stands still, or a car that was just put here would seem to slip.
    if (!this.rolling) this.frontSpeed = this.rearSpeed = local.z;
    if (dt > 0) {
      const before = this.last ?? { pos: c.pos, vel: c.vel, grounded: c.grounded };
      const change = qInvRotate(c.rot, { x: c.vel.x - before.vel.x, y: c.vel.y - before.vel.y, z: c.vel.z - before.vel.z });
      const push = c.grounded ? { x: change.x / dt, z: change.z / dt } : { x: 0, z: 0 };
      if (c.grounded) {
        const falling = -qInvRotate(c.rot, before.vel).y;
        if (!before.grounded && falling > 0) this.up.speed -= Math.min(LANDING.most, falling * LANDING.share);
      }
      this.last = { pos: { ...c.pos }, vel: { ...c.vel }, grounded: c.grounded };
      const n = Math.max(1, Math.ceil(dt / STEP - 1e-6));
      for (let i = 0; i < n; i++) {
        this.up.step(0, dt / n);
        const share = 1 - Math.exp((-PUSH * dt) / n);
        this.push.x += (push.x - this.push.x) * share;
        this.push.z += (push.z - this.push.z) * share;
        // The body leans away from where the car is pushed: out of a turn, back when it starts, forward when it brakes.
        this.side.step(ROLL.most * Math.tanh(this.push.x / ROLL.at), dt / n);
        this.along.step(-PITCH.most * Math.tanh(this.push.z / PITCH.at), dt / n);
      }
      this.spin(c, local, dt);
    }

    // Raise the body where it would touch a tire or the floor.
    let need = -Infinity;
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sz], i) => {
      const at = (x: number, z: number) => this.up.value + Math.sin(this.roll) * x - Math.sin(this.pitch) * z;
      need = Math.max(need, wheelY[i] + CAR.wheelRadius + GAP - fender - Math.min(at(sx * wheelX * 0.8, sz * CAR.wheelZ), at(sx * wheelX * 1.2, sz * CAR.wheelZ)));
      if (c.grounded) need = Math.max(need, wheelY[i] - CAR.wheelRadius + GAP + belly - at(sx * 0.42, sz * 0.67));
    });
    this.lift = Math.max(0, need);
  }

  private spin(c: CarFrame, local: Vec3, dt: number): void {
    const ground = local.z;
    // On the ground, boost drives the wheels forward whatever the pedals say.
    const throttle = c.boosting ? 1 : c.throttle;
    this.rolling = true;
    let [front, rear] = [ground, ground];
    let [frontGrip, rearGrip] = [60, 14];
    if (!c.grounded) {
      // Nothing holds the wheels. The front ones roll on, the driven ones follow the throttle.
      front = this.frontSpeed;
      rear = c.throttle * 16;
      frontGrip = 0;
      rearGrip = 5;
    } else if (c.sliding && Math.abs(local.x) > 1.5) {
      // Sideways: spinning with throttle, locked without.
      rear = Math.abs(throttle) > 0.1 ? ground + Math.sign(throttle) * (4 + Math.min(14, Math.abs(local.x) * 0.9)) : ground * 0.2;
    } else if (throttle * ground < -2) {
      // Braking hard: all wheels turn slower than the ground passes.
      front = ground * 0.45;
      rear = ground * 0.35;
    } else if (throttle * ground >= -0.5 && Math.abs(throttle) > 0.1) {
      rear += throttle * 9 * Math.max(0, 1 - Math.abs(ground) / TOP_START);
    }
    this.frontSpeed += (front - this.frontSpeed) * (1 - Math.exp(-dt * frontGrip));
    this.rearSpeed += (rear - this.rearSpeed) * (1 - Math.exp(-dt * rearGrip));
    // At a steady speed the driven wheels grip fully.
    if (c.grounded && rear === ground && Math.abs(this.rearSpeed - ground) < 0.3) this.rearSpeed = ground;
    this.front += (this.frontSpeed / CAR.wheelRadius) * dt;
    this.rear += (this.rearSpeed / CAR.wheelRadius) * dt;
  }
}
