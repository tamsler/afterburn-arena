import { describe, expect, it } from 'vitest';
import { FIELDS } from '../src/sim/arena';
import { predictBall } from '../src/sim/ball';
import { MATCH, TICK_RATE } from '../src/sim/constants';
import { v3 } from '../src/sim/math';
import { createMatch, endReplay } from '../src/sim/match';
import { SIZES } from '../src/sim/sizes';
import { playing, put, run } from './helpers';
import type { MatchState } from '../src/sim/types';

const scoreFor = (m: MatchState, team: 0 | 1) => {
  m.ball.pos = v3(0, 1, team === 0 ? 53 : -53);
  m.ball.vel = v3(0, 0, team === 0 ? 5 : -5);
  return run(m, 1 / TICK_RATE);
};

describe('kickoff', () => {
  it('has the right number of cars and fair positions', () => {
    for (const teamSize of [1, 2] as const) for (let seed = 1; seed < 20; seed++) {
      const m = createMatch({ teamSize, seed });
      expect(m.cars).toHaveLength(teamSize * 2);
      for (let i = 0; i < teamSize; i++) {
        const a = m.cars[i].pos;
        const b = m.cars[i + teamSize].pos;
        expect(b.x).toBeCloseTo(-a.x);
        expect(b.z).toBeCloseTo(-a.z);
      }
      expect(m.ball.pos).toMatchObject({ x: 0, z: 0 });
      expect(m.cars.every((c) => c.boost === 33)).toBe(true);
    }
  });

  it('counts 3-2-1 with cars held still and the clock stopped', () => {
    const m = createMatch();
    const start = { ...m.cars[0].pos };
    const ev = run(m, 2.95, { throttle: 1, boost: true });
    expect(ev.filter((e) => e.type === 'count').map((e) => (e.type === 'count' ? e.n : 0))).toEqual([3, 2, 1]);
    expect(m.cars[0].pos).toEqual(start);
    expect(m.clock).toBe(MATCH.duration);
    const go = run(m, 0.5, { throttle: 1 });
    expect(go.some((e) => e.type === 'go')).toBe(true);
    expect(m.cars[0].pos).not.toEqual(start);
  });
});

describe('goals', () => {
  it('scores, credits the scorer, celebrates with the clock stopped, then kicks off', () => {
    const m = playing();
    m.lastTouch = [0, null];
    const ev = scoreFor(m, 0);
    const goal = ev.find((e) => e.type === 'goal');
    expect(goal).toMatchObject({ info: { team: 0, scorer: 0, ownGoal: false } });
    expect(m.score).toEqual([1, 0]);
    expect(m.stats[0]).toMatchObject({ goals: 1, shots: 1 });
    const clock = m.clock;
    run(m, MATCH.celebration - 0.1);
    expect(m.phase).toBe('goal');
    run(m, 0.2);
    expect(m.phase).toBe('countdown');
    expect(m.clock).toBe(clock);
    expect(m.score).toEqual([1, 0]);
  });

  it('gives an own goal to the other team', () => {
    const m = playing();
    m.lastTouch = [0, null];
    expect(scoreFor(m, 1).find((e) => e.type === 'goal')).toMatchObject({ info: { team: 1, scorer: null, ownGoal: true } });
    expect(m.score).toEqual([0, 1]);
    expect(m.stats[0].goals).toBe(0);
  });

  it('throws nearby cars away', () => {
    const m = playing();
    put(m, 0, v3(2, 0.3, 44), v3(0, 0, 1));
    scoreFor(m, 0);
    expect(m.cars[0].vel.z).toBeLessThan(-5);
  });

  it('waits for the replay to end when replays are on', () => {
    const m = playing({ replays: true });
    scoreFor(m, 0);
    run(m, MATCH.celebration + 2);
    expect(m.phase).toBe('replay');
    expect(endReplay(m).some((e) => e.type === 'kickoff')).toBe(true);
    expect(m.phase).toBe('countdown');
  });
});

describe('clock', () => {
  it('plays on at zero while the ball is in the air, and a goal then counts', () => {
    const m = playing();
    m.clock = 0.1;
    m.ball.pos = v3(0, 15, 0);
    run(m, 0.6);
    expect(m.phase).toBe('play');
    expect(m.clock).toBe(0);
    scoreFor(m, 0);
    expect(m.score).toEqual([1, 0]);
    run(m, MATCH.celebration + 0.1);
    expect(m).toMatchObject({ phase: 'over', winner: 0 });
  });

  it('ends when the ball lands and one team leads', () => {
    const m = playing();
    m.score = [1, 2];
    m.clock = 0.1;
    m.ball.pos = v3(0, 4, 0);
    const ev = run(m, 2);
    expect(ev.some((e) => e.type === 'over')).toBe(true);
    expect(m.winner).toBe(1);
  });

  it('ends when the ball has come to rest on the curve below a wall', () => {
    const m = playing();
    m.score = [1, 0];
    m.clock = 0.05;
    m.ball.pos = v3(37.6, 1.3, 0);
    m.ball.vel = v3();
    run(m, 8, {}, (e) => e.some((x) => x.type === 'over'));
    expect(m.ball.pos.y).toBeGreaterThan(0.98);
    expect(m).toMatchObject({ phase: 'over', winner: 0 });
  });

  it('goes to overtime on a tie, won by the next goal without a replay', () => {
    const m = playing({ replays: true });
    m.clock = 0.05;
    const ev = run(m, 0.2);
    expect(ev.some((e) => e.type === 'overtime')).toBe(true);
    run(m, MATCH.overtimeIntro + MATCH.countdown + 0.1);
    expect(m.phase).toBe('play');
    run(m, 5);
    expect(m.clock).toBeGreaterThan(4.9);
    expect(m.phase).toBe('play');
    scoreFor(m, 1);
    run(m, MATCH.celebration + 0.1);
    expect(m).toMatchObject({ phase: 'over', winner: 1 });
  });
});

describe('statistics', () => {
  it('counts a shot, and a save that stops one', () => {
    const m = playing();
    m.ball.pos = v3(0, 0.93, 20);
    put(m, 0, v3(0, 0.29, 17), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, 14));
    const ev = run(m, 0.3);
    expect(ev.some((e) => e.type === 'shot' && e.car === 0)).toBe(true);
    expect(m.threat).toBe(1);
    put(m, 1, v3(m.ball.pos.x, 0.29, m.ball.pos.z + 5), v3(0, 0, -1), v3(0, 1, 0), v3(0, 0, -15));
    m.ball.pos.y = 0.93; m.ball.vel.y = 0;
    const back = run(m, 0.4, {}, (e) => e.some((x) => x.type === 'save'));
    expect(back.some((e) => e.type === 'save' && e.car === 1)).toBe(true);
    expect(m.stats[1].saves).toBe(1);
    expect(m.stats[0].shots).toBe(1);
  });

  /** A shot that is about to go in, with an opponent touching the ball on its way. */
  const deflected = (goal: boolean) => {
    const m = playing();
    m.ball.pos = v3(0, 0.93, 20);
    put(m, 0, v3(0, 0.29, 17), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, 14));
    run(m, 0.3, {}, (e) => e.some((x) => x.type === 'shot'));
    expect(m.stats[0].shots).toBe(1);
    // Rolling along beside the ball, just touching it.
    m.ball.pos = v3(0, 0.93, 38); m.ball.vel = v3(0, 0, 22); m.ball.spin = v3();
    put(m, 1, v3(goal ? 1.2 : 0, 0.29, goal ? 38 : 42), v3(0, 0, goal ? 1 : -1), v3(0, 1, 0), v3(goal ? -2 : 0, 0, goal ? 22 : -20));
    const ev = run(m, 1.5, {}, (e) => e.some((x) => x.type === 'goal'));
    expect(ev.some((e) => e.type === 'hit' && e.car === 1)).toBe(true);
    expect(ev.some((e) => e.type === 'goal')).toBe(goal);
    return m;
  };
  it('counts a shot once when an opponent only deflects it in', () => {
    const m = deflected(true);
    expect(m.stats[0]).toMatchObject({ goals: 1, shots: 1 });
  });
  it('counts a new shot after a save', () => {
    const m = deflected(false);
    m.ball.pos = v3(0, 0.93, 20); m.ball.vel = v3(); m.ball.spin = v3();
    put(m, 1, v3(-30, 0.29, 42), v3(0, 0, -1));
    put(m, 0, v3(0, 0.29, 17), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, 14));
    run(m, 0.3);
    expect(m.stats[0].shots).toBe(2);
  });

  /** Just before the first touch of a kickoff. Alone, blue sends the ball into the goal, because it is rolling that way already. */
  const kickoff = (blue: number, orange?: number) => {
    const m = createMatch();
    m.phase = 'play';
    m.timer = 0;
    put(m, 0, v3(0, 0.29, -3), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, blue));
    if (orange === undefined) {
      m.ball.vel = v3(0, 0, 8);
      put(m, 1, v3(-30, 0.29, 42), v3(0, 0, -1));
    } else put(m, 1, v3(0, 0.29, 4), v3(0, 0, -1), v3(0, 1, 0), v3(0, 0, -orange));
    return m;
  };
  it('counts neither a shot nor a save when both cars meet the ball at kickoff', () => {
    const m = kickoff(20, 20);
    const ev = run(m, 0.3);
    expect(new Set(ev.flatMap((e) => (e.type === 'hit' ? [e.car] : [])))).toEqual(new Set([0, 1]));
    expect(ev.some((e) => e.type === 'shot' || e.type === 'save')).toBe(false);
    expect(m.stats.map((s) => s.shots + s.saves)).toEqual([0, 0]);
  });
  it('counts one shot when the ball leaves the middle toward a goal, and a save that stops it there', () => {
    const m = kickoff(23);
    const ev = run(m, 1, {}, (e) => e.some((x) => x.type === 'shot'));
    expect(ev.at(-1)).toMatchObject({ type: 'shot', car: 0 });
    expect(Math.hypot(m.ball.pos.x, m.ball.pos.z)).toBeGreaterThan(MATCH.kickoffRadius);
    expect(m.stats[0].shots).toBe(1);
    put(m, 1, v3(m.ball.pos.x, 0.29, m.ball.pos.z + 5), v3(0, 0, -1), v3(0, 1, 0), v3(0, 0, -15));
    m.ball.pos.y = 0.93; m.ball.vel.y = 0;
    run(m, 0.4, {}, (e) => e.some((x) => x.type === 'save'));
    expect(m.stats[1].saves).toBe(1);
    expect(m.stats[0].shots).toBe(1);
  });
  it('counts a slower shot that only comes within reach of the goal on its way out of the middle', () => {
    const m = kickoff(20);
    // Blue has just touched the ball, which was still too far from the goal to be a shot.
    put(m, 0, v3(-30, 0.29, -42), v3(0, 0, 1));
    m.lastTouch = [0, null];
    m.lastTouchTeam = 0;
    m.ball.vel = v3(0, 0, 24);
    m.ball.spin = v3(24 / 0.93, 0, 0);
    const heading = () => predictBall(m.ball, FIELDS.standard, 2.5, 600).goal;
    expect(heading()).toBeNull();
    const ev = run(m, 1, {}, () => !m.duel);
    expect(heading()).toBe(1);
    expect(ev.at(-1)).toMatchObject({ type: 'shot', car: 0 });
    expect(m.threat).toBe(1);
  });
  it('counts one shot for a goal straight from kickoff', () => {
    const m = kickoff(23);
    run(m, 5, {}, (e) => e.some((x) => x.type === 'goal'));
    expect(m.stats[0]).toMatchObject({ goals: 1, shots: 1 });
  });
  it('counts from the first touch in practice, where there is no kickoff', () => {
    const m = createMatch({ practice: true });
    m.ball.vel = v3(0, 0, 8);
    put(m, 0, v3(0, 0.29, -3), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, 23));
    const ev = run(m, 0.3, {}, (e) => e.some((x) => x.type === 'shot'));
    expect(ev.at(-1)).toMatchObject({ type: 'shot', car: 0 });
    expect(Math.hypot(m.ball.pos.x, m.ball.pos.z)).toBeLessThan(MATCH.kickoffRadius);
  });
});

describe('between plays', () => {
  it('fills the boost pads again at kickoff', () => {
    const m = playing();
    for (const p of m.pads) p.cooldown = 5;
    m.ball.pos = v3(0, 1, 48); m.ball.vel = v3(0, 0, 20);
    run(m, 10, {}, (e) => e.some((x) => x.type === 'kickoff'));
    expect(m.phase).toBe('countdown');
    expect(m.pads.every((p) => p.cooldown === 0)).toBe(true);
  });

  it('does not jump at the start for a button held through the countdown', () => {
    const m = createMatch();
    const ev = run(m, 4, { jump: true });
    expect(m.phase).toBe('play');
    expect(ev.some((e) => e.type === 'jump')).toBe(false);
    run(m, 0.1);
    expect(run(m, 0.1, { jump: true }).some((e) => e.type === 'jump')).toBe(true);
  });
});

describe('demolished cars', () => {
  it('collect no boost', () => {
    const m = playing();
    const pad = m.pads[0];
    const c = m.cars[0];
    put(m, 0, v3(pad.x, 0.29, pad.z), v3(0, 0, 1));
    c.boost = 0; c.demolished = true; c.respawn = 1;
    expect(run(m, 0.5).some((e) => e.type === 'pad')).toBe(false);
    expect(c.boost).toBe(0);
  });

  it('come back at a free spot', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const m = playing({ teamSize: 2, seed });
      // Everyone else waits at the spots of the blue team, except for one.
      SIZES.standard.respawns.slice(0, 3).forEach(([x, z], i) => put(m, i + 1, v3(x, 0.29, z), v3(0, 0, 1)));
      m.cars[0].demolished = true; m.cars[0].respawn = 0.01;
      const back = run(m, 0.05).find((e) => e.type === 'respawn')!;
      for (const c of m.cars.slice(1)) expect(Math.hypot(c.pos.x - back.pos.x, c.pos.z - back.pos.z), `seed ${seed}`).toBeGreaterThan(2.5);
    }
  });
});
