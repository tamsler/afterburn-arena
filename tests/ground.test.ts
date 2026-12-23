import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ORIGINAL } from '../src/looks';
import { MAX_GLOWS, type ArenaView } from '../src/render/arena';
import { CarView } from '../src/render/car';
import { EXPLODE, type BlastKit } from '../src/render/blasts';
import { Effects } from '../src/render/effects';
import { contacts, fitPatch, Ground, type Contact } from '../src/render/ground';
import { ParticleBuffer } from '../src/render/particles';
import { takeFrame, type Frame } from '../src/replay/frame';
import { qLook, v3 } from '../src/sim/math';
import { FIELDS } from '../src/sim/arena';
import { ARENA } from '../src/sim/constants';
import type { ControlInput, SimEvent } from '../src/sim/types';
import { playing, put, run } from './helpers';

afterEach(() => { vi.restoreAllMocks(); });

const glows = {
  uGlowPos: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Vector4(0, -100, 0, 1)) },
  uGlowColor: { value: Array.from({ length: MAX_GLOWS }, () => new THREE.Color(0, 0, 0)) },
};
const arena = { field: FIELDS.standard, glows, shared: { uShade: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) } } } as unknown as ArenaView;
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
    const [ax, az, nx, , bx, bz, , , , , , tear, made, , , kind] = data.array.slice(i * 16, i * 16 + 16);
    return { ax, az, bx, bz, tear, made, kind, half: Math.abs(nx) };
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

  it('do not join up across a kickoff or when a car is moved', () => {
    const [frames, moved] = [after(SLIDE).slice(20, 60), after(SLIDE).slice(60, 80)];
    const longest = (between: (g: Ground) => void, shift: number) => {
      const ground = new Ground(arena, LIMITS);
      watch(frames, ground);
      between(ground);
      watch(moved.map((f) => ({ ...f, cars: f.cars.map((c) => ({ ...c, pos: { ...c.pos, x: c.pos.x + shift } })) })), ground);
      return Math.max(...pieces(ground).map((p) => Math.hypot(p.bx - p.ax, p.bz - p.az)));
    };
    expect(longest((g) => g.settle(), 3)).toBeLessThan(1);
    expect(longest(() => {}, 15)).toBeLessThan(1);
  });

  it('are kept when the quality changes, the newest ones first', () => {
    const ground = new Ground(arena, { ...LIMITS, marks: 250 });
    const frames = drive([...SLIDE, [1, { throttle: 1, steer: -1, slide: true }]]);
    watch(frames, ground);
    const all = pieces(ground).sort((a, b) => a.made - b.made);
    expect(all.length).toBe(250);
    for (const marks of [60, 5000]) {
      const other = new Ground(arena, { ...LIMITS, marks });
      other.marks.adopt(ground.marks);
      expect(pieces(other).map((p) => p.made)).toEqual(all.slice(-marks).map((p) => p.made));
      watch(frames.slice(-30), other); // a replay still adds nothing
      expect(pieces(other).length).toBe(Math.min(250, marks));
      expect(other.marks.count).toBe(Math.min(250, marks));
    }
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

describe('strikes on the ground', () => {
  /** What the effects of an event do to the floor: dust, clods and scorched patches. */
  const effect = (e: (m: ReturnType<typeof playing>) => SimEvent, { rate = 1, y = 0.3 } = {}) => {
    const m = playing();
    put(m, 0, v3(3, y, -10), v3(0, 0, 1));
    m.cars[0].grounded = true;
    m.cars[0].wheels = [0.3, 0.3, 0.3, 0.3];
    const looks = m.cars.map(() => ORIGINAL);
    const cars = m.cars.map((c) => new CarView(c.team, ORIGINAL));
    const stub = { ...(arena as object), celebrate: vi.fn(), hit: vi.fn(), goals: { score: vi.fn(), calm: vi.fn(), loose: () => [] } } as unknown as ArenaView;
    const effects = new Effects(cars, m.cars.map((c) => c.team), looks, stub, 3000, { ...LIMITS, rate });
    const ground = (effects as unknown as { ground: Ground }).ground;
    const { dust, clods } = ground as unknown as { dust: ParticleBuffer; clods: ParticleBuffer };
    const made = { dust: 0, clods: 0 };
    vi.spyOn(dust, 'emit').mockImplementation(() => { made.dust++; });
    vi.spyOn(clods, 'emit').mockImplementation(() => { made.clods++; });
    ground.begin(1, m.ball.pos);
    for (let i = 0; i < 6; i++) effects.event(e(m), takeFrame(m, 1.1 + i / 100));
    return { ...made, patches: pieces(ground).filter((p) => p.kind === 2), ground };
  };
  const up = v3(0, 1, 0);
  const land = (strength: number, normal = up): (() => SimEvent) => () => ({ type: 'land', car: 0, strength, pos: v3(3, 0.3, -10), normal });
  const bounce = (strength: number, pos = v3(0, 0, 0), normal = up): (() => SimEvent) => () => ({ type: 'bounce', strength, pos, normal });

  it('throw up more the harder they are', () => {
    for (const [of, medium] of [[land, 8], [bounce, 15]] as const) {
      const [soft, firm, hard] = [effect(of(2)), effect(of(medium)), effect(of(26))];
      expect(soft.dust + soft.clods).toBe(0);
      expect(firm.dust).toBeGreaterThan(3);
      expect(hard.dust).toBeGreaterThan(firm.dust);
      expect(hard.clods).toBeGreaterThan(firm.clods);
      expect(effect(of(26), { rate: 0.35 }).dust).toBeLessThan(hard.dust * 0.6);
    }
  });

  it('do nothing on a wall or high up', () => {
    const wall = [land(15, v3(1, 0, 0)), bounce(25, v3(39, 8, 0), v3(-1, 0, 0)), bounce(25, v3(0, 20, 0), v3(0, -1, 0))];
    for (const e of wall) expect(effect(e)).toMatchObject({ dust: 0, clods: 0 });
    const dodge = (y: number) => effect(() => ({ type: 'dodge', car: 0, pos: v3(3, y, -10) }));
    expect(dodge(0.5).dust).toBeGreaterThan(10);
    expect(dodge(4)).toMatchObject({ dust: 0, clods: 0 });
  });

  it('leave a mark where a car lands hard while it rolls', () => {
    const frames = after([[2, GO], [0.5, GO]]);
    const laid = (speed: number) => {
      const ground = new Ground(arena, LIMITS);
      watch(frames.slice(0, 5), ground);
      ground.land(0, frames[5].cars[0], speed, frames[5].time);
      watch(frames.slice(5), ground);
      return pieces(ground);
    };
    expect(laid(1)).toEqual([]);
    const hard = laid(12);
    expect(hard.length).toBeGreaterThan(4);
    expect(Math.max(...hard.map((p) => p.made)) - frames[5].time).toBeLessThan(0.25);
  });

  it('scorch the floor after a demolition at the ground, and not one in the air', () => {
    const demo = (y: number) => effect(() => ({ type: 'demo', car: 0, by: 1, pos: v3(3, y, -10), vel: v3() }));
    const low = demo(0.3);
    expect(low.patches.length).toBe(6);
    expect(low.patches[0]).toMatchObject({ ax: 3, bx: 3 });
    expect(low.clods).toBeGreaterThan(100);
    expect(demo(6)).toMatchObject({ dust: 0, clods: 0, patches: [] });
    const curve = effect(() => ({ type: 'demo', car: 0, by: 1, pos: v3(38.8, 1.55, 0), vel: v3() }));
    expect(curve).toMatchObject({ dust: 0, clods: 0, patches: [] });
  });

  it('are heard as falling soil wherever they scorch the floor, also in a replay', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const m = playing();
    const frame = takeFrame(m, 1);
    const cars = m.cars.map((c) => new CarView(c.team, ORIGINAL));
    const effects = new Effects(cars, m.cars.map((c) => c.team), cars.map(() => ORIGINAL), { ...arena, celebrate() {}, goals: { score: vi.fn(), calm: vi.fn(), loose: () => [] } } as unknown as ArenaView, 500, LIMITS);
    const demo = (y: number, time = 1) => effects.event({ type: 'demo', car: 0, by: 1, pos: v3(3, y, -10), vel: v3() }, { ...frame, time }).soil;
    expect(demo(0.3)).toBeGreaterThan(0.9);
    expect(demo(1.8)).toBeLessThan(demo(0.3));
    expect(demo(6)).toBe(0);
    expect(demo(0.3, 0.5)).toBeGreaterThan(0.9); // time turned back
    const goal = (z: number) => effects.event({ type: 'goal', info: { team: 0, scorer: 0, ownGoal: false, speed: 20 }, pos: v3(0, 0.93, z) }, frame).soil;
    expect(goal(FIELDS.standard.halfLength + 1.2)).toBeGreaterThan(0.5);
    expect(effects.event({ type: 'hit', car: 0, pos: v3(), normal: v3(0, 1, 0), strength: 30 } as SimEvent, frame).soil).toBe(0);
  });

  it('scorch the floor once, however often a replay shows it', () => {
    const ground = new Ground(arena, LIMITS);
    ground.begin(5, v3());
    ground.explode(v3(0, 0.3, 0), 3, 5.01);
    ground.begin(6, v3());
    ground.settle();
    ground.begin(4.9, v3());
    expect(ground.marks.count).toBe(0);
    ground.begin(5.02, v3());
    ground.explode(v3(0, 0.3, 0), 3, 5.02);
    expect(pieces(ground).length).toBe(1);
    expect(ground.marks.count).toBe(1);
  });

  it('scorch the field in front of the goal in every style, and only on flat ground', () => {
    for (const side of [-1, 1]) for (const x of [-8.2, 0, 8.2]) for (const [style, explode] of Object.entries(EXPLODE)) {
      const found: number[] = [];
      const kit = new Proxy({}, { get: (_, k) => (k === 'field' ? () => FIELDS.standard : k === 'scorch' ? (p: { x: number; y: number; z: number }, r: number) => {
        expect(Math.abs(p.z), style).toBeLessThan(FIELDS.standard.halfLength - 1);
        expect(p.y).toBeLessThan(1);
        found.push(fitPatch(p.x, p.z, r, FIELDS.standard));
      } : () => {}) }) as BlastKit;
      explode(kit, v3(x, 0.93, side * (FIELDS.standard.halfLength + 1.2)), new THREE.Color());
      expect(found.length, style).toBe(1);
      expect(found[0], `${style} at ${x}`).toBeGreaterThan(1.5);
    }
  });

  it('fit a patch between the walls', () => {
    expect(fitPatch(0, 0, 5, FIELDS.standard)).toBe(5);
    expect(fitPatch(FIELDS.standard.halfWidth - 1, 0, 5, FIELDS.standard)).toBe(0);
    const near = fitPatch(FIELDS.standard.halfWidth - ARENA.curve - 2, 0, 5, FIELDS.standard);
    expect(near).toBeGreaterThan(1);
    expect(near).toBeLessThan(2.1);
  });

  it('are heard in proportion to how hard the tires tear, and not at all without marks', () => {
    const heard = (frames: Frame[], ground = new Ground(arena, LIMITS)) => {
      const car = new CarView(0, ORIGINAL);
      return frames.map((f) => {
        car.update(f.cars[0], 1 / 60, f.time);
        ground.begin(f.time, f.ball.pos);
        const before = ground.marks.count;
        ground.drive(0, f.cars[0], ...car.wheelSpeeds, 1);
        return { tear: ground.soil[0].tear, marked: ground.marks.count > before };
      });
    };
    expect(Math.max(...heard(after([[3, GO], [2, { throttle: 0.4, steer: 0.3 }]])).map((h) => h.tear))).toBeLessThan(0.05);
    const ground = new Ground(arena, LIMITS);
    const frames = after(SLIDE);
    const slide = heard(frames, ground);
    expect(Math.max(...slide.map((h) => h.tear))).toBeGreaterThan(0.5);
    expect(slide.some((h) => h.marked)).toBe(true);
    // A replay adds no marks, but sounds the same.
    ground.settle();
    expect(ground.soil.length).toBe(0);
    const again = heard(frames, ground);
    expect(again.some((h) => h.marked)).toBe(false);
    again.forEach((h, i) => { expect(h.tear).toBeCloseTo(slide[i].tear, 5); });
    // Nor does the sound depend on the graphics.
    heard(frames, new Ground(arena, { marks: 50, dust: 10, clods: 10, rate: 0 })).forEach((h, i) => { expect(h.tear).toBeCloseTo(slide[i].tear, 5); });
  });

  it('are not heard to tear where a car was just put, even while time stands still', () => {
    const at = (speed: number, z: number) => {
      const m = playing();
      put(m, 0, v3(0, 0.3, z), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, speed));
      Object.assign(m.cars[0], { grounded: true, wheels: [0.25, 0.25, 0.25, 0.25] });
      return takeFrame(m, 1);
    };
    const tear = (car: CarView, f: Frame, dt: number) => {
      const ground = new Ground(arena, LIMITS);
      car.update(f.cars[0], dt, f.time);
      ground.begin(f.time, f.ball.pos);
      ground.drive(0, f.cars[0], ...car.wheelSpeeds, 0);
      return ground.soil[0].tear;
    };
    // A car that was rebuilt while the game is paused, and one that a replay takes back to an earlier place.
    expect(tear(new CarView(0, ORIGINAL), at(20, 0), 0)).toBe(0);
    const car = new CarView(0, ORIGINAL);
    expect(tear(car, at(20, 0), 1 / 60)).toBe(0);
    expect(tear(car, at(3, -20), 0)).toBe(0);
  });

  it('make a boost flame sound rougher only close to the floor', () => {
    const flame = (y: number, boosting = true, slope = -0.6) => {
      const m = playing();
      put(m, 0, v3(3, y, -10), v3(0, -slope, 0.8), v3(0, 0.8, slope));
      m.cars[0].boosting = boosting;
      const cars = m.cars.map((c) => new CarView(c.team, ORIGINAL));
      const uShade = { value: Array.from({ length: 5 }, () => new THREE.Vector4()) };
      const stub = { ...(arena as object), glows: { ...glows, uShade } } as unknown as ArenaView;
      const effects = new Effects(cars, m.cars.map((c) => c.team), cars.map(() => ORIGINAL), stub, 500, LIMITS);
      const frame = takeFrame(m, 1);
      cars.forEach((view, i) => { view.update(frame.cars[i], 1 / 60, 1); view.group.updateMatrixWorld(true); });
      effects.update(frame, 1 / 60, new THREE.Vector3(0, 5, -20), new THREE.Color());
      return effects.soil[0].flame;
    };
    expect(flame(0.8)).toBeGreaterThan(0.5);
    expect(flame(1.8)).toBeLessThan(flame(0.8));
    expect(flame(8)).toBe(0);
    expect(flame(0.8, false)).toBe(0);
    expect(flame(1.2, true, 0)).toBe(0); // level, so the flame points along the floor
  });

  it('blow dust where a flame meets the floor, and not when it points along it', () => {
    const blown = (y: number, dir: ReturnType<typeof v3>) => {
      const ground = new Ground(arena, LIMITS);
      const emit = vi.spyOn(ParticleBuffer.prototype, 'emit').mockImplementation(() => {});
      for (let i = 0; i < 120; i++) ground.blow(v3(0, y, 0), dir);
      const n = emit.mock.calls.length;
      vi.restoreAllMocks();
      return n;
    };
    const down = v3(0, -0.8, -0.6);
    expect(blown(0.4, down)).toBeGreaterThan(40);
    expect(blown(1.6, down)).toBeLessThan(blown(0.4, down));
    expect(blown(5, down)).toBe(0);
    expect(blown(0.3, v3(0, -0.05, -1))).toBe(0);
    expect(blown(0.3, v3(0, 0.8, -0.6))).toBe(0);
  });
});
