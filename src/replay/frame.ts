import { clone, lerp, lerpV, qClone, qSlerp, dist, type Quat, type Vec3 } from '../sim/math';
import type { SizeId } from '../sim/sizes';
import type { CarState, MatchState, Team } from '../sim/types';

/** Everything the renderer needs to draw one moment. Live play and replays both produce these. */
export interface CarFrame {
  id: number;
  team: Team;
  pos: Vec3;
  rot: Quat;
  vel: Vec3;
  spin: Vec3;
  up: Vec3;
  wheels: [number, number, number, number];
  steer: number;
  throttle: number;
  boost: number;
  grounded: boolean;
  boosting: boolean;
  supersonic: boolean;
  sliding: boolean;
  dodging: boolean;
  demolished: boolean;
}

export interface Frame {
  time: number;
  /** How large the arena is. */
  size: SizeId;
  cars: CarFrame[];
  ball: { pos: Vec3; rot: Quat; vel: Vec3; active: boolean };
  pads: boolean[];
  lastTouch: Team | null;
}

const carFrame = (c: CarState): CarFrame => ({
  id: c.id, team: c.team, pos: clone(c.pos), rot: qClone(c.rot), vel: clone(c.vel), spin: clone(c.spin),
  up: clone(c.groundNormal), wheels: [...c.wheels], steer: c.steer, throttle: c.throttle, boost: c.boost,
  grounded: c.grounded, boosting: c.boosting, supersonic: c.supersonic, sliding: c.sliding,
  dodging: c.dodge > 0, demolished: c.demolished,
});

export const takeFrame = (m: MatchState, time: number): Frame => ({
  time,
  size: m.config.size,
  cars: m.cars.map(carFrame),
  ball: { pos: clone(m.ball.pos), rot: qClone(m.ball.rot), vel: clone(m.ball.vel), active: m.ball.active },
  pads: m.pads.map((p) => p.cooldown <= 0),
  lastTouch: m.lastTouchTeam,
});

/** Blend two frames. Objects that were moved rather than driven jump instead of sliding across. */
export function blendFrames(a: Frame, b: Frame, t: number): Frame {
  return {
    time: lerp(a.time, b.time, t),
    size: b.size,
    pads: b.pads,
    lastTouch: b.lastTouch,
    ball: dist(a.ball.pos, b.ball.pos) > 3 || !a.ball.active ? b.ball : {
      pos: lerpV(a.ball.pos, b.ball.pos, t), rot: qSlerp(a.ball.rot, b.ball.rot, t),
      vel: b.ball.vel, active: b.ball.active,
    },
    cars: b.cars.map((c, i) => {
      const p = a.cars[i];
      if (dist(p.pos, c.pos) > 3 || p.demolished !== c.demolished) return c;
      return {
        ...c,
        pos: lerpV(p.pos, c.pos, t), rot: qSlerp(p.rot, c.rot, t), vel: lerpV(p.vel, c.vel, t),
        steer: lerp(p.steer, c.steer, t),
        wheels: c.wheels.map((w, k) => lerp(p.wheels[k], w, t)) as CarFrame['wheels'],
      };
    }),
  };
}
