import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Bindings } from '../src/input/bindings';
import { Input, type InputHandlers } from '../src/input/input';

/** Just enough of a browser to press keys and buttons. */
let win: EventTarget;
let pads: { index: number; connected: boolean; mapping: string; axes: number[]; buttons: { pressed: boolean; value: number }[] }[];
let called: string[];
let menuOpen: boolean;
let input: Input;
let bindings: Bindings;

const send = (type: string, props: object) => win.dispatchEvent(Object.assign(new Event(type), props));
const key = (code: string, more: object = {}) => send('keydown', { code, key: code, repeat: false, ...more });
const up = (code: string) => send('keyup', { code, key: code });
const frame = () => { input.poll(1 / 60); return input.step(); };
const settle = () => { for (let i = 0; i < 20; i++) frame(); return frame(); };
const button = (i: number, value: number) => { pads[0].buttons[i] = { pressed: value > 0.1, value }; };
const plugIn = (axes = [0, 0, 0, 0]) => {
  pads = [{ index: 0, connected: true, mapping: 'standard', axes, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }];
};

beforeEach(() => {
  win = new EventTarget();
  pads = [];
  called = [];
  menuOpen = false;
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('navigator', { getGamepads: () => pads });
  const note = (name: string) => () => { called.push(name); };
  const on: InputHandlers = {
    camera: note('camera'), pause: note('pause'), mute: note('mute'), practice: note('practice'), padPress: note('padPress'),
    menu: () => menuOpen, device: (d) => { called.push(d); }, blur: note('blur'), skip: note('skip'),
  };
  bindings = new Bindings();
  input = new Input(bindings, on);
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('held keys', () => {
  it('go on working when what was pressed so far is forgotten', () => {
    key('KeyW'); key('KeyJ'); send('mousedown', { button: 0 });
    expect(settle()).toMatchObject({ throttle: 1, boost: true });
    input.clear(); // a replay ended, or the game was resumed
    key('KeyW', { repeat: true });
    expect(settle()).toMatchObject({ throttle: 1, boost: true });
    up('KeyJ');
    expect(frame().boost).toBe(true); // by the mouse
    send('mouseup', { button: 0 });
    up('KeyW');
    expect(frame()).toMatchObject({ throttle: 0, boost: false });
  });

  it('drive after a menu closes, even if they were first pressed in it', () => {
    menuOpen = true;
    key('KeyW'); key('Space');
    expect(called).toEqual([]);
    menuOpen = false;
    input.clear();
    expect(settle()).toMatchObject({ throttle: 1, jump: false });
    up('KeyW');
    expect(frame().throttle).toBe(0);
  });

  it('do not carry a jump over', () => {
    key('Space');
    input.clear();
    for (let i = 0; i < 5; i++) expect(frame().jump).toBe(false);
    up('Space'); key('Space');
    expect(frame().jump).toBe(true);
  });

  it('are let go when the game loses focus', () => {
    key('KeyW'); send('mousedown', { button: 0 });
    send('blur', {});
    expect(settle()).toMatchObject({ throttle: 0, boost: false });
  });

  it('are let go with Command, which hides their release', () => {
    key('KeyW');
    key('MetaLeft', { metaKey: true });
    up('MetaLeft');
    expect(frame().throttle).toBe(0);
  });
});

describe('the device in use', () => {
  it('stays the keyboard while a worn stick rests off center', () => {
    plugIn([0.3, -0.25, 0, 0]);
    key('KeyW');
    expect(settle().throttle).toBe(1);
    expect(input.device).toBe('keyboard');
    // It trembles a little.
    for (const x of [0.35, 0.26, 0.38, 0.3]) { pads[0].axes = [x, -0.25]; frame(); }
    expect(input.device).toBe('keyboard');
    expect(called).not.toContain('gamepad');
  });

  it('stays the keyboard when another worn gamepad takes the place of the first', () => {
    plugIn();
    frame();
    plugIn([0.3, 0, 0, 0]);
    pads[0].index = 1;
    frame(); frame();
    expect(input.device).toBe('keyboard');
  });

  it('becomes the gamepad when its stick is pushed, however slowly', () => {
    plugIn([0.1, 0, 0, 0]);
    frame();
    for (let x = 0.1; x < 0.6; x += 0.005) { pads[0].axes = [x, 0]; frame(); }
    expect(input.device).toBe('gamepad');
    expect(frame().steer).toBeGreaterThan(0.3);
  });

  it('becomes the gamepad on a button, and the keyboard again on a key, even with the stick held', () => {
    plugIn();
    frame();
    button(7, 1);
    expect(frame().throttle).toBe(1);
    expect(input.device).toBe('gamepad');
    pads[0].axes = [1, 0];
    frame();
    key('KeyS');
    expect(settle().throttle).toBe(-1);
    expect(input.device).toBe('keyboard');
    // Letting go of the stick is not using it, but pushing it again is.
    for (let x = 1; x > 0; x -= 0.1) { pads[0].axes = [x, 0]; frame(); }
    pads[0].axes = [0, 0]; frame();
    expect(input.device).toBe('keyboard');
    pads[0].axes = [-0.6, 0]; frame();
    expect(input.device).toBe('gamepad');
  });
});

describe('skipping', () => {
  it('works with jump and with the confirm keys, wherever jump is', () => {
    bindings.setKey('jump', 'KeyT');
    for (const code of ['KeyT', 'Space', 'Enter']) {
      called = [];
      key(code); up(code);
      expect(called, code).toEqual(['skip']);
    }
    called = [];
    key('Space'); key('Space', { repeat: true });
    expect(called).toEqual(['skip']);
  });

  it('works with jump and with the confirm button, wherever jump is', () => {
    plugIn();
    frame();
    bindings.setButton('jump', 3);
    for (const i of [0, 3]) {
      called = [];
      button(i, 1); frame(); button(i, 0); frame();
      expect(called, `button ${i}`).toContain('skip');
    }
    called = [];
    menuOpen = true;
    button(0, 1); frame();
    expect(called).not.toContain('skip');
  });
});
