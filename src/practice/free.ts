import { FIELDS, surface, type Field } from '../sim/arena';
import { createBall } from '../sim/ball';
import { forwardOf, placeCar } from '../sim/car';
import { ARENA, BALL, BOOST, DT } from '../sim/constants';
import { add, clone, cross, dist, len, norm, scale, v3, type Vec3 } from '../sim/math';
import { stepMatch } from '../sim/match';
import type { SizeId } from '../sim/sizes';
import type { CarState, ControlInput, MatchState } from '../sim/types';
import { practiceMatch, type AnyEvent, type Practice } from './practice';

/** Seconds of game time from a goal until the ball is back. The slow motion after a goal adds to it. */
const BALL_BACK = 1;
/** How far ahead of the car the ball is brought, and the least room between them. */
const AHEAD = 5;
const LEAST = 2.2;

const s = surface();
const room = (p: Vec3, field: Field): number => field.sample(p.x, p.y, p.z, s).d;

/** The point nearest to `AHEAD` along `dir` where the ball fits in play, or null if there is none. */
function spotAlong(from: Vec3, dir: Vec3, field: Field): Vec3 | null {
  let best: Vec3 | null = null;
  // Far enough to get out of the back of a goal, where a ball would count as scored.
  for (let d = 0; d <= 14; d += 0.2) {
    const p = add(from, scale(dir, d));
    if (d > 0.6 && room(p, field) < 0.1) break;
    const fits = d >= LEAST && room(p, field) >= BALL.radius && Math.abs(p.z) < field.halfLength;
    if (fits) best = p;
    if (best && d >= AHEAD) break;
  }
  return best;
}

/** Where to put the ball so that the driver can go straight on to hit it. */
export function ballAhead(c: CarState, field: Field): Vec3 {
  const onFloor = c.grounded && c.groundNormal.y > 0.7;
  const height = onFloor ? c.pos.y - 0.3 + BALL.radius : c.pos.y;
  const from = v3(c.pos.x, Math.min(Math.max(height, BALL.radius), ARENA.height - BALL.radius), c.pos.z);
  const f = forwardOf(c);
  const inward = norm(v3(-c.pos.x, 0, -c.pos.z), v3(0, 0, 1));
  const ahead = norm(v3(f.x, 0, f.z), inward);
  // Against a wall there is no room ahead, so use the open side instead.
  const spot = spotAlong(from, ahead, field) ?? spotAlong(from, inward, field) ?? spotAlong({ ...from, y: BALL.radius }, inward, field);
  return spot ?? v3(0, BALL.radius, 0);
}

/** Alone with the ball, for as long as the player likes. */
export class FreePlay implements Practice {
  readonly match: MatchState;
  private back = 0;

  constructor(unlimited: boolean, size: SizeId) {
    this.match = practiceMatch(size);
    this.setUnlimited(unlimited);
    this.primary();
  }

  setUnlimited(on: boolean): void { this.match.config.unlimitedBoost = on; }

  step(input: ControlInput): AnyEvent[] {
    const m = this.match;
    const events: AnyEvent[] = stepMatch(m, [input]);
    if (events.some((e) => e.type === 'goal')) this.back = BALL_BACK;
    else if (m.phase === 'goal' && (this.back -= DT) <= 0) {
      const spot = v3(0, BALL.radius, 0);
      // Drop the ball from above if the car is in its place.
      if (dist(m.cars[0].pos, spot) < 3) spot.y = Math.min(m.cars[0].pos.y + 4, ARENA.height - 2);
      this.putBall(spot, v3());
      events.push({ type: 'ball' });
    }
    return events;
  }

  /** Put ball and car back in their starting places. */
  primary(): AnyEvent[] {
    const m = this.match;
    placeCar(m.cars[0], 0, -18, 0, BOOST.max);
    for (const p of m.pads) p.cooldown = 0;
    this.putBall(v3(0, BALL.radius, 0), v3());
    return [{ type: 'reset' }];
  }

  /** Bring the ball to the car. */
  secondary(): AnyEvent[] {
    const c = this.match.cars[0];
    const floor = c.grounded && c.groundNormal.y > 0.7;
    this.putBall(ballAhead(c, FIELDS[this.match.config.size]), floor ? v3(c.vel.x, 0, c.vel.z) : clone(c.vel));
    return [{ type: 'ball' }];
  }

  private putBall(pos: Vec3, vel: Vec3): void {
    const m = this.match;
    m.ball = { ...createBall(), pos, vel };
    // Let it roll from the start, or it would skid and slow down.
    if (len(vel) > 0) m.ball.spin = scale(cross(v3(0, 1, 0), vel), 1 / BALL.radius);
    m.phase = 'play';
    m.timer = 0;
    m.lastTouch = [null, null];
    m.lastTouchTeam = m.threat = m.shooter = null;
  }
}
