import { placeCar, REST_HEIGHT } from '../sim/car';
import { BALL, BOOST, CAR, DT } from '../sim/constants';
import { v3 } from '../sim/math';
import { stepMatch } from '../sim/match';
import type { ControlInput, MatchState } from '../sim/types';
import { headingFor, practiceMatch, type AnyEvent, type Practice } from './practice';
import { PACKS, type Pack, type PackId, type Shot } from './shots';

/** Seconds before a control starts a try, since a player is often still holding one from the last. */
const HOLD = 0.5;
/** Seconds that a result is shown. */
const SHOW = 1.2;
/** Seconds that the ball must be clear of the goal before a save counts. */
const CLEAR = 1;
const LOOK_EVERY = 12;
/**
 * A ball below this height can be hit by a car on its wheels, so it is no longer an aerial. The
 * margin covers how far a ball falls in one step and how far a car rises on its springs.
 */
const GROUND_REACH = REST_HEIGHT + CAR.boxOffsetY + CAR.half.y + BALL.radius + 0.3;

const active = (i: ControlInput): boolean =>
  i.jump || i.boost || i.slide || [i.throttle, i.steer, i.pitch, i.yaw, i.roll].some((x) => Math.abs(x) > 0.1);

/** Put car and ball where a shot begins. */
export function setUpShot(m: MatchState, shot: Shot): void {
  const [x, z, degrees] = shot.car;
  const held = m.cars[0].jumpHeld;
  Object.assign(m, practiceMatch());
  m.cars[0].jumpHeld = held;
  placeCar(m.cars[0], x, z, (degrees * Math.PI) / 180, BOOST.max);
  m.ball.pos = v3(...shot.ball);
  m.ball.vel = v3(...shot.velocity);
  // The simulation needs this to recognize a save.
  m.threat = headingFor(m);
}

/** Works through the shots of one pack. */
export class Training implements Practice {
  readonly match: MatchState = practiceMatch();
  readonly pack: Pack;
  /** Which shots were made on the first try. */
  readonly results: boolean[];
  /** `waiting` for the player to move, `running`, `showing` the result, or `finished`. */
  state: 'waiting' | 'running' | 'showing' | 'finished' = 'waiting';
  index = 0;
  /** Seconds left in this try. */
  time = 0;
  /** True until a try at this shot has been used up. */
  private first = true;
  private made = false;
  private timer = 0;
  private clear = 0;

  constructor(id: PackId) {
    this.pack = PACKS[id];
    this.results = this.pack.shots.map(() => false);
    this.setUp();
  }

  get shot(): Shot { return this.pack.shots[Math.min(this.index, this.pack.shots.length - 1)]; }
  get score(): number { return this.results.filter(Boolean).length; }

  private setUp(): AnyEvent[] {
    setUpShot(this.match, this.shot);
    this.state = 'waiting';
    this.timer = HOLD;
    this.time = this.shot.limit;
    this.made = false;
    this.clear = 0;
    return [{ type: 'reset' }];
  }

  private goTo(index: number): AnyEvent[] {
    this.index = index;
    this.first = true;
    if (index < this.pack.shots.length) return this.setUp();
    this.state = 'finished';
    return [{ type: 'finished' }];
  }

  /** Restart the shot. A try that has begun is used up. */
  primary(): AnyEvent[] {
    if (this.state === 'finished') return [];
    if (this.state !== 'waiting') this.first = false;
    return this.setUp();
  }

  /** Go on to the next shot. */
  secondary(): AnyEvent[] { return this.state === 'finished' ? [] : this.goTo(this.index + 1); }

  step(input: ControlInput): AnyEvent[] {
    const m = this.match;
    if (this.state === 'finished') return [];
    if (this.state === 'waiting') {
      this.timer -= DT;
      if (this.timer > 0 || !active(input)) {
        // Remember a held button, so that it does not fire when the try begins.
        m.cars[0].jumpHeld = input.jump;
        return [];
      }
      this.state = 'running';
    }
    const events: AnyEvent[] = stepMatch(m, [input]);
    if (this.state === 'showing') {
      this.timer -= DT;
      if (this.timer <= 0) events.push(...(this.made ? this.goTo(this.index + 1) : this.setUp()));
      return events;
    }
    this.time = this.time - DT;
    const result = this.judge(events);
    if (result === null) return events;
    this.made = result;
    this.state = 'showing';
    this.timer = SHOW;
    // Whatever the ball does now no longer counts.
    m.phase = 'goal';
    if (result && this.first) this.results[this.index] = true;
    events.push(result ? { type: 'made', first: this.first } : { type: 'missed' });
    this.first = false;
    return events;
  }

  /** True if the shot was made, false if it was missed, null if that is still open. */
  private judge(events: AnyEvent[]): boolean | null {
    const m = this.match;
    const goal = events.find((e) => e.type === 'goal');
    if (goal) return goal.info.team === 0;
    // A ball can also come to rest a little higher, on the curve below a wall.
    const { pos, vel } = m.ball;
    const landed = pos.y < BALL.radius + 0.05 || (!vel.x && !vel.y && !vel.z);
    const touched = m.lastTouchTeam !== null;
    if (this.pack.kind === 'save') {
      if (m.tick % LOOK_EVERY || (!touched && this.time > 0)) return null;
      const away = headingFor(m) !== 0;
      this.clear = touched && away ? this.clear + LOOK_EVERY * DT : 0;
      return this.clear >= CLEAR || (this.time <= 0 && away) ? true : null;
    }
    if (this.pack.kind === 'aerial' && !touched && pos.y < GROUND_REACH) return false;
    return this.time <= 0 && landed ? false : null;
  }
}
