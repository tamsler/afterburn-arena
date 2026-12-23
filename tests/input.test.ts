import { describe, expect, it } from 'vitest';
import { ACTIONS, Bindings, type Action } from '../src/input/bindings';
import { deadzone, GamepadReader, type PadLike } from '../src/input/gamepad';
import { Keyboard } from '../src/input/keyboard';
import { PressLatch } from '../src/input/latch';

const pad = (axes: number[], pressed: Partial<Record<Action, number>> = {}, bindings = new Bindings()): PadLike => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => {
    const name = bindings.onButton(i);
    const value = (name && pressed[name]) || 0;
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
    for (const { key } of Object.values(ACTIONS)) expect(key).not.toMatch(/Control|Meta|Alt|Shift|^F\d|Tab/);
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
    expect(r.read(pad([0, 0], { forward: 0.6 })).throttle).toBeCloseTo(0.6);
    expect(r.read(pad([0, 0], { back: 1 })).throttle).toBe(-1);
    expect(r.read(pad([0, 1])).pitch).toBe(1);
  });
  it('turns the stick into roll while powerslide is held', () => {
    expect(r.read(pad([1, 0], { slide: 1 }))).toMatchObject({ yaw: 0, roll: 1, slide: true });
  });
  it('reports each press once', () => {
    const g = new GamepadReader();
    expect(g.pressed(pad([0, 0], { jump: 1 }))).toMatchObject({ buttons: [0], firm: [0] });
    expect(g.pressed(pad([0, 0], { jump: 1 }))).toEqual({ buttons: [], firm: [], stick: [] });
  });
});

describe('changed controls', () => {
  const settled = (k: Keyboard) => { for (let i = 0; i < 20; i++) k.read(1 / 60); return k.read(1 / 60); };

  it('drive from their new keys, and no longer from the old ones', () => {
    const b = new Bindings();
    b.setKey('boost', 'KeyT');
    b.setKey('left', 'ShiftLeft');
    const k = new Keyboard(b);
    k.press('KeyJ'); k.press('KeyA');
    expect(settled(k)).toMatchObject({ boost: false, steer: 0 });
    k.press('KeyT'); k.press('ShiftLeft');
    expect(settled(k)).toMatchObject({ boost: true, steer: -1 });
  });
  it('mark pitch that comes from the throttle key', () => {
    const b = new Bindings();
    const k = new Keyboard(b);
    for (const code of ['KeyW', 'ArrowUp']) {
      k.press(code);
      expect(settled(k)).toMatchObject({ throttle: 1, pitch: -1, throttlePitch: -1 });
      k.clear();
    }
    b.setKey('noseDown', 'KeyT');
    for (const code of ['KeyW', 'ArrowUp']) {
      k.press(code);
      expect(settled(k)).toMatchObject({ throttle: 1, pitch: 0, throttlePitch: 0 });
      k.press('KeyT');
      expect(settled(k)).toMatchObject({ throttle: 1, pitch: -1, throttlePitch: 0 });
      k.clear();
    }
  });
  it('put a pitch key of its own before pitch from the throttle key', () => {
    const b = new Bindings();
    b.setKey('noseUp', 'KeyT');
    const k = new Keyboard(b);
    k.press('KeyW'); k.press('KeyT');
    expect(settled(k)).toMatchObject({ throttle: 1, pitch: 1, throttlePitch: -1 });
    k.release('KeyT');
    expect(settled(k)).toMatchObject({ throttle: 1, pitch: -1, throttlePitch: -1 });
    // With the default keys, forward and back still cancel out.
    const d = new Keyboard();
    d.press('KeyW'); d.press('KeyS');
    expect(settled(d)).toMatchObject({ throttle: 0, pitch: 0 });
  });
  it('give an arrow key only the action it was assigned', () => {
    const b = new Bindings();
    b.setKey('boost', 'ArrowUp');
    const k = new Keyboard(b);
    k.press('ArrowUp');
    expect(settled(k)).toMatchObject({ boost: true, throttle: 0, pitch: 0 });
    k.press('ArrowRight');
    expect(settled(k)).toMatchObject({ steer: 1 });
  });
  it('keep Esc for pausing', () => {
    const b = new Bindings();
    b.setKey('pause', 'KeyT');
    expect(new Keyboard(b).press('Escape')).toEqual(['pause']);
    expect(new Keyboard(b).press('KeyT')).toEqual(['pause']);
    expect(new Keyboard(b).press('KeyP')).toEqual([]);
  });
  it('give full throttle from a plain button', () => {
    const b = new Bindings();
    b.setButton('forward', 3);
    const g = new GamepadReader(b);
    expect(g.read(pad([0, 0], { forward: 1 }, b)).throttle).toBe(1);
    expect(b.button('camera')).toBe(7);
  });
  it('count a trigger as chosen only beyond half its travel', () => {
    const g = new GamepadReader();
    expect(g.pressed(pad([0, 0], { forward: 0.3 }))).toMatchObject({ buttons: [7], firm: [] });
    expect(g.pressed(pad([0, 0], { forward: 0.8 }))).toMatchObject({ buttons: [], firm: [7] });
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
