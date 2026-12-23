import type { Look } from '../looks';
import type { Frame } from '../replay/frame';
import { placeCar, REST_HEIGHT } from '../sim/car';
import { FIELDS } from '../sim/arena';
import { v3 } from '../sim/math';
import type { CarState, SimEvent } from '../sim/types';
import type { CameraPose } from './camera';

/** Three ways to show a car: standing still, boosting past, and what its goals look like. */
export type Shot = 'car' | 'trail' | 'blast';

const shotFor = (key: string | undefined): Shot => (key === 'trail' || key === 'blast' ? key : 'car');

/** Seconds a menu row must stay in focus before the view follows, so that a passing mouse changes nothing. */
const DWELL = 0.25;
/** Seconds between the view of the goal and its explosion. */
const FUSE = 0.35;
/** The drive for the boost trail: a circle around the middle. */
const CIRCLE = { radius: 22, speed: 20 };
/** Where the car stands to be looked at, away from lines and boost pads. */
const STAND = { x: 5, z: -14 };

export interface PreviewStep {
  frame: Frame;
  pose: CameraPose;
  /** The view has moved, so whatever is on screen no longer belongs there. */
  cut: boolean;
  goal: SimEvent | null;
}

/** Stages the player's car for the screen where its look is chosen. No match runs meanwhile. */
export class Preview {
  shot: Shot = 'car';
  private wanted: Shot = 'car';
  private dwell = 0;
  private fuse = 0;
  private cut = true;
  private turn = 0.7;
  private along = 0;

  /** The menu row in focus. */
  focus(key: string | undefined): void {
    const shot = shotFor(key);
    if (shot !== this.wanted) { this.wanted = shot; this.dwell = DWELL; }
  }

  /** An option was changed, so show it at once. */
  changed(key: keyof Look): void {
    this.wanted = shotFor(key);
    if (this.shot !== this.wanted || this.shot === 'blast') this.show(this.wanted);
  }

  private show(shot: Shot): void {
    this.shot = shot;
    this.dwell = 0;
    this.cut = true;
    this.fuse = shot === 'blast' ? FUSE : 0;
  }

  /**
   * One frame. `behind` is a frame of the match that waits in the background. Its other cars are hidden the way
   * demolished ones are, which keeps the number of lights the same.
   */
  update(dt: number, time: number, car: CarState, behind: Frame): PreviewStep {
    const { halfLength } = FIELDS[behind.size];
    if (this.wanted !== this.shot && (this.dwell -= dt) <= 0) this.show(this.wanted);
    const { cut } = this;
    this.cut = false;
    let goal: SimEvent | null = null;
    if (this.fuse > 0 && (this.fuse -= dt) <= 0) {
      goal = { type: 'goal', pos: v3(0, 1.6, halfLength + 1), info: { team: car.team, scorer: car.id, ownGoal: false, speed: 30 } };
    }

    let pose: CameraPose;
    let driving = 0;
    const up = v3(0, 1, 0);
    if (this.shot === 'trail') {
      this.along += (dt * CIRCLE.speed) / CIRCLE.radius;
      const at = (angle: number, radius: number, y: number) => v3(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
      const p = at(this.along, CIRCLE.radius, 0);
      placeCar(car, p.x, p.z, this.along + Math.PI / 2, 100);
      driving = CIRCLE.speed;
      // Beside and a little behind, looking at the start of the trail.
      pose = { pos: at(this.along - 0.27, CIRCLE.radius - 4.2, 1.9), look: at(this.along - 0.06, CIRCLE.radius, 0.2), up, fov: 58 };
    } else if (this.shot === 'blast') {
      placeCar(car, 7, halfLength - 20, -0.2, 100);
      pose = { pos: v3(13, 5.5, halfLength - 33), look: v3(-1, 4.5, halfLength), up, fov: 78 };
    } else {
      this.turn += dt * 0.4;
      placeCar(car, STAND.x, STAND.z, 0, 100);
      pose = {
        pos: v3(STAND.x + Math.sin(this.turn) * 3.5, 1.3, STAND.z + Math.cos(this.turn) * 3.5),
        look: v3(STAND.x, REST_HEIGHT - 0.02, STAND.z), up, fov: 50,
      };
    }

    const forward = v3(Math.cos(this.along), 0, -Math.sin(this.along));
    const moving = driving > 0;
    return {
      cut, goal, pose,
      frame: {
        ...behind, time, lastTouch: null,
        ball: { ...behind.ball, active: false },
        cars: behind.cars.map((c, i) => (i !== car.id ? { ...c, demolished: true, boosting: false, supersonic: false } : {
          ...c, pos: car.pos, rot: car.rot, vel: v3(forward.x * driving, 0, forward.z * driving), spin: v3(), up,
          wheels: [...car.wheels], steer: moving ? -0.3 : 0, throttle: moving ? 1 : 0, boost: 100, grounded: true,
          boosting: moving, supersonic: false, sliding: false, dodging: false, demolished: false,
        })),
      },
    };
  }
}
