import { FIELDS, type Field } from '../sim/arena';
import { predictBall, type BallSample } from '../sim/ball';
import { forwardOf } from '../sim/car';
import { BALL, CAR, DT } from '../sim/constants';
import {
  add, clamp, clone, dist, dot, len, norm, qLook, scale, sub, v3, type Vec3,
} from '../sim/math';
import { nextRandom } from '../sim/rng';
import {
  attackDir, neutralInput, type CarState, type ControlInput, type MatchState, type Team,
} from '../sim/types';
import { bearing, driveTo, landing, orient } from './drive';
import { aerialDemand, findIntercept, flat, noseFor, travelTime, type Intercept } from './estimate';
import { SKILLS, type Difficulty, type Skill } from './skill';

export type Role = 'attack' | 'support';
export type Intent = 'kickoff' | 'attack' | 'retreat' | 'shadow' | 'support' | 'boost' | 'save';

/** A timed series of button presses that must run to its end. */
type Move =
  | { kind: 'flip'; t: number; hold: number; pitch: number; yaw: number }
  | { kind: 'leap'; t: number; dodge: boolean; flipped: boolean }
  | { kind: 'aerial'; t: number; arrive: number };

interface Bot {
  id: number;
  skill: Skill;
  role: Role;
  intent: Intent;
  nextThink: number;
  target: Vec3;
  speed: number;
  hit: Intercept | null;
  /** Direction the bot wants to send the ball. */
  shot: Vec3;
  aimOffset: number;
  move: Move | null;
  /** Seconds spent within a short distance of `anchor` while trying to move. */
  stuck: number;
  anchor: Vec3;
  escape: number;
  escapeSteer: number;
  tap: number;
  wait: number;
}

export interface BotSeat { id: number; difficulty: Difficulty }

const PREDICT_SECONDS = 4;
/** So close to its own goal, in meters, a bot clears the ball instead of shooting. */
const CLEAR_FROM = 25;
/** So close to the other goal a bot keeps attacking, even when a rival reaches the ball first. */
const PRESS_FROM = 26;

export class Bots {
  private readonly bots: Bot[];
  private readonly random: { rng: number };
  private samples: BallSample[] = [];
  private goal: Team | null = null;
  private goalTime = Infinity;
  private predictedAt = -1;
  private expected = v3();
  /** The arena of the match, which a caller may change between updates. */
  private field: Field = FIELDS.standard;

  constructor(seats: BotSeat[], seed = 1) {
    this.random = { rng: (seed * 7919) | 0 };
    this.bots = seats.map(({ id, difficulty }) => ({
      id, skill: SKILLS[difficulty], role: 'attack', intent: 'attack', nextThink: 0, target: v3(), speed: 0,
      hit: null, shot: v3(0, 0, 1), aimOffset: 0, move: null, stuck: 0, anchor: v3(), escape: 0, escapeSteer: 1, tap: 0, wait: 0,
    }));
  }

  /** What a bot is doing now, for tests and debugging. */
  describe(id: number): { role: Role; intent: Intent } | undefined {
    const b = this.bots.find((x) => x.id === id);
    return b && { role: b.role, intent: b.intent };
  }

  /** Fill in the controls for every bot. Other entries of `inputs` are left alone. */
  update(m: MatchState, inputs: ControlInput[]): void {
    if (!this.bots.length) return;
    this.field = FIELDS[m.config.size];
    if (m.phase !== 'play' && m.phase !== 'goal') {
      for (const b of this.bots) {
        inputs[b.id] = neutralInput();
        b.move = null; b.hit = null; b.nextThink = 0; b.stuck = 0; b.escape = 0; b.wait = -1;
      }
      this.predictedAt = -1;
      return;
    }
    if (m.phase === 'play') this.predict(m);
    for (const b of this.bots) {
      const c = m.cars[b.id];
      if (c.demolished) { b.move = null; b.nextThink = 0; inputs[b.id] = neutralInput(); continue; }
      inputs[b.id] = m.phase === 'goal' ? this.celebrate(c) : this.control(m, b, c);
    }
  }

  private predict(m: MatchState): void {
    const age = m.tick - this.predictedAt;
    // Predict again on a schedule, or at once when something has changed the ball's path.
    const surprise = dist(m.ball.vel, this.expected) > 1;
    this.expected = clone(m.ball.vel);
    if (this.predictedAt >= 0 && age < 12 && !surprise) return;
    const p = predictBall(m.ball, this.field, PREDICT_SECONDS);
    this.samples = p.samples;
    this.goal = p.goal;
    this.goalTime = p.goalTime;
    this.predictedAt = m.tick;
  }

  private celebrate(c: CarState): ControlInput {
    if (!c.grounded) return landing(c, this.field);
    return { ...neutralInput(), throttle: 0.5, steer: c.id % 2 ? 1 : -1 };
  }

  // ---- Deciding ----

  private etaToBall(m: MatchState, c: CarState): number {
    if (c.demolished) return 99;
    const bot = this.bots.find((b) => b.id === c.id);
    const eta = findIntercept(c, this.samples, 2.6, bot?.skill.topSpeed).t;
    // A car on the wrong side of the ball has to go round it first.
    const ahead = (c.pos.z - m.ball.pos.z) * attackDir(c.team);
    let t = eta + clamp(ahead * 0.12, 0, 1.4);
    if (!bot) {
      // Give way to a person who is going for the ball, but not to one who is not.
      const closing = dot(c.vel, norm(flat(sub(m.ball.pos, c.pos))));
      t += closing < 2 && len(sub(m.ball.pos, c.pos)) > 5 ? 0.9 : 0;
    } else if (bot.role === 'attack') {
      t -= 0.35;
    }
    return t;
  }

  private assignRole(m: MatchState, b: Bot, c: CarState): void {
    const mine = this.etaToBall(m, c);
    const mates = m.cars.filter((o) => o.team === c.team && o !== c);
    const beaten = mates.some((o) => {
      const eta = this.etaToBall(m, o);
      return eta < mine || (eta === mine && o.id < c.id);
    });
    b.role = beaten ? 'support' : 'attack';
  }

  private think(m: MatchState, b: Bot, c: CarState): void {
    const { skill } = b;
    const dir = attackDir(c.team);
    const ball = m.ball.pos;
    b.nextThink = skill.reaction;
    b.aimOffset = (nextRandom(this.random) * 2 - 1) * skill.aimError;
    this.assignRole(m, b, c);
    b.hit = findIntercept(c, this.samples, skill.jumpHeight, skill.topSpeed);

    const ownGoal = v3(0, 0, -dir * this.field.halfLength);
    const kickoff = m.lastTouchTeam === null && len(m.ball.vel) < 0.1 && Math.hypot(ball.x, ball.z) < 0.5;
    if (kickoff && b.role === 'attack') {
      b.intent = 'kickoff';
      return;
    }

    if (this.goal === c.team && this.goalTime < 3.5) {
      b.intent = 'save';
      const reach = b.hit.reachable && b.hit.t < this.goalTime;
      if (b.role === 'attack' || reach) { this.aimClear(b, c, dir); return; }
      const last = this.samples[this.samples.length - 1].pos;
      b.hit = null;
      b.target = v3(clamp(last.x, -7, 7), 0, -dir * (this.field.halfLength - 1));
      b.speed = 23;
      return;
    }

    if (b.role === 'attack') {
      const rivals = m.cars.filter((o) => o.team !== c.team && !o.demolished);
      const rivalEta = Math.min(99, ...rivals.map((o) => findIntercept(o, this.samples, 2.6).t));
      const wrongSide = (c.pos.z - b.hit.pos.z) * dir > 0.5;
      const solo = m.config.teamSize === 1;
      if (wrongSide && (rivalEta < b.hit.t || ball.z * dir < 0)) {
        this.retreat(b, c, ball, ownGoal, dir);
      } else if (solo && rivalEta + skill.patience < b.hit.t && ball.z * dir < this.field.halfLength - PRESS_FROM) {
        b.intent = 'shadow';
        this.cover(b, ownGoal, 0.45);
      } else if (solo && c.boost < 15 && ball.z * dir > 10 && b.hit.t > 2 && this.seekPad(m, b, c, 22)) {
        // Topping up while the ball is far from home.
      } else {
        this.aimShot(b, c, dir);
      }
      return;
    }

    if (c.boost < 40 && this.goal !== c.team && this.seekPad(m, b, c, 26)) return;
    b.intent = 'support';
    this.cover(b, ownGoal, 0.5);
    // Leave the attacker room, and stay central to cover a counter-attack or take a pass.
    b.target.x *= 0.5;
  }

  private goalLine(p: Vec3, dir: number): Vec3 {
    const goal = v3(clamp(p.x * 0.25, -5, 5), 0, dir * (this.field.halfLength + 3));
    return norm(flat(sub(goal, p)));
  }

  private aimShot(b: Bot, c: CarState, dir: number): void {
    const p = b.hit!.pos;
    if (p.z * dir < CLEAR_FROM - this.field.halfLength) { this.aimClear(b, c, dir); return; }
    b.intent = 'attack';
    b.shot = this.turned(this.goalLine(p, dir), b.aimOffset);
  }

  /** Send the ball away from the bot's own goal, toward the nearer side. */
  private aimClear(b: Bot, c: CarState, dir: number): void {
    if (b.intent !== 'save') b.intent = 'attack';
    const p = b.hit!.pos;
    const side = Math.abs(p.x) > 3 ? Math.sign(p.x) : Math.sign(p.x - c.pos.x) || 1;
    b.shot = this.turned(norm(v3(side * 0.7, 0, dir)), b.aimOffset);
  }

  private turned(d: Vec3, a: number): Vec3 {
    return v3(d.x * Math.cos(a) + d.z * Math.sin(a), 0, d.z * Math.cos(a) - d.x * Math.sin(a));
  }

  private retreat(b: Bot, c: CarState, ball: Vec3, ownGoal: Vec3, dir: number): void {
    b.intent = 'retreat';
    b.hit = null;
    const back = clamp(Math.abs(ball.z - ownGoal.z) * 0.5, 6, 20);
    // Pass the ball on the side the car is already on, so as not to knock it toward home.
    const side = Math.sign(c.pos.x - ball.x) || 1;
    const passing = (c.pos.z - ball.z) * dir > -2;
    b.target = v3(ball.x * 0.6 + (passing ? side * 6 : 0), 0, ball.z - dir * back);
    b.speed = 23;
  }

  /** Stand between the ball and the bot's own goal. */
  private cover(b: Bot, ownGoal: Vec3, share: number): void {
    b.hit = null;
    const soon = this.samples[Math.min(12, this.samples.length - 1)].pos;
    const to = sub(ownGoal, flat(soon));
    const d = len(to);
    b.target = add(flat(soon), scale(norm(to), clamp(d * share, Math.min(9, d * 0.9), 26)));
    b.speed = 23;
  }

  /** Head for a nearby boost pad on the way home. Returns false if there is none worth taking. */
  private seekPad(m: MatchState, b: Bot, c: CarState, range: number): boolean {
    const dir = attackDir(c.team);
    let best = Infinity;
    for (const p of m.pads) {
      const pos = v3(p.x, 0, p.z);
      const t = travelTime(c, pos);
      if (p.cooldown > t || dist(flat(c.pos), pos) > range) continue;
      const upfield = Math.max(0, (p.z - m.ball.pos.z) * dir + 4);
      const cost = t - (p.large ? 1.6 : 0) + upfield * 0.15;
      if (cost < best) { best = cost; b.target = pos; }
    }
    if (best > 2.6) return false;
    b.intent = 'boost';
    b.hit = null;
    b.speed = 23;
    return true;
  }

  // ---- Acting ----

  private control(m: MatchState, b: Bot, c: CarState): ControlInput {
    b.nextThink -= DT;
    if (b.nextThink <= 0 && !(b.move && b.move.kind === 'aerial')) this.think(m, b, c);
    if (b.hit) b.hit.t = Math.max(0, b.hit.t - DT);

    const free = this.unstick(b, c);
    if (free) return free;
    if (b.move) {
      const out = this.perform(m, b, c);
      if (out) return out;
    }
    if (!c.grounded) return landing(c, this.field);
    if (b.intent === 'kickoff') return this.driveKickoff(m, b, c);
    if (b.hit) return this.driveToHit(m, b, c, b.hit);

    const d = dist(flat(c.pos), flat(b.target));
    const waiting = b.intent !== 'boost' && b.intent !== 'retreat' && d < 5;
    if (waiting) return driveTo(c, flat(m.ball.pos), this.field, { speed: 4, boost: false });
    const speed = b.intent === 'boost' || b.intent === 'retreat' ? b.speed : Math.min(b.speed, 6 + d * 0.8);
    const { boostReserve, hustle, topSpeed } = b.skill;
    const boost = b.intent === 'save' || c.boost > (hustle ? boostReserve : Math.max(boostReserve, 30));
    return driveTo(c, b.target, this.field, { speed: Math.min(speed, topSpeed), boost });
  }

  private driveKickoff(m: MatchState, b: Bot, c: CarState): ControlInput {
    if (b.wait < 0) b.wait = nextRandom(this.random) * b.skill.kickoffDelay;
    if (b.wait > DT) { b.wait -= DT; b.stuck = 0; return neutralInput(); }
    const d = dist(c.pos, m.ball.pos);
    const side = v3(b.aimOffset * 1.5, 0, 0);
    const out = driveTo(c, add(flat(m.ball.pos), side), this.field, { speed: CAR.maxSpeed, boost: true });
    if (b.skill.dodgeHits && d < 5.2 && Math.abs(bearing(c, m.ball.pos)) < 0.3) this.flipAt(b, c, m.ball.pos, 0.05);
    return out;
  }

  private flipAt(b: Bot, c: CarState, target: Vec3, hold: number): void {
    const a = bearing(c, target);
    b.move = { kind: 'flip', t: 0, hold, pitch: -Math.cos(a), yaw: Math.sin(a) };
  }

  private driveToHit(m: MatchState, b: Bot, c: CarState, hit: Intercept): ControlInput {
    const { skill } = b;
    if (skill.aerialHeight > 0 && this.tryAerial(m, b, c)) return { ...neutralInput(), throttle: 1, jump: true };

    const p = flat(hit.pos);
    const to = sub(p, flat(c.pos));
    const d = len(to);
    // The ball keeps some of its own speed, so aim the push to cancel the part that is off line.
    const push = norm(sub(scale(b.shot, 24), scale(flat(hit.vel), 0.7)), b.shot);
    const aligned = dot(norm(to, push), push);
    let target: Vec3;
    if (aligned > 0.86 || d < 2.5) {
      target = sub(p, scale(push, Math.min(0.9, d * 0.3)));
    } else {
      target = sub(p, scale(push, clamp(d * 0.45, 3.5, 13)));
      if (aligned < 0) {
        const across = v3(push.z, 0, -push.x);
        target = add(target, scale(across, -Math.sign(dot(to, across) || 1) * 4.5));
      }
    }
    // Hurry unless the bot would arrive before the ball does.
    const need = travelTime(c, p, skill.topSpeed);
    const speed = hit.reachable && need < hit.t * 0.82 ? Math.max(5, (d / Math.max(hit.t, 0.1)) * 1.05) : skill.topSpeed;
    const urgent = skill.hustle || b.intent === 'save' || hit.t < 2.2 || c.boost > 50;
    const out = driveTo(c, target, this.field, { speed, boost: urgent && c.boost > skill.boostReserve * (b.intent === 'save' ? 0 : 1) });

    const gap = dist(c.pos, m.ball.pos) - BALL.radius - CAR.half.z;
    const toBall = norm(sub(m.ball.pos, c.pos));
    const closing = dot(sub(c.vel, m.ball.vel), toBall);
    const contact = gap / Math.max(closing, 0.5);
    const facing = Math.abs(bearing(c, m.ball.pos)) < 0.5;
    const height = m.ball.pos.y + m.ball.vel.y * contact - 3.25 * contact * contact;
    if (facing && closing > 3 && c.groundNormal.y > 0.95) {
      if (height > 1.55 && height < skill.jumpHeight + 0.4 && contact < 0.16 + (height - 1.2) * 0.2) {
        b.move = { kind: 'leap', t: 0, dodge: skill.dodgeHits, flipped: false };
      } else if (skill.dodgeHits && height < 1.5 && contact < 0.17 && aligned > 0.8) {
        this.flipAt(b, c, m.ball.pos, 0.05);
      }
    }
    return out;
  }

  /** Take off for a high ball if the needed boost is available. */
  private tryAerial(m: MatchState, b: Bot, c: CarState): boolean {
    if (c.boost < 35 || c.groundNormal.y < 0.95 || len(c.vel) > 21) return false;
    const fuel = (c.boost / 33.3) * 0.95;
    for (let i = 8; i < this.samples.length && i <= 44; i += 2) {
      const s = this.samples[i];
      if (s.pos.y < 4 || s.pos.y > b.skill.aerialHeight) continue;
      // Only from behind the ball, and roughly facing it.
      if ((s.pos.z - c.pos.z) * attackDir(c.team) < 2) continue;
      if (Math.abs(bearing(c, flat(s.pos))) > 0.3) continue;
      const aim = sub(s.pos, scale(b.shot, 1.1));
      const need = aerialDemand(c, aim, s.t, true);
      if (!need || need.y < 0 || s.t * (len(need) / CAR.boostAccel) > fuel) continue;
      b.move = { kind: 'aerial', t: 0, arrive: m.tick * DT + s.t };
      return true;
    }
    return false;
  }

  /** Continue the current move. Returns null when it has finished. */
  private perform(m: MatchState, b: Bot, c: CarState): ControlInput | null {
    const move = b.move!;
    const t = move.t;
    move.t += DT;
    const out = neutralInput();
    if (t > 0.25 && c.grounded) { b.move = null; return null; }

    if (move.kind === 'flip') {
      if (t > 1.6) { b.move = null; return null; }
      out.throttle = 1;
      if (t < move.hold) out.jump = true;
      else if (t >= move.hold + 0.04 && t < move.hold + 0.12) {
        out.jump = true; out.pitch = move.pitch; out.yaw = move.yaw;
      } else if (t > move.hold + 0.12 && c.dodge <= 0) return landing(c, this.field);
      return out;
    }

    if (move.kind === 'leap') {
      if (t > 1.3 || move.flipped && t > 0.5 && c.dodge <= 0) { b.move = null; return null; }
      const near = dist(c.pos, m.ball.pos) < 2.5;
      if (move.dodge && !move.flipped && t > 0.12 && near && !c.jumpHeld) {
        const a = bearing(c, m.ball.pos);
        out.jump = true; out.pitch = -Math.cos(a); out.yaw = Math.sin(a);
        move.flipped = true;
        return out;
      }
      if (move.flipped) return out;
      const face = orient(c, qLook(norm(sub(m.ball.pos, c.pos)), v3(0, 1, 0)));
      return { ...face, throttle: 1, jump: t < 0.2 && !(near && t > 0.1) };
    }

    // Aerial: keep pointing along the acceleration still needed to meet the ball.
    const left = move.arrive - m.tick * DT;
    const index = clamp(Math.round(left / 0.05), 0, this.samples.length - 1);
    const ball = this.samples[index]?.pos ?? m.ball.pos;
    const aim = sub(ball, scale(b.shot, 1));
    const need = aerialDemand(c, aim, Math.max(left, 0.2), t < 0.02);
    const missed = left < -0.15 || (t > 0.4 && !need && left > 0.25) || (c.boost <= 0 && left > 0.4);
    if (missed) { b.move = null; return landing(c, this.field); }
    const dir = need ? noseFor(c, need) : norm(sub(m.ball.pos, c.pos));
    const face = orient(c, qLook(dir, v3(0, 1, 0)));
    const facing = dot(forwardOf(c), dir);
    return { ...face, jump: t < 0.2, boost: t > 0.1 && facing > 0.85 && (!need || len(need) > 1.5) };
  }

  /** Get free when wedged against something or lying on the roof. */
  private unstick(b: Bot, c: CarState): ControlInput | null {
    if (b.escape > 0) {
      b.escape -= DT;
      if (c.grounded) return { ...neutralInput(), throttle: -1, steer: b.escapeSteer };
    }
    if (dist(c.pos, b.anchor) > 2) { b.anchor = clone(c.pos); b.stuck = 0; } else b.stuck += DT;
    if (c.grounded && b.stuck > 1.6) {
      b.stuck = 0;
      b.escape = 0.8;
      b.escapeSteer = nextRandom(this.random) < 0.5 ? -1 : 1;
      b.move = null;
    } else if (!c.grounded && b.stuck > 0.6 && c.bodyContact > 0 || b.tap > 0) {
      // Tap jump until the car rolls over.
      b.tap = b.tap > 0.3 ? 0 : b.tap + DT;
      b.move = null;
      return { ...neutralInput(), jump: b.tap < 0.1 };
    }
    return null;
  }
}
