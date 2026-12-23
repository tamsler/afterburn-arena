import { describe, expect, it } from 'vitest';
import { Training } from '../src/practice/training';
import { PACKS, type PackId } from '../src/practice/shots';
import { blendFrames, takeFrame } from '../src/replay/frame';
import { FIELDS, surface } from '../src/sim/arena';
import { ballInGoal } from '../src/sim/ball';
import { BALL, TICK_RATE } from '../src/sim/constants';
import { dist, v3 } from '../src/sim/math';
import { createMatch, stepMatch } from '../src/sim/match';
import { createPads } from '../src/sim/pads';
import { SIZES, type SizeId } from '../src/sim/sizes';
import { playing, put, run } from './helpers';

const IDS = Object.keys(SIZES) as SizeId[];

describe.each(IDS)('an arena of size %s', (size) => {
  const field = FIELDS[size];
  const { halfWidth: W, halfLength: L } = SIZES[size];
  const room = (p: { x: number; y: number; z: number }) => field.sample(p.x, p.y, p.z, surface()).d;

  it('is as large as the table says', () => {
    expect(room(v3(W - 1, 10, 0))).toBeCloseTo(1, 5);
    expect(room(v3(20, 10, L - 1))).toBeCloseTo(1, 5);
    const xs = field.outlinePoints(1).map((p) => p.x), zs = field.outlinePoints(1).map((p) => p.z);
    expect([Math.max(...xs), Math.min(...xs), Math.max(...zs), Math.min(...zs)].map((n) => +n.toFixed(6))).toEqual([W, -W, L, -L]);
  });

  it('keeps the ball inside, however hard it is hit, and lets it reach every wall', () => {
    let r = 5;
    const far = { x: 0, z: 0 };
    const next = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 60; n++) {
      const m = playing({ size, practice: true });
      m.ball.pos = v3((next() - 0.5) * 1.6 * W, 1 + next() * 17, (next() - 0.5) * 1.6 * L);
      if (room(m.ball.pos) < BALL.radius) continue;
      m.ball.vel = v3((next() - 0.5) * 110, (next() - 0.5) * 60, (next() - 0.5) * 110);
      run(m, 3, {}, () => {
        expect(room(m.ball.pos), `ball ${n}`).toBeGreaterThan(BALL.radius - 0.25);
        if (Math.abs(m.ball.pos.x) > 9) far.z = Math.max(far.z, Math.abs(m.ball.pos.z));
        far.x = Math.max(far.x, Math.abs(m.ball.pos.x));
        return ballInGoal(m.ball, field) !== null;
      });
    }
    // A smaller arena would stop it sooner.
    expect(far.x).toBeGreaterThan(W - BALL.radius - 0.5);
    expect(far.z).toBeGreaterThan(L - BALL.radius - 0.5);
  });

  it('keeps cars inside that drive and boost into every wall, and lets them reach it', () => {
    const far = { x: 0, z: 0 };
    for (let a = 0; a < 16; a++) {
      const m = playing({ size, practice: true, unlimitedBoost: true });
      const way = (a / 16) * 2 * Math.PI + 0.1;
      put(m, 0, v3(0, 0.29, 0), v3(Math.sin(way), 0, Math.cos(way)));
      run(m, 8, { throttle: 1, boost: true }, () => {
        const { pos } = m.cars[0];
        expect(room(pos), `way ${a}`).toBeGreaterThan(-0.05);
        if (Math.abs(pos.x) > 9) far.z = Math.max(far.z, Math.abs(pos.z));
        far.x = Math.max(far.x, Math.abs(pos.x));
      });
    }
    expect(far.x).toBeGreaterThan(W - 1);
    expect(far.z).toBeGreaterThan(L - 1);
  });

  it('is noted in every frame, which cameras, sound and replays go by', () => {
    const m = createMatch({ size });
    const [a, b] = [takeFrame(m, 0), takeFrame(m, 1)];
    expect([a.size, blendFrames(a, b, 0.5).size]).toEqual([size, size]);
  });

  it('counts a goal behind its own goal line', () => {
    const ball = { ...createMatch({ size }).ball };
    for (const [z, goal] of [[L + BALL.radius - 0.01, null], [L + BALL.radius + 0.01, 1], [-L - BALL.radius - 0.01, 0]] as const) {
      expect(ballInGoal({ ...ball, pos: v3(0, 1, z) }, field), String(z)).toBe(goal);
    }
  });

  it('has boost pads on flat ground, the same for both teams', () => {
    const pads = createPads(size);
    const places = new Set(pads.map((p) => `${p.x + 0},${p.z + 0},${p.large}`));
    expect(places.size).toBe(pads.length);
    for (const p of pads) {
      expect(places.has(`${-p.x + 0},${-p.z + 0},${p.large}`), `${p.x},${p.z}`).toBe(true);
      // Half a car's width from where the curve of the wall begins.
      expect(field.sample(p.x, 0, p.z, surface()).ny).toBeGreaterThan(0.999);
      expect(room(v3(p.x, 2, p.z)), `${p.x},${p.z}`).toBeGreaterThan(1.9);
      // The menu shows the car here.
      expect(Math.hypot(p.x - 5, p.z + 14), `${p.x},${p.z}`).toBeGreaterThan(3);
    }
  });

  it('has boost pads about as far from each other as in the standard size', () => {
    const spread = (id: SizeId) => {
      const pads = createPads(id);
      const near = pads.map((p) => Math.min(...pads.filter((q) => q !== p).map((q) => Math.hypot(p.x - q.x, p.z - q.z))));
      const to: number[] = [];
      for (let x = -SIZES[id].halfWidth + 3; x <= SIZES[id].halfWidth - 3; x++) for (let z = -SIZES[id].halfLength + 3; z <= SIZES[id].halfLength - 3; z++) {
        if (FIELDS[id].sample(x, 2, z, surface()).d > 1.9) to.push(Math.min(...pads.map((p) => Math.hypot(p.x - x, p.z - z))));
      }
      return { gap: near.reduce((a, b) => a + b) / near.length, way: to.reduce((a, b) => a + b) / to.length, worst: Math.max(...to) };
    };
    const [s, here] = [spread('standard'), spread(size)];
    expect(here.gap / s.gap).toBeGreaterThan(0.9);
    expect(here.gap / s.gap).toBeLessThan(1.1);
    expect(here.way / s.way).toBeLessThan(1.1);
    expect(here.worst / s.worst).toBeLessThan(1.15);
  });

  it('starts a kickoff at the same distances from the ball', () => {
    for (let seed = 1; seed < 8; seed++) {
      const at = (id: SizeId) => { const m = createMatch({ teamSize: 2, seed, size: id }); return m.cars.map((c) => dist(c.pos, m.ball.pos)); };
      expect(at(size)).toEqual(at('standard'));
    }
  });

  it('brings a demolished car back inside, at the usual distance from its goal', () => {
    SIZES[size].respawns.forEach(([x, z], i) => {
      expect(room(v3(x, 2, z))).toBeGreaterThan(1.9);
      expect([x, L + z]).toEqual([SIZES.standard.respawns[i][0], SIZES.standard.halfLength + SIZES.standard.respawns[i][1]]);
    });
    const m = playing({ size, teamSize: 2 });
    m.cars[0].demolished = true; m.cars[0].respawn = 1 / TICK_RATE;
    run(m, 0.1);
    expect(m.cars[0].demolished).toBe(false);
    expect(SIZES[size].respawns.some(([x, z]) => Math.hypot(m.cars[0].pos.x - x, m.cars[0].pos.z - z) < 0.5)).toBe(true);
  });

  it('treats a shot from the same distance the same way', () => {
    const shot = (id: SizeId) => {
      const m = playing({ size: id });
      const end = SIZES[id].halfLength;
      m.ball.pos = v3(3, 1, end - 20); m.ball.vel = v3(1, 5, 25);
      let t = 0;
      while (!stepMatch(m, []).some((e) => e.type === 'goal') && t++ < 600);
      return [t, m.ball.pos.x, m.ball.pos.y, m.ball.pos.z - end].map((n) => +n.toFixed(4));
    };
    expect(shot(size)[0]).toBeLessThan(600);
    expect(shot(size)).toEqual(shot('standard'));
  });
});

it('training is always in the standard size', () => {
  for (const id of Object.keys(PACKS) as PackId[]) expect(new Training(id).match.config.size).toBe('standard');
});
