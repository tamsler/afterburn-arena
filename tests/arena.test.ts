import { describe, expect, it } from 'vitest';
import { FIELDS, surface } from '../src/sim/arena';
import { ballInGoal, createBall, stepBall } from '../src/sim/ball';
import { ARENA, BALL, TICK_RATE } from '../src/sim/constants';
import { dot, len, norm, qAxisAngle, qInvRotate, qLook, qRotate, v3 } from '../src/sim/math';
import { nextRandom } from '../src/sim/rng';
import type { BallState } from '../src/sim/types';

const at = (x: number, y: number, z: number) => ({ ...FIELDS.standard.sample(x, y, z, surface()) });
const ballAt = (pos: [number, number, number], vel: [number, number, number]): BallState => ({
  ...createBall(), pos: v3(...pos), vel: v3(...vel),
});
const run = (b: BallState, seconds: number, each?: (b: BallState) => boolean | void) => {
  for (let i = 0; i < seconds * TICK_RATE; i++) { stepBall(b, FIELDS.standard); if (each?.(b)) return; }
};

describe('math', () => {
  it('rotates and un-rotates', () => {
    const q = qAxisAngle(norm(v3(1, 2, 3)), 1.1);
    const v = qInvRotate(q, qRotate(q, v3(4, -5, 6)));
    expect(v.x).toBeCloseTo(4); expect(v.y).toBeCloseTo(-5); expect(v.z).toBeCloseTo(6);
  });
  it('builds a look rotation in every direction', () => {
    const h = { rng: 5 };
    const r = () => nextRandom(h) * 2 - 1;
    for (let i = 0; i < 300; i++) {
      const f = norm(v3(r(), r(), r()));
      const q = qLook(f, v3(0, 1, 0));
      expect(dot(qRotate(q, v3(0, 0, 1)), f)).toBeCloseTo(1, 5);
      expect(qRotate(q, v3(0, 1, 0)).y).toBeGreaterThanOrEqual(-1e-6);
    }
  });
});

describe('arena surface', () => {
  it('measures floor, ceiling and walls', () => {
    expect(at(0, 3, 0)).toMatchObject({ d: 3, ny: 1 });
    expect(at(0, 18, 0)).toMatchObject({ d: 2, ny: -1 });
    expect(at(38, 10, 0)).toMatchObject({ d: 2, nx: -1 });
    expect(at(-38, 10, 0)).toMatchObject({ d: 2, nx: 1 });
    expect(at(20, 10, 49).d).toBeCloseTo(2);
  });

  it('is zero on the outline and has unit normals', () => {
    for (const p of FIELDS.standard.outlinePoints(1)) {
      if (Math.abs(p.z) > FIELDS.standard.halfLength - 0.01 && Math.abs(p.x) < ARENA.goalHalfWidth) continue;
      const s = at(p.x + p.nx * 0.001, 10, p.z + p.nz * 0.001);
      expect(s.d).toBeCloseTo(0.001, 4);
      expect(s.nx * p.nx + s.nz * p.nz).toBeGreaterThan(0.999);
    }
  });

  it('has no jumps in distance anywhere inside, including round the goal mouth', () => {
    const h = { rng: 11 };
    const step = 0.02;
    let worst = 0;
    for (let i = 0; i < 200_000; i++) {
      const goalArea = i % 2 === 0;
      const x = (nextRandom(h) * 2 - 1) * (goalArea ? 16 : 40);
      const y = nextRandom(h) * (goalArea ? 9 : 20);
      const z = goalArea ? 44 + nextRandom(h) * 15 : (nextRandom(h) * 2 - 1) * 51;
      const a = at(x, y, z);
      if (a.d < 0.05) continue;
      const dir = norm(v3(nextRandom(h) - 0.5, nextRandom(h) - 0.5, nextRandom(h) - 0.5));
      const b = at(x + dir.x * step, y + dir.y * step, z + dir.z * step);
      worst = Math.max(worst, Math.abs(a.d - b.d) / step);
    }
    // A true distance changes by at most 1 per meter moved. The tapered curve is allowed a bit more.
    expect(worst).toBeLessThan(2);
  });
});

describe('ball', () => {
  it('bounces lower each time and comes to rest', () => {
    const b = ballAt([0, 10, 0], [0, 0, 0]);
    const peaks: number[] = [];
    let prev = 0;
    run(b, 25, () => { if (prev > 0 && b.vel.y <= 0) peaks.push(b.pos.y); prev = b.vel.y; });
    expect(peaks.length).toBeGreaterThan(3);
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]).toBeLessThanOrEqual(peaks[i - 1] + 1e-6);
    expect(len(b.vel)).toBeLessThan(0.05);
    expect(b.pos.y).toBeCloseTo(BALL.radius, 2);
  });

  it('slows while rolling', () => {
    const b = ballAt([0, BALL.radius, 0], [0, 0, 10]);
    run(b, 2);
    expect(b.vel.z).toBeLessThan(9);
    expect(b.vel.z).toBeGreaterThan(4);
  });

  it('stays inside at top speed from any direction', () => {
    const h = { rng: 3 };
    for (let i = 0; i < 150; i++) {
      const dir = norm(v3(nextRandom(h) - 0.5, nextRandom(h) - 0.5, nextRandom(h) - 0.5));
      const b = ballAt([0, 8, 0], [dir.x * 60, dir.y * 60, dir.z * 60]);
      run(b, 5, () => {
        expect(at(b.pos.x, b.pos.y, b.pos.z).d).toBeGreaterThan(BALL.radius * 0.5);
        expect(len(b.vel)).toBeLessThanOrEqual(BALL.maxSpeed + 1e-6);
        return ballInGoal(b, FIELDS.standard) !== null;
      });
    }
  });

  it('rides up the curve onto the side wall', () => {
    const b = ballAt([25, BALL.radius, 0], [22, 0, 0]);
    let top = 0;
    run(b, 3, () => { top = Math.max(top, b.pos.y); });
    expect(top).toBeGreaterThan(5);
  });

  it('rolls flat into the goal across the whole mouth', () => {
    for (const x of [-7.9, -5, 0, 3, 7.9]) {
      const b = ballAt([x, BALL.radius, 42], [0, 0, 5]);
      let top = 0;
      let scored = false;
      run(b, 5, () => { top = Math.max(top, b.pos.y); scored = ballInGoal(b, FIELDS.standard) === 1; return scored; });
      expect(scored, `x=${x}`).toBe(true);
      expect(top, `x=${x}`).toBeLessThan(BALL.radius + 0.02);
    }
  });

  it('bounces back off posts and crossbar', () => {
    const post = ballAt([ARENA.goalHalfWidth, 3, 44], [0, 1, 25]);
    run(post, 0.6);
    expect(post.vel.z).toBeLessThan(0);
    const bar = ballAt([0, ARENA.goalHeight, 44], [0, 0.8, 25]);
    run(bar, 0.6);
    expect(bar.vel.z).toBeLessThan(0);
    // Catching the inside of the post deflects the ball sideways, into the goal.
    const inside = ballAt([ARENA.goalHalfWidth - 0.6, 2, 44], [0, 1, 25]);
    let scored = false;
    run(inside, 2, () => { scored = ballInGoal(inside, FIELDS.standard) === 1; return scored; });
    expect(scored).toBe(true);
  });

  it('counts a goal only when the whole ball is over the line', () => {
    const line = FIELDS.standard.halfLength;
    expect(ballInGoal(ballAt([0, 1, line], [0, 0, 0]), FIELDS.standard)).toBe(null);
    expect(ballInGoal(ballAt([0, 1, line + BALL.radius - 0.01], [0, 0, 0]), FIELDS.standard)).toBe(null);
    expect(ballInGoal(ballAt([0, 1, line + BALL.radius + 0.01], [0, 0, 0]), FIELDS.standard)).toBe(1);
    expect(ballInGoal(ballAt([0, 1, -line - BALL.radius - 0.01], [0, 0, 0]), FIELDS.standard)).toBe(0);
  });
});
