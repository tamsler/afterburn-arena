import { createMatch, stepMatch } from '../src/sim/match';
import { TICK_RATE } from '../src/sim/constants';
import { qLook, v3, type Vec3 } from '../src/sim/math';
import { placeCar } from '../src/sim/car';
import { neutralInput, type ControlInput, type MatchConfig, type MatchState, type SimEvent } from '../src/sim/types';

export const input = (p: Partial<ControlInput> = {}): ControlInput => ({ ...neutralInput(), ...p });

/** A match already in play, with other cars parked out of the way and the ball far off. */
export function playing(config: Partial<MatchConfig> = {}): MatchState {
  const m = createMatch(config);
  m.phase = 'play';
  m.timer = 0;
  m.cars.forEach((c, i) => placeCar(c, -30 + i * 4, c.team === 0 ? -42 : 42, 0, 33));
  m.ball.pos = v3(30, 0.93, 30);
  return m;
}

/** Step for some seconds. `control` gives car 0's input each tick. */
export function run(
  m: MatchState, seconds: number,
  control: Partial<ControlInput> | ((t: number) => Partial<ControlInput>) = {},
  each?: (events: SimEvent[], t: number) => boolean | void,
): SimEvent[] {
  const all: SimEvent[] = [];
  const steps = Math.round(seconds * TICK_RATE);
  for (let i = 0; i < steps; i++) {
    const t = i / TICK_RATE;
    const ev = stepMatch(m, [input(typeof control === 'function' ? control(t) : control)]);
    all.push(...ev);
    if (each?.(ev, t)) break;
  }
  return all;
}

export function put(m: MatchState, id: number, pos: Vec3, forward: Vec3, up = v3(0, 1, 0), vel = v3()): void {
  const c = m.cars[id];
  placeCar(c, pos.x, pos.z, 0, c.boost);
  c.pos = { ...pos };
  c.rot = qLook(forward, up);
  c.vel = { ...vel };
}
