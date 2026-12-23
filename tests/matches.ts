import { Bots, type BotSeat } from '../src/bots/bots';
import type { Difficulty } from '../src/bots/skill';
import { FIELDS, surface } from '../src/sim/arena';
import { TICK_RATE } from '../src/sim/constants';
import { dist, len } from '../src/sim/math';
import { createMatch, stepMatch } from '../src/sim/match';
import type { SizeId } from '../src/sim/sizes';
import type { ControlInput, MatchState } from '../src/sim/types';
import { input } from './helpers';

export const seats = (m: MatchState, blue: Difficulty, orange: Difficulty, human = false): BotSeat[] =>
  m.cars.filter((c) => !(human && c.id === 0)).map((c) => ({ id: c.id, difficulty: c.team === 0 ? blue : orange }));

export interface Report { score: [number, number]; ticks: number; longestStuck: number; hits: number; aerials: number; demos: number }

export function playMatch(teamSize: 1 | 2, seed: number, blue: Difficulty, orange: Difficulty, duration = 300, size: SizeId = 'standard'): Report {
  const m = createMatch({ teamSize, seed, duration, size });
  const field = FIELDS[size];
  const bots = new Bots(seats(m, blue, orange), seed);
  const inputs: ControlInput[] = m.cars.map(() => input());
  const s = surface();
  const still = m.cars.map(() => 0);
  const anchor = m.cars.map((c) => ({ ...c.pos }));
  const r: Report = { score: m.score, ticks: 0, longestStuck: 0, hits: 0, aerials: 0, demos: 0 };
  const limit = (duration * 3 + 900) * TICK_RATE;
  while (m.phase !== 'over' && r.ticks < limit) {
    bots.update(m, inputs);
    for (const e of stepMatch(m, inputs)) {
      if (e.type === 'hit') { r.hits++; if (e.pos.y > 3.8 && !m.cars[e.car].grounded) r.aerials++; }
      if (e.type === 'demo') r.demos++;
    }
    r.ticks++;
    for (const c of m.cars) {
      if (r.ticks % 10 === 0) {
        const p = c.pos;
        if (!Number.isFinite(p.x + p.y + p.z + c.rot.w + len(c.vel))) throw new Error(`car ${c.id} is invalid, seed ${seed}`);
        if (field.sample(p.x, p.y, p.z, s).d < -0.1) throw new Error(`car ${c.id} left the arena, seed ${seed}`);
      }
      if (m.phase !== 'play' || c.demolished || dist(c.pos, anchor[c.id]) > 1.5) {
        still[c.id] = 0; anchor[c.id] = { ...c.pos };
      } else {
        still[c.id]++;
        r.longestStuck = Math.max(r.longestStuck, still[c.id] / TICK_RATE);
      }
    }
    const b = m.ball.pos;
    if (field.sample(b.x, b.y, b.z, s).d < 0.2) throw new Error(`ball left the arena, seed ${seed}`);
  }
  if (m.phase !== 'over') throw new Error(`match did not finish, seed ${seed}`);
  return r;
}

/** Play matches between two levels, swapping sides each time. Returns how many the first one won. */
export function series(strong: Difficulty, weak: Difficulty, size: SizeId = 'standard', matches = 10): number {
  let wins = 0;
  let aerials = 0;
  const scores: string[] = [];
  for (let seed = 1; seed <= matches; seed++) {
    const flip = seed % 2 === 0;
    const r = playMatch(1, seed + 100, flip ? weak : strong, flip ? strong : weak, 300, size);
    const [s, w] = flip ? [r.score[1], r.score[0]] : r.score;
    if (s > w) wins++;
    aerials += r.aerials;
    scores.push(`${s}-${w}`);
  }
  console.log(`${strong} v ${weak}, ${size}: ${wins}/${matches} wins, ${aerials} aerial touches, ${scores.join(' ')}`);
  return wins;
}

/** Play a set of even matches and total the goals. */
export function soak(teamSize: 1 | 2, level: Difficulty, seeds: number[], size: SizeId = 'standard'): { goals: [number, number]; stuck: number } {
  const goals: [number, number] = [0, 0];
  let stuck = 0;
  const lines: string[] = [];
  for (const seed of seeds) {
    const r = playMatch(teamSize, seed, level, level, 300, size);
    goals[0] += r.score[0];
    goals[1] += r.score[1];
    stuck = Math.max(stuck, r.longestStuck);
    lines.push(`${r.score.join('-')} hits ${r.hits} aerials ${r.aerials} demos ${r.demos} stuck ${r.longestStuck.toFixed(1)}`);
  }
  console.log(`${teamSize}v${teamSize} ${level}, ${size}\n${lines.join('\n')}`);
  return { goals, stuck };
}
