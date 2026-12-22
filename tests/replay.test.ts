import { describe, expect, it } from 'vitest';
import { FixedLoop } from '../src/loop';
import { ChaseCamera, keepInside, OrbitCamera, ReplayCamera } from '../src/render/camera';
import { takeFrame } from '../src/replay/frame';
import { BEFORE_GOAL, Playback, Recorder, replaySpeed } from '../src/replay/replay';
import { sampleArena, surface } from '../src/sim/arena';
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
  const inside = (p: { x: number; y: number; z: number }) => sampleArena(p.x, p.y, p.z, s).d;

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
    expect(inside(keepInside(v3(0, 1, 0), v3(100, 30, 0)))).toBeGreaterThan(0.2);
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
