import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ORIGINAL } from '../src/looks';
import { MAX_GLOWS, type ArenaView } from '../src/render/arena';
import { CarView } from '../src/render/car';
import { contacts, Ground, type Contact } from '../src/render/ground';
import { ParticleBuffer } from '../src/render/particles';
import { takeFrame, type Frame } from '../src/replay/frame';
import { qLook, v3 } from '../src/sim/math';
import type { ControlInput } from '../src/sim/types';
import { playing, put, run } from './helpers';

afterEach(() => { vi.restoreAllMocks(); });

const glows = {
  uGlowPos: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Vector4(0, -100, 0, 1)) },
  uGlowColor: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Color(0, 0, 0)) },
};
const arena = { glows, shared: { uShade: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) } } } as unknown as ArenaView;
const LIMITS = { marks: 4000, dust: 600, clods: 1600, rate: 1 };

type Plan = [seconds: number, input: Partial<ControlInput>][];

/** Drive the plan, and give a frame at each of `fps` moments per second. */
function drive(plan: Plan, fps = 60): Frame[] {
  const m = playing();
  put(m, 0, v3(0, 0.36, -44), v3(0, 0, 1));
  run(m, 0.6);
  const frames: Frame[] = [];
  let tick = 0;
  for (const [seconds, input] of plan) run(m, seconds, input, () => { if (tick++ % (120 / fps) === 0) frames.push(takeFrame(m, tick / 120)); });
  return frames;
}

/** Draw the first car of each frame, and give what its wheels do. */
function watch(frames: Frame[], ground?: Ground, fps = 60): (Contact | null)[][] {
  const car = new CarView(0, ORIGINAL);
  return frames.map((f) => {
    const c = f.cars[0];
    car.update(c, 1 / fps, f.time);
    ground?.begin(f.time, f.ball.pos);
    ground?.drive(0, c, ...car.wheelSpeeds, 60 / fps);
    return contacts(c, ...car.wheelSpeeds);
  });
}

/** How hard the front and rear wheels tear the ground at most. */
const hardest = (seen: (Contact | null)[][]) => [0, 2].map((i) => Math.max(...seen.flatMap((w) => [w[i]?.tear ?? 0, w[i + 1]?.tear ?? 0])));

const GO = { throttle: 1 };
const SLIDE: Plan = [[2, GO], [1.5, { throttle: 1, steer: 1, slide: true }]];
/** The part of a drive after the first seconds, when the start no longer matters. */
const after = (plan: Plan) => drive(plan).slice(plan[0][0] * 60);

/** Pieces of mark on the floor, oldest first. */
const pieces = (g: Ground) => {
  const { data, filled } = g.marks as unknown as { data: { array: Float32Array }; filled: number };
  return Array.from({ length: filled }, (_, i) => {
    const [ax, az, , , bx, bz, , , , , , tear, made] = data.array.slice(i * 16, i * 16 + 16);
    return { ax, az, bx, bz, tear, made };
  });
};

describe('slip', () => {
  it('is none in gentle driving', () => {
    expect(hardest(watch(after([[3, GO], [2, GO]])))).toEqual([0, 0]);
    expect(hardest(watch(after([[3, { throttle: 1, boost: true }], [2, { throttle: 1, boost: true }]])))).toEqual([0, 0]);
    expect(hardest(watch(after([[2, GO], [1, {}]])))).toEqual([0, 0]);
    expect(hardest(watch(after([[2, GO], [1.5, { throttle: 1, steer: 0.5 }]])))).toEqual([0, 0]);
  });

  it('hardly tears the ground in a full turn without a slide', () => {
    const [front, rear] = hardest(watch(after([[2, GO], [1.5, { throttle: 1, steer: 1 }]])));
    expect(front).toBe(0);
    expect(rear).toBeLessThan(0.02);
  });

  it('is on all wheels in a powerslide, and more at the back', () => {
    const [front, rear] = hardest(watch(after(SLIDE)));
    expect(front).toBeGreaterThan(0.7);
    expect(rear).toBe(1);
  });

  it('is on the driven wheels in a hard start, until they grip', () => {
    const seen = watch(drive([[2, GO]]));
    const [front, rear] = hardest(seen);
    expect(front).toBe(0);
    expect(rear).toBeGreaterThan(0.1);
    expect(hardest(seen.slice(60))).toEqual([0, 0]);
  });

  it('is on all wheels in hard braking', () => {
    const [front, rear] = hardest(watch(after([[2, { throttle: 1, boost: true }], [0.4, { throttle: -1 }]])));
    expect(front).toBeGreaterThan(0.2);
    expect(rear).toBeGreaterThan(0.2);
  });

  it('is nowhere in the air, on a wall, or for a demolished car', () => {
    const frame = after(SLIDE)[40];
    const c = frame.cars[0];
    const touching = (change: object) => contacts({ ...c, ...change }, 30, 30).filter(Boolean).length;
    expect(touching({})).toBe(4);
    expect(touching({ grounded: false })).toBe(0);
    expect(touching({ demolished: true })).toBe(0);
    expect(touching({ rot: qLook(v3(0, 1, 0), v3(1, 0, 0)), up: v3(1, 0, 0) })).toBe(0);
    expect(touching({ pos: { ...c.pos, y: 1.5 } })).toBe(0);
  });
});

describe('marks', () => {
  it('follow each wheel without gaps', () => {
    const ground = new Ground(arena, LIMITS);
    const frames = drive(SLIDE);
    const paths = watch(frames, ground).slice(120);
    const laid = pieces(ground).filter((p) => p.made > 2.2);
    expect(laid.length).toBeGreaterThan(100);
    for (const p of laid) {
      const nearest = Math.min(...paths.flat().map((c) => (c ? Math.hypot(c.pos.x - p.bx, c.pos.z - p.bz) : 9)));
      expect(nearest).toBeLessThan(0.001);
    }
    // Every piece but the first of each wheel starts where another one ends.
    const loose = laid.filter((p) => p.made > 2.4 && !laid.some((q) => Math.hypot(q.bx - p.ax, q.bz - p.az) < 0.001));
    expect(loose).toEqual([]);
  });

  it('are the same at every frame rate', () => {
    const total = [30, 60, 120].map((fps) => {
      const ground = new Ground(arena, LIMITS);
      watch(drive(SLIDE, fps), ground, fps);
      const laid = pieces(ground);
      return { length: laid.reduce((sum, p) => sum + Math.hypot(p.bx - p.ax, p.bz - p.az) * p.tear, 0), count: laid.length };
    });
    for (const t of total) expect(Math.abs(t.length / total[1].length - 1)).toBeLessThan(0.08);
    expect(total[2].count).toBeLessThan(total[1].count * 1.7);
  });

  it('stop when the car leaves the ground, and start again where it lands', () => {
    const ground = new Ground(arena, LIMITS);
    const frames = after(SLIDE).slice(20, 80).map((f, i) => (i >= 20 && i < 40 ? { ...f, cars: f.cars.map((c) => ({ ...c, grounded: false })) } : f));
    watch(frames, ground);
    const gone = [frames[20].time, frames[39].time];
    const laid = pieces(ground);
    expect(laid.filter((p) => p.made >= gone[0] && p.made <= gone[1])).toEqual([]);
    expect(laid.some((p) => p.made < gone[0])).toBe(true);
    const later = laid.filter((p) => p.made > gone[1]);
    expect(later.length).toBeGreaterThan(4);
    for (const p of later) expect(Math.hypot(p.bx - p.ax, p.bz - p.az)).toBeLessThan(1);
  });

  it('replace the oldest piece when there are too many', () => {
    const ground = new Ground(arena, { ...LIMITS, marks: 60 });
    watch(drive(SLIDE), ground);
    const laid = pieces(ground);
    expect(laid.length).toBe(60);
    expect(Math.min(...laid.map((p) => p.made))).toBeGreaterThan(2.5);
  });

  it('appear in a replay when they were made, and only once', () => {
    const ground = new Ground(arena, LIMITS);
    const frames = drive(SLIDE);
    watch(frames, ground);
    const all = ground.marks.count;
    ground.settle();
    const replayed = frames.slice(130);
    const middle = replayed.findIndex((f) => f.time > 2.8);
    watch(replayed.slice(0, middle), ground);
    const seen = ground.marks.count;
    expect(seen).toBeGreaterThan(0);
    expect(seen).toBeLessThan(all);
    watch(replayed.slice(middle), ground);
    expect(ground.marks.count).toBe(all);
    expect(pieces(ground).length).toBe(all);
  });

  it('stay for the next kickoff, and are gone in a new match', () => {
    const ground = new Ground(arena, LIMITS);
    const frames = drive(SLIDE);
    watch(frames, ground);
    const all = ground.marks.count;
    ground.settle();
    expect(ground.marks.count).toBe(all);
    ground.marks.clear();
    expect(ground.marks.count).toBe(0);
    // The time of a new match starts at zero again.
    watch(frames, ground);
    expect(ground.marks.count).toBe(all);
  });
});

describe('debris', () => {
  type Thrown = { at: number[]; v: number[]; gravity: number };
  const thrown = (frames: Frame[], rate = 1) => {
    const ground = new Ground(arena, { ...LIMITS, rate });
    const made: Thrown[] = [];
    vi.spyOn(ParticleBuffer.prototype, 'emit').mockImplementation((x, y, z, vx, vy, vz, o) => { made.push({ at: [x, y, z], v: [vx, vy, vz], gravity: o.gravity ?? 0 }); });
    watch(frames, ground);
    vi.restoreAllMocks();
    return { dust: made.filter((p) => p.gravity < 1), clods: made.filter((p) => p.gravity > 1) };
  };
  const mean = (list: Thrown[], axis: number) => list.reduce((sum, p) => sum + p.v[axis], 0) / list.length;

  it('is none in gentle driving', () => {
    const { dust, clods } = thrown(after([[3, GO], [2, GO]]));
    expect([dust.length, clods.length]).toEqual([0, 0]);
  });

  it('flies out behind the wheels in a hard start, and up', () => {
    const { clods } = thrown(Array.from({ length: 12 }, () => drive([[0.8, GO]])).flat());
    expect(clods.length).toBeGreaterThan(20);
    // The car drives toward +Z.
    expect(mean(clods, 2)).toBeLessThan(-0.5);
    expect(Math.min(...clods.map((p) => p.v[1]))).toBeGreaterThan(0);
  });

  it('flies to the side toward which a car slides', () => {
    const start = drive([[0.1, {}]])[0];
    const sideways = (x: number) => Array.from({ length: 30 }, (_, i): Frame => ({ ...start, time: i / 60, cars: start.cars.map((c) => ({ ...c, vel: v3(x, 0, 0), sliding: true })) }));
    expect(mean(thrown(sideways(12)).clods, 0)).toBeGreaterThan(1);
    expect(mean(thrown(sideways(-12)).clods, 0)).toBeLessThan(-1);
  });

  it('starts at the wheels', () => {
    const frames = after(SLIDE);
    const { dust, clods } = thrown(frames);
    const cars = frames.map((f) => f.cars[0].pos);
    for (const p of [...dust, ...clods]) {
      expect(Math.min(...cars.map((c) => Math.hypot(c.x - p.at[0], c.z - p.at[2])))).toBeLessThan(0.9);
      expect(p.at[1]).toBeLessThan(0.1);
    }
  });

  it('is less at low quality', () => {
    const frames = after(SLIDE);
    const [high, low] = [thrown(frames, 1), thrown(frames, 0.35)];
    expect(low.clods.length).toBeGreaterThan(5);
    expect(low.clods.length).toBeLessThan(high.clods.length * 0.7);
  });
});
