import { describe, expect, it } from 'vitest';
import { BODIES } from '../src/looks';
import { modelOf } from '../src/render/car/model';
import { CarMotion } from '../src/render/car/motion';
import { TIRE } from '../src/render/car/wheel';
import { blendFrames, takeFrame, type CarFrame } from '../src/replay/frame';
import { CAR } from '../src/sim/constants';
import { v3 } from '../src/sim/math';
import type { ControlInput } from '../src/sim/types';
import { playing, put, run } from './helpers';

const MODEL = { fender: 0.115, wheelX: CAR.wheelX, belly: 0.166 };
const wheelY = (c: CarFrame) => c.wheels.map((w) => CAR.wheelRadius - Math.min(w, CAR.rayLength));

/** Drives a real car and draws it at some frame rate, the way the game does: between the last two steps. */
function drive(fps: number, seconds: number, control: (t: number) => Partial<ControlInput>, start?: Parameters<typeof put>) {
  const m = playing();
  if (start) put(...([m, ...start.slice(1)] as Parameters<typeof put>)); else put(m, 0, v3(0, 0.342, -35), v3(0, 0, 1));
  const frames = [takeFrame(m, 0)];
  run(m, seconds, control, () => { frames.push(takeFrame(m, 0)); });
  const motion = new CarMotion();
  const seen: { t: number; c: CarFrame; heave: number; roll: number; pitch: number; front: number; rear: number }[] = [];
  for (let i = 0; i <= seconds * fps; i++) {
    const at = Math.min(frames.length - 1.001, (i / fps) * 120);
    const c = blendFrames(frames[Math.floor(at)], frames[Math.floor(at) + 1], at % 1).cars[0];
    motion.update(c, 1 / fps, wheelY(c), MODEL);
    seen.push({ t: i / fps, c, heave: motion.heave, roll: motion.roll, pitch: motion.pitch, front: motion.frontSpeed, rear: motion.rearSpeed });
  }
  return seen;
}
const drop = (h: number, fps = 120) => drive(fps, 3, () => ({}), [null as never, 0, v3(0, h, 0), v3(0, 0, 1)]);
const lowest = (s: { heave: number }[]) => Math.min(...s.map((f) => f.heave));

describe('how a body moves', () => {
  it('sinks at the rear when starting, then at the nose when braking', () => {
    const s = drive(60, 3, (t) => (t < 1.5 ? { throttle: 1, boost: true } : { throttle: -1 }));
    // A positive pitch points the nose down.
    expect(Math.min(...s.filter((f) => f.t < 1.5).map((f) => f.pitch))).toBeLessThan(-0.04);
    expect(Math.max(...s.filter((f) => f.t > 1.5 && f.t < 2.2).map((f) => f.pitch))).toBeGreaterThan(0.05);
  });

  it('drives the wheels forward while boosting, even with reverse held', () => {
    const s = drive(60, 1.5, (t) => ({ throttle: t < 0.7 ? 1 : -1, boost: true }));
    const late = s.filter((f) => f.t > 0.75 && f.c.boosting);
    expect(late.length).toBeGreaterThan(8);
    expect(late.at(-1)!.c.throttle).toBe(-1);
    for (const f of late) for (const speed of [f.front, f.rear]) expect(speed).toBeGreaterThan(f.c.vel.z - 0.5);
  });

  it('leans out of a turn, to either side', () => {
    const lean = (steer: number) => drive(60, 2.5, (t) => ({ throttle: 1, boost: true, steer: t > 1.5 ? steer : 0 })).at(-1)!;
    const [right, left] = [lean(1), lean(-1)];
    expect(Math.abs(right.roll)).toBeGreaterThan(0.08);
    expect(right.roll).toBeCloseTo(-left.roll, 2);
    // The car turns toward the side that rises.
    expect(Math.sign(right.roll)).toBe(Math.sign(right.c.steer) * -1);
  });

  it('dips on landing, further when it falls from higher, and settles', () => {
    const [soft, hard] = [drop(0.7), drop(1.6)];
    // Measured from the floor, because the suspension gives way as well.
    const dip = (s: ReturnType<typeof drop>) => Math.min(...s.map((f) => f.c.pos.y + f.heave));
    expect(lowest(soft)).toBeLessThan(-0.015);
    expect(dip(hard)).toBeLessThan(dip(soft) - 0.02);
    for (const s of [soft, hard]) for (const f of s.filter((x) => x.t > 2.2)) expect(Math.abs(f.heave)).toBeLessThan(0.001);
  });

  it('is level and still when the car stands or drives straight at a steady speed', () => {
    const standing = drive(60, 1, () => ({}));
    const steady = drive(144, 6, () => ({ throttle: 1 })).filter((f) => f.t > 4);
    for (const f of [...standing, ...steady]) for (const v of [f.heave, f.roll, f.pitch]) expect(Math.abs(v)).toBeLessThan(0.002);
  });

  it('looks the same at 30, 60 and 144 frames per second', () => {
    const control = (t: number) => ({ throttle: t < 2 ? 1 : -1, boost: t < 1, steer: t > 1 && t < 2 ? 1 : 0 });
    const runs = [30, 60, 144].map((fps) => drive(fps, 3, control));
    const at = (s: (typeof runs)[0], t: number) => s.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    for (let t = 0.5; t < 3; t += 0.5) for (const key of ['roll', 'pitch', 'heave'] as const) {
      const values = runs.map((s) => at(s, t)[key]);
      expect(Math.max(...values) - Math.min(...values), `${key} at ${t}`).toBeLessThan(0.012);
    }
    const dips = [30, 60, 144].map((fps) => lowest(drop(1, fps)));
    expect(Math.max(...dips) - Math.min(...dips)).toBeLessThan(0.012);
  });

  it('stands still in a pause', () => {
    const c = drive(60, 0.3, () => ({ throttle: 1 })).at(-1)!.c;
    const m = new CarMotion();
    m.update({ ...c, vel: v3() }, 1 / 60, wheelY(c), MODEL);
    m.update(c, 1 / 60, wheelY(c), MODEL);
    const before = [m.heave, m.roll, m.pitch, m.front, m.rear];
    expect(before[2]).not.toBe(0);
    for (let i = 0; i < 100; i++) m.update(c, 0, wheelY(c), MODEL);
    expect([m.heave, m.roll, m.pitch, m.front, m.rear]).toEqual(before);
  });

  it('starts level where a car is put down', () => {
    const c = drive(60, 0.5, () => ({ throttle: 1, boost: true })).at(-1)!.c;
    const m = new CarMotion();
    for (let i = 0; i < 5; i++) m.update({ ...c, vel: v3(0, 0, i * 0.3) }, 1 / 60, wheelY(c), MODEL);
    expect(Math.abs(m.pitch)).toBeGreaterThan(0.001);
    for (const dt of [1 / 60, 0]) {
      m.update({ ...c, pos: v3(c.pos.x + 20 * (1 + dt), c.pos.y, c.pos.z), vel: v3() }, dt, wheelY(c), MODEL);
      expect([m.heave, m.roll, m.pitch].map(Math.abs)).toEqual([0, 0, 0]);
    }
  });

  it('never lets a body touch its tires or the floor', () => {
    const c = drive(60, 0.2, () => ({})).at(-1)!.c;
    for (const body of Object.keys(BODIES) as (keyof typeof BODIES)[]) {
      const { fender, wheelX, belly } = modelOf(body);
      for (let length = 0.12; length <= CAR.rayLength; length += 0.02) for (const [ax, az] of [[0, 0], [60, 40], [-60, 40], [60, -40], [0, -60]]) {
        const wheels = [length, length, Math.min(0.36, length + 0.03), length] as CarFrame['wheels'];
        const m = new CarMotion();
        m.update({ ...c, wheels, grounded: false, vel: v3(0, -20, 0) }, 1 / 60, wheelY({ ...c, wheels }), { fender, wheelX, belly });
        for (let i = 1; i < 40; i++) {
          m.update({ ...c, wheels, vel: v3((ax * i) / 60, 0, (az * i) / 60) }, 1 / 60, wheelY({ ...c, wheels }), { fender, wheelX, belly });
          for (const [k, sx, sz] of [[0, 1, 1], [1, -1, 1], [2, 1, -1], [3, -1, -1]]) {
            const y = wheelY({ ...c, wheels })[k];
            for (const x of [wheelX - TIRE, wheelX + TIRE]) {
              const roof = fender + m.heave + Math.sin(m.roll) * sx * x - Math.sin(m.pitch) * sz * CAR.wheelZ;
              expect(roof, `${body} at ${length.toFixed(2)}`).toBeGreaterThan(y + CAR.wheelRadius);
            }
            const belly = -0.163 + m.heave + Math.sin(m.roll) * sx * 0.42 - Math.sin(m.pitch) * sz * 0.67;
            expect(belly, `${body} at ${length.toFixed(2)}`).toBeGreaterThan(y - CAR.wheelRadius);
          }
        }
      }
    }
  });

  it('answers a sudden knock the same at every frame rate', () => {
    const c = drive(60, 0.2, () => ({})).at(-1)!.c;
    const kick = [30, 60, 144].map((fps) => {
      const m = new CarMotion();
      let most = 0;
      for (let i = 0; i < fps; i++) {
        m.update({ ...c, vel: v3(0, 0, i > 2 ? 4 : 0) }, 1 / fps, wheelY(c), MODEL);
        most = Math.max(most, Math.abs(m.pitch));
      }
      return most;
    });
    expect(Math.min(...kick)).toBeGreaterThan(0.01);
    expect(Math.max(...kick) / Math.min(...kick)).toBeLessThan(1.35);
  });
});

describe('how wheels turn', () => {
  it('spins the driven wheels on a hard start, until they grip', () => {
    const s = drive(60, 5, () => ({ throttle: 1 }));
    const slip = (t: number) => { const f = s[Math.round(t * 60)]; return f.rear - f.front; };
    expect(slip(0.3)).toBeGreaterThan(2);
    expect(Math.abs(slip(4))).toBeLessThan(0.05);
  });

  it('rolls along with the ground at a steady speed', () => {
    const f = drive(60, 4, () => ({ throttle: 1 })).at(-1)!;
    expect(f.front).toBeCloseTo(f.c.vel.z, 0);
    expect(f.rear).toBeCloseTo(f.c.vel.z, 0);
  });

  it('does not let the rear wheels simply roll along in a powerslide', () => {
    const slide = drive(60, 2.4, (t) => ({ throttle: 1, boost: t < 1.6, steer: t > 1.6 ? 1 : 0, slide: t > 1.6 }));
    const slipping = slide.filter((f) => f.c.sliding && f.t > 1.9);
    expect(slipping.length).toBeGreaterThan(5);
    expect(Math.max(...slipping.map((f) => Math.abs(f.rear - f.front)))).toBeGreaterThan(3);
  });

  it('lets only the driven wheels follow the throttle in the air', () => {
    const s = drive(60, 1, (t) => ({ throttle: t > 0.3 ? 1 : 0 }), [null as never, 0, v3(0, 12, 0), v3(0, 0, 1)]);
    expect(s.at(-1)!.c.grounded).toBe(false);
    expect(s.at(-1)!.rear).toBeGreaterThan(10);
    expect(Math.abs(s.at(-1)!.front)).toBeLessThan(0.5);
  });

  it('starts with resting wheels after a respawn', () => {
    const fast = drive(60, 2, () => ({ throttle: 1, boost: true })).at(-1)!.c;
    const m = new CarMotion();
    for (let i = 0; i < 30; i++) m.update(fast, 1 / 60, wheelY(fast), MODEL);
    expect(m.rearSpeed).toBeGreaterThan(10);
    m.reset();
    const before = [m.front, m.rear];
    for (let i = 0; i < 30; i++) m.update({ ...fast, throttle: 0, boosting: false, vel: v3(), pos: v3() }, 1 / 60, wheelY(fast), MODEL);
    expect([m.front - before[0], m.rear - before[1]].map(Math.abs).every((v) => v < 0.01)).toBe(true);
  });
});
