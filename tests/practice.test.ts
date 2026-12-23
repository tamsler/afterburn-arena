import { describe, expect, it } from 'vitest';
import { Bots } from '../src/bots/bots';
import { ballAhead, FreePlay } from '../src/practice/free';
import type { AnyEvent, Practice } from '../src/practice/practice';
import { Training } from '../src/practice/training';
import { FIELDS, surface } from '../src/sim/arena';
import { ballInGoal } from '../src/sim/ball';
import { ARENA, BALL, TICK_RATE } from '../src/sim/constants';
import { dist, len, qLook, v3 } from '../src/sim/math';
import { stepMatch } from '../src/sim/match';
import { nextRandom } from '../src/sim/rng';
import { neutralInput, type ControlInput } from '../src/sim/types';
import { input, playing } from './helpers';

/** Step for some seconds, or until `stop` returns true. */
function go(p: Practice, seconds: number, control: Partial<ControlInput> = {}, stop?: (e: AnyEvent[]) => boolean): AnyEvent[] {
  const all: AnyEvent[] = [];
  for (let i = 0; i < Math.round(seconds * TICK_RATE); i++) {
    const e = p.step(input(control));
    all.push(...e);
    if (stop?.(e)) break;
  }
  return all;
}
const types = (e: AnyEvent[]) => e.map((x) => x.type);
const has = (type: AnyEvent['type']) => (e: AnyEvent[]) => types(e).includes(type);
const room = (p: { x: number; y: number; z: number }) => FIELDS.standard.sample(p.x, p.y, p.z, surface()).d;

describe('free play', () => {
  it('starts at once with one car, and nothing ever ends it', () => {
    const f = new FreePlay(true, 'standard');
    expect(f.match.cars).toHaveLength(1);
    expect(f.match.ball.pos).toMatchObject({ x: 0, z: 0 });
    const clock = f.match.clock;
    go(f, 0.5, { throttle: 1 });
    expect(len(f.match.cars[0].vel)).toBeGreaterThan(3);
    const events = go(f, 400);
    expect(f.match.clock).toBe(clock);
    expect(f.match.phase).toBe('play');
    for (const t of ['kickoff', 'count', 'over', 'overtime', 'replay']) expect(types(events)).not.toContain(t);
  });

  it('handles car and ball exactly like a match', () => {
    const f = new FreePlay(false, 'standard');
    const m = playing();
    const c = f.match.cars[0];
    m.cars[0] = { ...structuredClone(c) };
    m.ball = structuredClone(f.match.ball);
    let steps = 0;
    // Up to the goal, whose explosion throws the car only in a match.
    for (; steps < 480 && m.phase === 'play'; steps++) {
      expect(c.pos).toEqual(m.cars[0].pos);
      expect(f.match.ball.pos).toEqual(m.ball.pos);
      const held = input({ throttle: 1, boost: steps > 60, steer: steps > 300 ? 0.3 : 0 });
      f.step(held);
      stepMatch(m, [held]);
    }
    expect(steps).toBeGreaterThan(300);
    expect(f.match.lastTouchTeam).toBe(0);
  });

  it.each([1, -1])('celebrates a goal at end %i, then returns the ball and leaves the car alone', (end) => {
    const f = new FreePlay(true, 'standard');
    const c = f.match.cars[0];
    Object.assign(c.pos, { x: 0, z: end * 42 });
    f.match.ball.pos = v3(0, 1, end * 51);
    f.match.ball.vel = v3(0, 0, end * 20);
    const before = { ...c.pos };
    const events = go(f, 1.4, {}, has('ball'));
    expect(types(events)).toContain('goal');
    expect(types(events)).toContain('ball');
    expect(f.match.ball).toMatchObject({ active: true, pos: { x: 0, z: 0 } });
    expect(dist(c.pos, before)).toBeLessThan(0.1);
    expect(len(c.vel)).toBeLessThan(0.1);
    expect(f.match.phase).toBe('play');
  });

  it('drops the ball from above when the car is parked at the center', () => {
    const f = new FreePlay(true, 'standard');
    Object.assign(f.match.cars[0].pos, { x: 0, z: 0 });
    f.match.ball.pos = v3(0, 1, 52);
    go(f, 2, {}, has('ball'));
    expect(f.match.ball.pos.y).toBeGreaterThan(3);
  });

  it('resets at any moment, also during a celebration', () => {
    const f = new FreePlay(false, 'standard');
    go(f, 2, { throttle: 1, boost: true, steer: 1 });
    f.match.ball.pos = v3(0, 1, 53);
    go(f, 0.1, { throttle: 1 });
    expect(f.match.phase).toBe('goal');
    expect(types(f.primary())).toEqual(['reset']);
    expect(f.match.phase).toBe('play');
    expect(f.match.ball).toMatchObject({ active: true, pos: { x: 0, z: 0 }, vel: v3() });
    expect(f.match.cars[0]).toMatchObject({ boost: 100, vel: v3() });
    expect(f.match.cars[0].pos.z).toBeLessThan(-10);
    expect(types(go(f, 2))).not.toContain('ball');
  });

  it('brings the ball ahead of a driving car, moving with it', () => {
    const f = new FreePlay(true, 'standard');
    go(f, 1, { throttle: 1 });
    const c = f.match.cars[0];
    expect(types(f.secondary())).toEqual(['ball']);
    const { pos, vel } = f.match.ball;
    expect(pos.z - c.pos.z).toBeCloseTo(5, 0);
    expect(vel.z).toBeCloseTo(c.vel.z);
    expect(types(go(f, 3, { throttle: 1, boost: true }, has('hit')))).toContain('hit');
  });

  it('always finds a place for the ball inside the arena and clear of the car', () => {
    const f = new FreePlay(true, 'standard');
    const c = f.match.cars[0];
    const rng = { rng: 4 };
    const r = (lo: number, hi: number) => lo + nextRandom(rng) * (hi - lo);
    let tried = 0;
    while (tried < 3000) {
      const inGoal = tried % 5 === 0;
      c.pos = inGoal ? v3(r(-8, 8), r(0.3, 5), (r(0, 1) < 0.5 ? 1 : -1) * r(50, 58)) : v3(r(-39.7, 39.7), r(0.3, 19.6), r(-50.7, 50.7));
      if (room(c.pos) < 0.3) continue;
      tried++;
      const a = r(0, 2 * Math.PI);
      c.rot = qLook(v3(Math.sin(a), r(-1.2, 1.2), Math.cos(a)), v3(0, 1, 0));
      c.grounded = r(0, 1) < 0.5;
      const p = ballAhead(c, FIELDS.standard);
      const where = JSON.stringify([c.pos, p]);
      expect(room(p), where).toBeGreaterThan(BALL.radius - 0.01);
      expect(dist(p, c.pos), where).toBeGreaterThan(1.8);
      expect(ballInGoal({ ...f.match.ball, pos: p }, FIELDS.standard), where).toBeNull();
      expect(Math.abs(p.y), where).toBeLessThan(ARENA.height);
    }
  });

  it('keeps the tank full or drains it, and can switch', () => {
    const f = new FreePlay(true, 'standard');
    const pads = go(f, 3, { boost: true });
    expect(f.match.cars[0]).toMatchObject({ boost: 100, boosting: true });
    expect(types(pads)).not.toContain('pad'); // a full tank leaves pads alone
    f.setUnlimited(false);
    f.primary();
    go(f, 1, { boost: true });
    expect(f.match.cars[0].boost).toBeLessThan(80);
    const c = f.match.cars[0];
    const pad = f.match.pads.find((p) => p.large)!;
    Object.assign(c.pos, { x: pad.x, y: 0.3, z: pad.z });
    expect(types(go(f, 0.1))).toContain('pad');
    expect(c.boost).toBe(100);
  });
});

describe('a try', () => {
  /** Begin a try and stop there. */
  const begin = (t: Training) => { go(t, 0.6); t.step(input({ throttle: 1 })); expect(t.state).toBe('running'); };
  const putIn = (t: Training, end: 1 | -1) => { t.match.ball.pos = v3(0, 1, end * 53); return go(t, 0.05); };

  it('waits, however long, until the player moves', () => {
    const t = new Training('saves');
    const ball = { ...t.match.ball.pos };
    const car = { ...t.match.cars[0].pos };
    expect(go(t, 30)).toEqual([]);
    expect(t).toMatchObject({ state: 'waiting', time: t.shot.limit });
    expect(t.match.ball.pos).toEqual(ball);
    expect(t.match.cars[0].pos).toEqual(car);
    t.step(input({ steer: 0.5 }));
    expect(t.state).toBe('running');
    expect(t.match.ball.pos).not.toEqual(ball);
  });

  it('gives half a second before a control that is still held starts it', () => {
    const t = new Training('shooting');
    go(t, 0.45, { throttle: 1, jump: true });
    expect(t.state).toBe('waiting');
    const events = go(t, 0.2, { throttle: 1, jump: true });
    expect(t.state).toBe('running');
    expect(types(events)).not.toContain('jump');
    // A new press does jump, also as the very first control.
    const u = new Training('shooting');
    go(u, 1);
    expect(types(go(u, 0.05, { jump: true }))).toContain('jump');
  });

  it('gives the same result for the same controls', () => {
    const t = new Training('shooting');
    const end = () => {
      go(t, 0.6);
      go(t, 2.5, { throttle: 1, boost: true, steer: 0.05 });
      return structuredClone({ ball: t.match.ball, car: t.match.cars[0], pads: t.match.pads, rng: t.match.rng });
    };
    const first = end();
    t.primary();
    expect(end()).toEqual(first);
  });

  it('is made by a goal at the right end and missed by one at the other', () => {
    for (const id of ['shooting', 'aerials', 'saves'] as const) for (const at of [1, -1] as const) {
      const t = new Training(id);
      begin(t);
      expect(types(putIn(t, at)), `${id} ${at}`).toContain(at === 1 ? 'made' : 'missed');
    }
  });

  it('runs on past the time limit until the ball comes down', () => {
    const t = new Training('shooting');
    begin(t);
    t.match.lastTouchTeam = 0;
    t.match.ball.pos = v3(0, 12, 0);
    t.match.ball.vel = v3();
    t.time = 0.1;
    expect(types(go(t, 1))).not.toContain('missed');
    expect(t.state).toBe('running');
    expect(t.time).toBeLessThan(0);
    expect(types(go(t, 2, {}, has('missed')))).toContain('missed');
  });

  it('ends when the ball comes to rest on the curve below a wall', () => {
    const t = new Training('shooting');
    begin(t);
    t.time = 0.5;
    t.match.ball.pos = v3(37.6, 1.3, 0);
    t.match.ball.vel = v3();
    expect(types(go(t, 10, {}, has('missed')))).toContain('missed');
    expect(t.match.ball.pos.y).toBeGreaterThan(BALL.radius + 0.05);
  });

  it('does not count a save while the ball is still creeping in', () => {
    const t = new Training('saves');
    begin(t);
    t.match.lastTouchTeam = 0;
    t.match.ball.pos = v3(0, BALL.radius, -34);
    t.match.ball.vel = v3(0, 0, -5);
    Object.assign(t.match.cars[0].pos, { x: 20 });
    const events = go(t, 12, {}, (e) => has('made')(e) || has('missed')(e));
    expect(types(events)).toContain('missed');
  });

  it('counts a save once time is up and the ball no longer heads for the goal', () => {
    const t = new Training('saves');
    begin(t);
    t.time = 0.05;
    go(t, 0.5);
    expect(t.state).toBe('running');
    t.match.ball.vel = v3(0, 0, 12);
    expect(types(go(t, 0.2))).toContain('made');
  });

  it('misses an aerial when the ball comes down untouched', () => {
    const t = new Training('aerials');
    begin(t);
    const events = go(t, 6, {}, has('missed'));
    expect(types(events)).toContain('missed');
    expect(t.time).toBeGreaterThan(2);
  });

  it('counts a save early, once the ball is safely away', () => {
    const t = new Training('saves');
    begin(t);
    t.match.lastTouchTeam = 0;
    t.match.ball.vel = v3(3, 0, 15);
    expect(types(go(t, 0.8))).not.toContain('made');
    expect(types(go(t, 0.5))).toContain('made');
    expect(t.time).toBeGreaterThan(3);
  });

  it('leaves a save open while the ball is still on its way when time is up', () => {
    const t = new Training('saves');
    begin(t);
    t.time = 0.05;
    const events = go(t, 6, {}, (e) => has('missed')(e) || has('made')(e));
    expect(t.time).toBeLessThan(-0.3);
    expect(types(events)).toContain('goal');
    expect(types(events)).toContain('missed');
  });

  it('ignores a goal after the result', () => {
    const t = new Training('shooting');
    begin(t);
    t.time = 0;
    t.match.ball.pos = v3(0, BALL.radius, 40);
    expect(types(go(t, 0.1))).toContain('missed');
    t.match.ball.pos = v3(0, 1, 53);
    expect(types(go(t, 0.5))).not.toContain('goal');
    expect(t.score).toBe(0);
  });

  it('reports a real save as a save', () => {
    const t = new Training('saves');
    const bots = new Bots([{ id: 0, difficulty: 'ace' }], 1);
    const inputs = [neutralInput()];
    const seen: string[] = [];
    for (let i = 0; i < 120 * 10 && !seen.includes('made'); i++) { bots.update(t.match, inputs); seen.push(...types(t.step(inputs[0]))); }
    expect(seen).toContain('save');
  });
});

describe('a pack', () => {
  const start = (t: Training) => { go(t, 0.6); t.step(input({ throttle: 1 })); };
  const make = (t: Training) => { start(t); t.match.ball.pos = v3(0, 1, 53); go(t, 0.05); };
  const miss = (t: Training) => { start(t); t.match.ball.pos = v3(0, 1, -53); go(t, 0.05); };

  it('goes on after a made shot, repeats a missed one, and counts first tries only', () => {
    const t = new Training('shooting');
    make(t);
    expect(t).toMatchObject({ state: 'showing', index: 0, score: 1 });
    expect(types(go(t, 1.3))).toContain('reset');
    expect(t).toMatchObject({ state: 'waiting', index: 1 });
    miss(t);
    go(t, 1.3);
    expect(t).toMatchObject({ state: 'waiting', index: 1, score: 1 });
    make(t);
    go(t, 1.3);
    expect(t).toMatchObject({ index: 2, score: 1 });
    expect(t.results.slice(0, 2)).toEqual([true, false]);
  });

  it('uses up a try when it is restarted after it began, not before', () => {
    const t = new Training('shooting');
    go(t, 1);
    t.primary();
    make(t);
    expect(t.score).toBe(1);
    t.secondary();
    start(t);
    t.primary();
    expect(t.state).toBe('waiting');
    make(t);
    expect(t).toMatchObject({ index: 1, score: 1 });
  });

  it('skips, also while a result is shown, and finishes after the last shot', () => {
    const t = new Training('saves');
    make(t);
    expect(types(t.secondary())).toEqual(['reset']);
    expect(t).toMatchObject({ index: 1, score: 1 });
    for (let i = 1; i < 7; i++) t.secondary();
    expect(t.state).toBe('waiting');
    expect(types(t.secondary())).toEqual(['finished']);
    expect(t).toMatchObject({ state: 'finished', score: 1, results: [true, false, false, false, false, false, false, false] });
    expect([t.primary(), t.secondary(), t.step(input({ throttle: 1 }))]).toEqual([[], [], []]);
  });
});
