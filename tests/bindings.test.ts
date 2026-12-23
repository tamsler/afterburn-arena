import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACTIONS, Bindings, hasButton, usableButton, usableKey, type Action } from '../src/input/bindings';

const ALL = Object.keys(ACTIONS) as Action[];
const keys = (b: Bindings) => Object.fromEntries(ALL.map((a) => [a, b.key(a)])) as Record<Action, string>;
const buttons = (b: Bindings) => ALL.filter(hasButton).map((a) => b.button(a));
const group = (a: Action) => (/^(forward|back)$/.test(a) ? 'drive' : /^nose/.test(a) ? 'pitch' : 'other');

/** Every action has a control that can be used, and none is shared except by one driving and one pitching. */
function check(b: Bindings): void {
  for (const a of ALL) {
    expect(usableKey(b.key(a))).toBe(true);
    for (const o of b.onKey(b.key(a))) if (o !== a) expect([group(a), group(o)].sort()).toEqual(['drive', 'pitch']);
  }
  expect(new Set(buttons(b)).size).toBe(buttons(b).length);
  expect(buttons(b).every(usableButton)).toBe(true);
}

let kept: string | null = null;
const storage = (value: string | null) => {
  kept = value;
  vi.stubGlobal('localStorage', { getItem: () => kept, setItem: (_: string, v: string) => { kept = v; } });
};
afterEach(() => vi.unstubAllGlobals());

describe('choosing a key', () => {
  it('starts with the documented controls', () => {
    const b = new Bindings();
    check(b);
    expect(keys(b)).toMatchObject({ forward: 'KeyW', noseDown: 'KeyW', back: 'KeyS', noseUp: 'KeyS', jump: 'Space', boost: 'KeyJ' });
    // Standard gamepad numbering: A, B, X, Y, LB, RB, LT, RT, View, Menu, then the D-pad from 12.
    expect(Object.fromEntries(ALL.filter(hasButton).map((a) => [a, b.button(a)]))).toEqual({
      jump: 0, boost: 1, slide: 2, camera: 3, rollLeft: 4, rollRight: 5, back: 6, forward: 7, mute: 8, pause: 9, secondary: 12, primary: 13,
    });
  });
  it('swaps with the action that has it', () => {
    const b = new Bindings();
    expect(b.setKey('boost', 'KeyK')).toEqual({ ok: true, moved: ['slide'] });
    expect(keys(b)).toMatchObject({ boost: 'KeyK', slide: 'KeyJ' });
    expect(b.setButton('jump', 1)).toEqual({ ok: true, moved: ['boost'] });
    expect([b.button('jump'), b.button('boost')]).toEqual([1, 0]);
  });
  it('changes nothing when the same one is chosen again', () => {
    const b = new Bindings();
    for (const a of ALL) expect(b.setKey(a, b.key(a))).toEqual({ ok: true, moved: [] });
    for (const a of ALL.filter(hasButton)) b.setButton(a, b.button(a));
    expect(keys(b)).toEqual(keys(new Bindings()));
    expect(buttons(b)).toEqual(buttons(new Bindings()));
  });
  it('moves shared pitch along with driving, also in a swap', () => {
    const b = new Bindings();
    b.setKey('forward', 'KeyT');
    expect(keys(b)).toMatchObject({ forward: 'KeyT', noseDown: 'KeyT', back: 'KeyS', noseUp: 'KeyS' });
    expect(b.setKey('boost', 'KeyT')).toEqual({ ok: true, moved: ['forward', 'noseDown'] });
    expect(keys(b)).toMatchObject({ forward: 'KeyJ', noseDown: 'KeyJ', boost: 'KeyT' });
  });
  it('separates nose down, and joins it again', () => {
    const b = new Bindings();
    b.setKey('noseDown', 'KeyT');
    expect(keys(b)).toMatchObject({ forward: 'KeyW', noseDown: 'KeyT' });
    b.setKey('forward', 'KeyI');
    expect(b.key('noseDown')).toBe('KeyT');
    expect(b.setKey('forward', 'KeyT')).toEqual({ ok: true, moved: [] });
    expect(b.onKey('KeyT')).toEqual(['forward', 'noseDown']);
  });
  it('inverts pitch in one step', () => {
    const b = new Bindings();
    b.setKey('noseDown', 'KeyS');
    expect(keys(b)).toMatchObject({ forward: 'KeyW', noseUp: 'KeyW', back: 'KeyS', noseDown: 'KeyS' });
  });
  it('refuses a swap that would take the key away from driving', () => {
    const b = new Bindings();
    expect(b.setKey('noseDown', 'KeyJ')).toEqual({ ok: false, blocked: 'boost' });
    expect(keys(b)).toEqual(keys(new Bindings()));
  });
  it('never leaves an action without a control of its own', () => {
    let seed = 7;
    const pick = <T>(list: readonly T[]) => { seed = (seed * 16807) % 2147483647; return list[seed % list.length]; };
    const some = ['KeyW', 'KeyS', 'KeyA', 'KeyJ', 'KeyT', 'Space', 'ArrowUp', 'KeyK', 'KeyR', 'ShiftLeft', 'KeyI'];
    for (let round = 0; round < 60; round++) {
      const b = new Bindings();
      for (let i = 0; i < 40; i++) {
        const a = pick(ALL);
        const code = pick(some);
        if (b.setKey(a, code).ok) expect(b.key(a)).toBe(code);
        const p = pick(ALL.filter(hasButton));
        b.setButton(p, pick([0, 1, 2, 5, 7, 10, 13]));
        check(b);
      }
      storage(null);
      b.save();
      const again = Bindings.load();
      expect(keys(again)).toEqual(keys(b));
      expect(buttons(again)).toEqual(buttons(b));
    }
  });
});

describe('saved controls', () => {
  it('fall back where they are damaged, and always leave a set that works', () => {
    storage(JSON.stringify({ keys: { boost: 'KeyT', jump: 'Escape', slide: 5, camera: 'constructor', mute: 'KeyT', gone: 'KeyV' }, pad: { jump: 16, boost: 5, slide: 5, left: 3 } }));
    const b = Bindings.load();
    check(b);
    expect(b.key('jump')).toBe('Space');
    expect(b.key('camera')).toBe('KeyL');
    expect([b.key('boost'), b.key('mute')]).toContain('KeyT');
    for (const text of ['{', 'null', '[]', '7', '{"keys":null,"pad":[],"names":3}']) {
      storage(text);
      expect(keys(Bindings.load())).toEqual(keys(new Bindings()));
    }
  });
  it('do no harm when storage is blocked', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } });
    const b = Bindings.load();
    b.setKey('boost', 'KeyT');
    expect(() => b.save()).not.toThrow();
    expect(b.key('boost')).toBe('KeyT');
  });
  it('can be reset', () => {
    const b = new Bindings();
    b.setKey('jump', 'KeyY', 'z');
    b.setButton('jump', 5);
    b.reset();
    expect(keys(b)).toEqual(keys(new Bindings()));
    expect(b.label('keyboard', 'jump')).toBe('Space');
    expect(b.label('gamepad', 'jump')).toBe('A');
  });
});

describe('second keys', () => {
  const extras = (b: Bindings) => Object.fromEntries(ALL.filter((a) => b.extra(a)).map((a) => [a, b.extra(a)]));
  it('are the arrows for driving, with pitch on the same key, and Esc', () => {
    expect(extras(new Bindings())).toEqual({ forward: '↑', back: '↓', left: '←', right: '→', noseDown: '↑', noseUp: '↓', pause: 'Esc' });
  });
  it('are not shown for a key that is chosen itself, or has another use', () => {
    const b = new Bindings();
    b.setKey('forward', 'ArrowUp');
    b.setKey('boost', 'ArrowLeft');
    b.setKey('noseUp', 'KeyT');
    expect(extras(b)).toEqual({ back: '↓', right: '→', pause: 'Esc' });
  });
});

describe('another tab', () => {
  it('hands over its choices, and damaged ones change nothing', () => {
    const [b, other] = [new Bindings(), new Bindings()];
    b.setKey('camera', 'KeyV');
    other.setKey('forward', 'ArrowUp');
    let stored = '';
    vi.stubGlobal('localStorage', { getItem: () => stored, setItem: (_: string, v: string) => { stored = v; } });
    other.save();
    b.adopt(stored);
    expect([b.key('forward'), b.key('noseDown'), b.key('camera')]).toEqual(['ArrowUp', 'ArrowUp', 'KeyL']);
    for (const bad of [null, 'null', '{', '', '{}', '[]', '5', 'true', '{"keys":null}']) b.adopt(bad);
    expect(b.key('forward')).toBe('ArrowUp');
  });
});

describe('names', () => {
  it('show the character printed on the key, also after a reload', () => {
    storage(null);
    const b = new Bindings();
    b.setKey('boost', 'KeyY', 'z');
    expect(b.label('keyboard', 'boost')).toBe('Z');
    b.setKey('slide', 'Minus', 'ß');
    expect(b.label('keyboard', 'slide')).toBe('ß');
    b.save();
    expect(Bindings.load().label('keyboard', 'boost')).toBe('Z');
  });
  it('fall back to a readable name', () => {
    const b = new Bindings();
    for (const [code, character, name] of [['ShiftLeft', 'Shift', 'Left Shift'], ['ArrowUp', 'ArrowUp', 'Up arrow'], ['Numpad4', '4', 'Num 4'], ['Quote', 'Dead', "'"], ['Space', ' ', 'Space']]) {
      b.setKey('boost', code, character);
      expect(b.label('keyboard', 'boost')).toBe(name);
    }
    for (const bad of ['<b>', '', '\u0007', 5, null]) {
      storage(JSON.stringify({ keys: { boost: 'KeyT' }, names: { KeyT: bad } }));
      expect(Bindings.load().label('keyboard', 'boost')).toBe('T');
    }
  });
  it('exist for every control', () => {
    const b = new Bindings();
    for (const a of ALL) for (const d of ['keyboard', 'gamepad'] as const) expect(b.label(d, a)).toMatch(/\S/);
  });
});
