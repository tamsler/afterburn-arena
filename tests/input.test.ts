import { describe, expect, it } from 'vitest';
import { deadzone, GamepadReader, PAD, type PadLike } from '../src/input/gamepad';
import { Keyboard, KEYS } from '../src/input/keyboard';
import { PressLatch } from '../src/input/latch';

const pad = (axes: number[], pressed: Partial<Record<keyof typeof PAD, number>> = {}): PadLike => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => {
    const name = (Object.keys(PAD) as (keyof typeof PAD)[]).find((k) => PAD[k] === i);
    const value = (name && pressed[name]) ?? 0;
    return { pressed: value > 0.1, value };
  }),
});

describe('keyboard', () => {
  it('maps every driving action', () => {
    const k = new Keyboard();
    for (const code of ['KeyW', 'KeyD', 'KeyJ', 'KeyK', 'KeyE']) k.press(code);
    for (let i = 0; i < 20; i++) k.read(1 / 60);
    expect(k.read(1 / 60)).toMatchObject({ throttle: 1, steer: 1, yaw: 1, pitch: -1, roll: 1, boost: true, slide: true });
    k.release('KeyW'); k.press('KeyS');
    for (let i = 0; i < 20; i++) k.read(1 / 60);
    expect(k.read(1 / 60)).toMatchObject({ throttle: -1, pitch: 1 });
  });
  it('avoids modifier and function keys', () => {
    for (const codes of Object.values(KEYS)) for (const c of codes) {
      expect(c).not.toMatch(/Control|Meta|Alt|Shift|^F\d|Tab/);
    }
  });
  it('gives enough stick for a dodge on the first frame, and lets go at once', () => {
    const k = new Keyboard();
    k.press('KeyD');
    expect(k.read(1 / 144).steer).toBeGreaterThan(0.45);
    k.clear();
    expect(k.read(1 / 144)).toMatchObject({ steer: 0, throttle: 0 });
  });
});

describe('gamepad', () => {
  const r = new GamepadReader();
  it('steers in proportion and ignores drift', () => {
    expect(deadzone(0.1)).toBe(0);
    const half = r.read(pad([0.5, 0])).steer;
    expect(half).toBeGreaterThan(0.2);
    expect(half).toBeLessThan(0.7);
    expect(r.read(pad([1, 0])).steer).toBe(1);
  });
  it('has analog throttle, brake and pitch', () => {
    expect(r.read(pad([0, 0], { throttle: 0.6 })).throttle).toBeCloseTo(0.6);
    expect(r.read(pad([0, 0], { brake: 1 })).throttle).toBe(-1);
    expect(r.read(pad([0, 1])).pitch).toBe(1);
  });
  it('turns the stick into roll while powerslide is held', () => {
    expect(r.read(pad([1, 0], { slide: 1 }))).toMatchObject({ yaw: 0, roll: 1, slide: true });
  });
  it('reports each press once', () => {
    const g = new GamepadReader();
    expect(g.pressed(pad([0, 0], { jump: 1 }))).toEqual(['jump']);
    expect(g.pressed(pad([0, 0], { jump: 1 }))).toEqual([]);
  });
});

describe('press latch', () => {
  const edges = (steps: boolean[]) => steps.filter((v, i) => v && !steps[i - 1]).length;
  it('keeps a tap that begins and ends between two steps', () => {
    const l = new PressLatch();
    l.press(); l.release();
    expect([l.step(), l.step(), l.step()]).toEqual([true, false, false]);
  });
  it('gives one press per press at any frame rate', () => {
    for (const stepsPerFrame of [0.5, 1, 2, 4]) {
      const l = new PressLatch();
      const seen: boolean[] = [];
      let owed = 0;
      for (let frame = 0; frame < 60; frame++) {
        if (frame % 20 === 5) l.press();
        if (frame % 20 === 12) l.release();
        for (owed += stepsPerFrame; owed >= 1; owed--) seen.push(l.step());
      }
      expect(edges(seen)).toBe(3);
    }
  });
  it('separates two quick presses', () => {
    const l = new PressLatch();
    l.press(); l.release(); l.press(); l.release();
    expect(edges([l.step(), l.step(), l.step(), l.step()])).toBe(2);
  });
});
