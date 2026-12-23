import { describe, expect, it } from 'vitest';
import { Bots } from '../src/bots/bots';
import { findIntercept } from '../src/bots/estimate';
import { FIELDS } from '../src/sim/arena';
import { predictBall } from '../src/sim/ball';
import { placeCar } from '../src/sim/car';
import { ARENA, TICK_RATE } from '../src/sim/constants';
import { dist, v3 } from '../src/sim/math';
import { stepMatch } from '../src/sim/match';
import type { ControlInput, MatchState } from '../src/sim/types';
import { input, playing, put } from './helpers';
import { seats } from './matches';

describe('prediction', () => {
  it('matches what the ball then does', () => {
    const m = playing();
    m.ball.pos = v3(5, 6, 0);
    m.ball.vel = v3(14, 4, 20);
    const { samples } = predictBall(m.ball, FIELDS.standard, 3);
    let i = 0;
    for (let t = 1; t <= 3 * TICK_RATE; t++) {
      stepMatch(m, []);
      if (t % 6 === 0) expect(dist(samples[++i].pos, m.ball.pos)).toBeLessThan(0.01);
    }
  });

  it('finds an intercept the car can make', () => {
    const m = playing();
    placeCar(m.cars[0], 0, -30, 0, 33);
    m.ball.pos = v3(0, 0.93, 0);
    const hit = findIntercept(m.cars[0], predictBall(m.ball, FIELDS.standard, 4).samples, 2);
    expect(hit.reachable).toBe(true);
    expect(hit.t).toBeGreaterThan(1);
    expect(hit.t).toBeLessThan(3);
  });
});

describe('behavior', () => {
  const drive = (m: MatchState, bots: Bots, seconds: number, until?: () => boolean) => {
    const inputs: ControlInput[] = m.cars.map(() => input());
    for (let i = 0; i < seconds * TICK_RATE; i++) {
      bots.update(m, inputs);
      stepMatch(m, inputs);
      if (until?.()) return true;
    }
    return false;
  };

  it.each(['rookie', 'pro', 'ace'] as const)('%s scores on an open goal', (level) => {
    let scored = 0;
    for (const x of [-10, -4, 0, 4, 10]) {
      const m = playing();
      m.cars[1].demolished = true;
      m.cars[1].respawn = 999;
      placeCar(m.cars[0], x * 1.4, 5, 0, 60);
      m.ball.pos = v3(x, 0.93, 25);
      if (drive(m, new Bots([{ id: 0, difficulty: level }]), 12, () => m.score[0] > 0)) scored++;
    }
    expect(scored).toBeGreaterThanOrEqual(level === 'rookie' ? 3 : 4);
  });

  it('goes back to defend when the ball heads for its goal', () => {
    const m = playing();
    m.cars[1].demolished = true;
    m.cars[1].respawn = 999;
    placeCar(m.cars[0], 8, -20, 0, 60);
    m.ball.pos = v3(0, 0.93, -10);
    m.ball.vel = v3(0, 0, -14);
    const bots = new Bots([{ id: 0, difficulty: 'pro' }]);
    const start = m.cars[0].pos.z;
    drive(m, bots, 2.2);
    expect(['save', 'retreat']).toContain(bots.describe(0)!.intent);
    expect(m.cars[0].pos.z).toBeLessThan(start);
  });

  it('splits roles between two bots, with the nearer one attacking', () => {
    const m = playing({ teamSize: 2 });
    placeCar(m.cars[0], 0, -5, 0, 60);
    placeCar(m.cars[1], 5, -35, 0, 60);
    m.ball.pos = v3(0, 0.93, 12);
    const bots = new Bots(seats(m, 'pro', 'pro'));
    drive(m, bots, 0.3);
    expect(bots.describe(0)!.role).toBe('attack');
    expect(bots.describe(1)!.role).toBe('support');
  });

  it('supports a human teammate who is going for the ball', () => {
    const m = playing({ teamSize: 2 });
    put(m, 0, v3(0, 0.29, 0), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, 12));
    placeCar(m.cars[1], 6, -8, 0, 60);
    m.ball.pos = v3(0, 0.93, 12);
    const bots = new Bots(seats(m, 'ace', 'pro', true));
    drive(m, bots, 0.2);
    expect(bots.describe(1)!.role).toBe('support');
  });

  it('frees itself from its roof and from a corner', () => {
    for (const setup of [
      (m: MatchState) => put(m, 0, v3(0, 0.6, -20), v3(0, 0, 1), v3(0, -1, 0)),
      (m: MatchState) => placeCar(m.cars[0], ARENA.goalHalfWidth - 0.6, -FIELDS.standard.halfLength - ARENA.goalDepth + 1, Math.PI * 0.8, 0),
    ]) {
      const m = playing();
      setup(m);
      const from = { ...m.cars[0].pos };
      expect(drive(m, new Bots([{ id: 0, difficulty: 'rookie' }]), 7, () => dist(from, m.cars[0].pos) > 8)).toBe(true);
    }
  });
});
