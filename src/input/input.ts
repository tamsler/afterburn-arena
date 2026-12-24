import type { Controls } from '../lan/messages';
import { neutralInput, type ControlInput } from '../sim/types';
import { hasButton, usableButton, type Action, type Bindings, type Device } from './bindings';
import { GamepadReader } from './gamepad';
import { Keyboard } from './keyboard';
import { PressLatch } from './latch';

export type MenuKey = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';

export interface InputHandlers {
  camera(): void;
  pause(): void;
  mute(): void;
  /** One of the two practice controls. */
  practice(which: 'primary' | 'secondary'): void;
  /** A gamepad button was pressed, which some browsers accept as permission to play sound. */
  padPress(): void;
  /** Return true if a menu used the key. */
  menu(key: MenuKey, repeat?: boolean): boolean;
  device(device: Device): void;
  /** The window lost focus or was hidden. */
  blur(): void;
  /** Jump or Enter was pressed, for skipping replays. Space and A may do something else during play. */
  skip(): void;
}

/** Someone waiting for the next key or button, which then does nothing else. */
export interface Capture {
  device: Device;
  /** Returns false to keep waiting. */
  take(control: string | number, character?: string): boolean;
  cancel(): void;
}

/** Menus always work with these, whatever the player has chosen for driving. */
const MENU_KEYS: Record<string, MenuKey> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right', Enter: 'confirm', Space: 'confirm', Escape: 'back',
};
const MENU_PAD: Partial<Record<number, MenuKey>> = { 0: 'confirm', 1: 'back', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const PAD_BACK = 1;

/** An open menu needs this control itself, so it cannot do its action there. */
export const usedByMenus = (b: Bindings, device: Device, a: Action): boolean =>
  device === 'keyboard' ? b.key(a) in MENU_KEYS : hasButton(a) && b.button(a) in MENU_PAD;

/** Collects keyboard and gamepad state. The device used last is the one that drives. */
export class Input {
  device: Device = 'keyboard';
  /** The browser reports a gamepad. */
  padConnected = false;
  private readonly keyboard: Keyboard;
  private readonly pad: GamepadReader;
  private readonly jump = new PressLatch();
  private mouseBoost = false;
  private padIndex = -1;
  private current: Omit<ControlInput, 'jump'> = neutralInput();
  private waiting: Capture | null = null;
  /** Keys that were captured and do nothing until they are let go. */
  private readonly spent = new Set<string>();

  constructor(private readonly bindings: Bindings, private readonly on: InputHandlers) {
    this.keyboard = new Keyboard(bindings);
    this.pad = new GamepadReader(bindings);
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => {
      this.spent.delete(e.code);
      if (this.keyboard.actions(e.code).includes('jump')) this.jump.release();
      this.keyboard.release(e.code);
      // macOS does not report keys that are let go while Command is held.
      if (/^Meta/.test(e.code)) { this.keyboard.clear(); this.jump.release(); }
    });
    window.addEventListener('mousedown', (e) => {
      this.cancel();
      if (e.button !== 0) return;
      this.use('keyboard');
      this.mouseBoost = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseBoost = false; });
    window.addEventListener('blur', () => this.leave());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.leave(); });
  }

  /** Give the next key or button to `capture` alone. */
  capture(capture: Capture): void { this.cancel(); this.waiting = capture; }

  /** Stop waiting for a key or button. */
  cancel(): void {
    const { waiting } = this;
    this.waiting = null;
    waiting?.cancel();
  }

  private leave(): void {
    this.cancel();
    this.clear();
    // Whatever is let go while the game is not looking goes unnoticed.
    this.keyboard.clear();
    this.mouseBoost = false;
    this.spent.clear();
    this.on.blur();
  }

  /** Forget what was pressed so far. Keys that are still held go on working, because they are not reported again. */
  clear(): void {
    this.jump.clear();
    this.current = neutralInput();
  }

  private use(device: Device): void {
    if (device === this.device) return;
    this.device = device;
    this.clear();
    if (device === 'keyboard') this.pad.rest();
    this.on.device(device);
  }

  /** A key was pressed while something waits for a control. */
  private captureKey(e: KeyboardEvent): void {
    // The key that started the wait may still be held.
    if (e.repeat) { e.preventDefault(); return; }
    // Leave shortcuts alone, but let the modifier itself be refused by name.
    if ((e.ctrlKey || e.metaKey || e.altKey) && !/^(Control|Meta|Alt)/.test(e.code)) return;
    e.preventDefault();
    this.spent.add(e.code);
    if (e.code === 'Escape') this.cancel();
    else if (this.waiting!.device === 'keyboard' && this.waiting!.take(e.code, e.key)) this.waiting = null;
  }

  private keyDown(e: KeyboardEvent): void {
    if (this.waiting) { this.captureKey(e); return; }
    if (this.spent.has(e.code)) { e.preventDefault(); return; }
    // Leave browser and system shortcuts alone.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const menuKey = MENU_KEYS[e.code];
    if (!menuKey && !this.keyboard.actions(e.code).length) return;
    this.use('keyboard');
    if (menuKey && this.on.menu(menuKey, e.repeat)) {
      // It does nothing else now, but drives if it is still held when play goes on.
      this.keyboard.press(e.code, e.repeat);
      e.preventDefault();
      return;
    }
    e.preventDefault();
    for (const action of this.keyboard.press(e.code, e.repeat)) this.act(action);
    if (e.code === 'Enter' && !e.repeat) this.on.skip();
  }

  private act(action: Action): void {
    if (action === 'jump') { this.jump.press(); this.on.skip(); }
    if (action === 'camera') this.on.camera();
    if (action === 'pause') this.on.pause();
    if (action === 'mute') this.on.mute();
    if (action === 'primary' || action === 'secondary') this.on.practice(action);
  }

  /** Read the devices. Call once per frame, before stepping the simulation. */
  poll(dt: number): void {
    const pads = navigator.getGamepads?.() ?? [];
    const pad = pads.find((p) => p && p.connected && p.mapping === 'standard') ?? pads.find((p) => p?.connected);
    this.padConnected = !!pad;
    if (pad) {
      if (pad.index !== this.padIndex) this.pad.rest();
      this.padIndex = pad.index;
      const fresh = this.pad.pressed(pad);
      if (fresh.buttons.length || fresh.firm.length || this.pad.moved(pad)) this.use('gamepad');
      if (fresh.buttons.length) this.on.padPress();
      if (this.waiting) {
        const { device } = this.waiting;
        if (device === 'keyboard' && fresh.buttons.includes(PAD_BACK)) this.cancel();
        const button = fresh.firm.find(usableButton);
        if (device === 'gamepad' && button !== undefined && this.waiting?.take(button)) this.waiting = null;
      } else {
        for (const button of fresh.buttons) {
          // An open menu comes first, so that its buttons work whatever they do during play.
          const key = MENU_PAD[button];
          if (key && this.on.menu(key)) continue;
          const action = this.bindings.onButton(button);
          if (action) this.act(action);
        }
        for (const direction of fresh.stick) this.on.menu(direction);
      }
      if (this.device === 'gamepad') {
        if (!this.pad.held(pad, 'jump')) this.jump.release();
        this.current = this.pad.read(pad);
        return;
      }
    } else {
      this.pad.rest();
      if (this.device === 'gamepad') this.use('keyboard');
    }
    this.current = this.keyboard.read(dt);
    if (this.mouseBoost) this.current.boost = true;
  }

  /** The controls as they are, for a simulation that runs elsewhere. */
  now(): Controls {
    return { input: this.current, presses: this.jump.presses, held: this.jump.held };
  }

  /** Controls for the next simulation step. */
  step(): ControlInput {
    return { ...this.current, jump: this.jump.step() };
  }
}
