import { describe, expect, it } from 'vitest';
import { FixedLoop } from '../src/loop';
import { ChaseCamera, keepInside, OrbitCamera, ReplayCamera } from '../src/render/camera';
import { takeFrame } from '../src/replay/frame';
import { AFTER_GOAL, BEFORE_GOAL, Playback, Recorder, replaySpeed } from '../src/replay/replay';
import { FIELDS, surface } from '../src/sim/arena';
import { DT, TICK_RATE } from '../src/sim/constants';
import { dist, dot, len, norm, sub, v3 } from '../src/sim/math';
import { createMatch, stepMatch } from '../src/sim/match';
import type { SimEvent } from '../src/sim/types';
import { input, playing, put } from './helpers';

describe('fixed loop', () => {
  it('runs the game at the same speed at any frame rate', () => {
    const at = (fps: number) => {
      const m = playing();
      const loop = new FixedLoop();
      for (let i = 0; i < fps * 2; i++) loop.advance(1 / fps, () => stepMatch(m, [input({ throttle: 1 })]));
      return m;
    };
    const slow = at(60);
    for (const fps of [30, 120, 144, 240]) {
      const m = at(fps);
      expect(Math.abs(m.tick - slow.tick)).toBeLessThanOrEqual(1);
      expect(dist(m.cars[0].pos, slow.cars[0].pos)).toBeLessThan(0.2);
    }
  });
  it('does not pile up work after a long stall', () => {
    let steps = 0;
    new FixedLoop().advance(10, () => steps++);
    expect(steps).toBeLessThanOrEqual(12);
  });
});

/** Play a straight shot into the goal, recording as the game does. */
function recordGoal(delay: number) {
  const m = createMatch({ replays: true });
  const rec = new Recorder();
  const truth = new Map<number, ReturnType<typeof takeFrame>>();
  let time = 0;
  let goTime = 0;
  let goalTime = 0;
  while (m.phase !== 'replay') {
    const ev: SimEvent[] = stepMatch(m, [input({ throttle: 1, boost: true })]);
    time += DT;
    if (ev.some((e) => e.type === 'go')) goTime = time;
    if (m.phase === 'play' && !goalTime && time > goTime + delay && m.ball.pos.z < 40) {
      m.ball.pos = v3(0, 1, 44); m.ball.vel = v3(0, 0, 20); m.lastTouch = [0, null];
    }
    if (ev.some((e) => e.type === 'goal')) goalTime = time;
    const f = takeFrame(m, time);
    truth.set(Math.round(time * TICK_RATE), f);
    rec.record(time, ev, () => f);
  }
  return { m, rec, truth, goTime, goalTime };
}

describe('replay', () => {
  it('plays back the movement and events that were recorded', () => {
    const { rec, truth, goalTime } = recordGoal(7);
    const p = new Playback(rec.clip());
    expect(p.time).toBeCloseTo(goalTime - BEFORE_GOAL, 1);
    const seen: string[] = [];
    let checked = 0;
    while (!p.done) {
      const { frame, events } = p.advance(1 / 60);
      seen.push(...events.map((e) => e.type));
      const real = truth.get(Math.round(p.time * TICK_RATE))!;
      if (Math.abs(real.time - goalTime) > 0.1 && len(sub(real.ball.pos, frame.ball.pos)) < 3) {
        expect(dist(real.cars[0].pos, frame.cars[0].pos)).toBeLessThan(0.25);
        expect(dist(real.ball.pos, frame.ball.pos)).toBeLessThan(0.5);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(200);
    expect(seen).toContain('goal');
  });

  it('never shows anything from before the kickoff', () => {
    const { rec, goTime } = recordGoal(1);
    const clip = rec.clip();
    expect(clip.frames[0].time).toBeGreaterThanOrEqual(goTime);
    expect(clip.events.every((e) => e.time >= goTime)).toBe(true);
    expect(clip.goalTime - clip.frames[0].time).toBeLessThan(2);
  });

  it('keeps no more than it needs through a long match', () => {
    const rec = new Recorder();
    const frame = takeFrame(playing(), 0);
    for (let i = 0; i < 60 * 60; i++) rec.record(i / 60, [{ type: 'go' } as const].slice(i ? 1 : 0), () => ({ ...frame, time: i / 60 }));
    const { frames } = rec as unknown as { frames: unknown[] };
    expect(frames.length).toBeGreaterThan(60 * BEFORE_GOAL);
    expect(frames.length).toBeLessThan(60 * (BEFORE_GOAL + AFTER_GOAL + 2));
  });

  it('slows down for the goal', () => {
    const { rec, goalTime } = recordGoal(7);
    const clip = rec.clip();
    expect(replaySpeed(clip, goalTime)).toBeLessThan(0.35);
    expect(replaySpeed(clip, goalTime - 3)).toBeGreaterThan(0.9);
  });
});

describe('cameras', () => {
  const s = surface();
  const options = { distance: 3.2, fov: 100, shake: true };
  const inside = (p: { x: number; y: number; z: number }) => FIELDS.standard.sample(p.x, p.y, p.z, s).d;

  it('stays inside when the car backs against walls, corners and goals', () => {
    for (const [x, z, fx, fz] of [[39.2, 0, -1, 0], [-39.2, 5, 1, 0], [20, 50, 0, -1], [34, 44, -1, -1], [0, 58, 0, -1], [8.4, 52, -1, 0]]) {
      for (const ballCam of [true, false]) {
        const m = playing();
        put(m, 0, v3(x, 0.3, z), v3(fx, 0, fz));
        m.ball.pos = v3(0, 1, 0);
        const cam = new ChaseCamera();
        cam.ballCam = ballCam;
        for (let i = 0; i < 60; i++) {
          const pose = cam.update(takeFrame(m, 0), takeFrame(m, 0).cars[0], 1 / 60, options);
          expect(inside(pose.pos)).toBeGreaterThan(0.2);
        }
      }
    }
  });

  it('moves smoothly from floor to wall', () => {
    const m = playing();
    put(m, 0, v3(24, 0.3, -10), v3(1, 0, 0), v3(0, 1, 0), v3(14, 0, 0));
    for (const ballCam of [true, false]) {
      const cam = new ChaseCamera();
      cam.ballCam = ballCam;
      let prev = cam.update(takeFrame(m, 0), takeFrame(m, 0).cars[0], 1 / 60, { ...options, shake: false });
      for (let i = 0; i < 150; i++) {
        stepMatch(m, [input({ throttle: 1 })]); stepMatch(m, [input({ throttle: 1 })]);
        const f = takeFrame(m, 0);
        const pose = cam.update(f, f.cars[0], 1 / 60, { ...options, shake: false });
        expect(dist(sub(pose.look, pose.pos), sub(prev.look, prev.pos))).toBeLessThan(0.25);
        expect(dist(pose.up, prev.up)).toBeLessThan(0.25);
        expect(dist(pose.pos, prev.pos)).toBeLessThan(1.2);
        prev = pose;
      }
    }
  });

  it('glides through driving, a flip and the landing without jitter', () => {
    for (const ballCam of [true, false]) {
      const m = playing();
      put(m, 0, v3(5, 0.3, -30), v3(0, 0, 1), v3(0, 1, 0), v3(0, 0, 14));
      m.ball.pos = v3(0, 1, 40);
      const cam = new ChaseCamera();
      cam.ballCam = ballCam;
      const views: { pos: ReturnType<typeof v3>; dir: ReturnType<typeof v3> }[] = [];
      for (let i = 0; i < 170; i++) {
        const t = i / 60;
        const jump = (t > 0.5 && t < 0.65) || (t > 0.8 && t < 0.88);
        for (let k = 0; k < 2; k++) stepMatch(m, [input({ throttle: 1, pitch: -1, jump })]);
        const f = takeFrame(m, 0);
        const { pos, look } = cam.update(f, f.cars[0], 1 / 60, { ...options, shake: false });
        views.push({ pos, dir: sub(look, pos) });
      }
      // Compare each frame's movement with the one before: a jolt is a sudden change in it.
      const jolt = (key: 'pos' | 'dir', i: number) =>
        dist(sub(views[i][key], views[i - 1][key]), sub(views[i - 1][key], views[i - 2][key]));
      for (let i = 2; i < views.length; i++) {
        expect(jolt('dir', i), `turn, frame ${i}`).toBeLessThan(0.008);
        expect(jolt('pos', i), `movement, frame ${i}`).toBeLessThan(0.035);
      }
    }
  });

  it('keeps the car in clear view while driving in and out of a goal', () => {
    for (const ballCam of [true, false]) for (const [x, fx] of [[0, 0], [7, 0.2], [6, 0.35], [8.2, 0]]) {
      const m = playing();
      m.ball.active = false;
      put(m, 0, v3(x - fx * 15, 0.3, 36), v3(fx, 0, 1), v3(0, 1, 0), v3(fx * 12, 0, 12));
      m.ball.pos = v3(-20, 2, 30);
      const cam = new ChaseCamera();
      cam.ballCam = ballCam;
      for (let i = 0; i < 180; i++) {
        for (let k = 0; k < 2; k++) stepMatch(m, [input({ throttle: i < 100 ? 1 : -1, steer: i > 60 ? 0.7 : 0 })]);
        const f = takeFrame(m, 0);
        const { pos } = cam.update(f, f.cars[0], 1 / 60, { ...options, shake: false });
        expect(inside(pos)).toBeGreaterThan(0.2);
        const car = f.cars[0].pos;
        for (let t = 0.05; t < 1; t += 0.05) {
          const p = { x: car.x + (pos.x - car.x) * t, y: car.y + 0.3 + (pos.y - car.y - 0.3) * t, z: car.z + (pos.z - car.z) * t };
          expect(inside(p), `x ${x}, frame ${i}`).toBeGreaterThan(-0.02);
        }
      }
    }
  });

  it('keeps even the strongest shake small', () => {
    const f = takeFrame(playing(), 0);
    const a = new ChaseCamera();
    const b = new ChaseCamera();
    b.shake(5);
    for (let i = 0; i < 60; i++) {
      const calm = a.update(f, f.cars[0], 1 / 60, options);
      expect(dist(b.update(f, f.cars[0], 1 / 60, options).look, calm.look)).toBeLessThan(0.05);
    }
  });

  it('does not move the view when shake is off', () => {
    const m = playing();
    const f = takeFrame(m, 0);
    const a = new ChaseCamera();
    const b = new ChaseCamera();
    b.shake(1);
    const still = { ...options, shake: false };
    expect(b.update(f, f.cars[0], 1 / 60, still)).toEqual(a.update(f, f.cars[0], 1 / 60, still));
  });

  it('keeps replay and menu cameras inside', () => {
    const { rec } = recordGoal(7);
    const clip = rec.clip();
    for (let variant = 0; variant < 6; variant++) for (const scorer of [0, null]) {
      const cam = new ReplayCamera(clip, scorer, variant);
      for (const f of clip.frames) expect(inside(cam.update(f, 1 / 60).pos)).toBeGreaterThan(0.1);
    }
    const orbit = new OrbitCamera();
    for (let i = 0; i < 3000; i++) expect(inside(orbit.update(clip.frames[0], 1 / 10).pos)).toBeGreaterThan(1);
    expect(inside(keepInside(v3(0, 1, 0), v3(100, 30, 0), FIELDS.standard))).toBeGreaterThan(0.2);
  });
});

describe('ball camera beside a wall', () => {
  it('keeps its distance from the car', () => {
    for (const [x, y, up] of [[39.7, 9, v3(-1, 0, 0)], [-39.7, 12, v3(1, 0, 0)]] as const) for (const bz of [-30, 0, 30]) {
      const m = playing();
      put(m, 0, v3(x, y, 0), v3(0, 0, 1), up);
      m.cars[0].groundNormal = up;
      m.ball.pos = v3(0, 3, bz);
      const cam = new ChaseCamera();
      const f = takeFrame(m, 0);
      for (let i = 0; i < 30; i++) {
        const pose = cam.update(f, f.cars[0], 1 / 60, { distance: 3.2, fov: 100, shake: false });
        expect(dist(pose.pos, f.cars[0].pos)).toBeGreaterThan(1.4);
        const toCar = norm(sub(f.cars[0].pos, pose.pos));
        expect(Math.acos(dot(norm(sub(pose.look, pose.pos)), toCar))).toBeLessThan(0.5);
      }
    }
  });
});
