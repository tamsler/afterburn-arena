import { neutralInput, type ControlInput } from '../sim/types';
import { GamepadReader, type PadAction } from './gamepad';
import { Keyboard, type KeyAction } from './keyboard';
import { PressLatch } from './latch';

export type Device = 'keyboard' | 'gamepad';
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
  /** Jump or confirm was pressed, for skipping replays. */
  skip(): void;
}

const MENU_KEYS: Record<string, MenuKey> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right', Enter: 'confirm', Space: 'confirm', Escape: 'back',
};
const MENU_PAD: Partial<Record<PadAction, MenuKey>> = {
  up: 'up', down: 'down', left: 'left', right: 'right', jump: 'confirm', boost: 'back',
};

/** Collects keyboard and gamepad state. The device used last is the one that drives. */
export class Input {
  device: Device = 'keyboard';
  /** The browser reports a gamepad. */
  padConnected = false;
  private readonly keyboard = new Keyboard();
  private readonly pad = new GamepadReader();
  private readonly jump = new PressLatch();
  private mouseBoost = false;
  private current: Omit<ControlInput, 'jump'> = neutralInput();

  constructor(private readonly on: InputHandlers) {
    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('keyup', (e) => {
      this.keyboard.release(e.code);
      if (e.code === 'Space') this.jump.release();
    });
    window.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.use('keyboard');
      this.mouseBoost = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseBoost = false; });
    window.addEventListener('blur', () => { this.clear(); this.on.blur(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.clear(); this.on.blur(); }
    });
  }

  clear(): void {
    this.keyboard.clear();
    this.mouseBoost = false;
    this.jump.clear();
    this.current = neutralInput();
  }

  private use(device: Device): void {
    if (device === this.device) return;
    this.device = device;
    this.clear();
    this.on.device(device);
  }

  private keyDown(e: KeyboardEvent): void {
    // Leave browser and system shortcuts alone.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const menuKey = MENU_KEYS[e.code];
    if (!menuKey && !this.keyboard.uses(e.code)) return;
    this.use('keyboard');
    if (menuKey && this.on.menu(menuKey, e.repeat)) { e.preventDefault(); return; }
    e.preventDefault();
    if (e.code === 'Enter' && !e.repeat) this.on.skip();
    const action = this.keyboard.press(e.code, e.repeat);
    if (action) this.act(action);
  }

  private act(action: KeyAction): void {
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
      const fresh = this.pad.pressed(pad);
      if (this.pad.active(pad)) this.use('gamepad');
      if (fresh.length) this.on.padPress();
      for (const action of fresh) {
        if (action === 'pause') { this.on.pause(); continue; }
        if (action === 'mute') { this.on.mute(); continue; }
        if (action === 'primary' || action === 'secondary') { this.on.practice(action); continue; }
        const key = MENU_PAD[action];
        if (key && this.on.menu(key)) continue;
        if (action === 'jump') { this.jump.press(); this.on.skip(); }
        if (action === 'camera') this.on.camera();
      }
      if (this.device === 'gamepad') {
        if (!this.pad.held(pad, 'jump')) this.jump.release();
        this.current = this.pad.read(pad);
        return;
      }
    } else if (this.device === 'gamepad') {
      this.use('keyboard');
    }
    this.current = this.keyboard.read(dt);
    if (this.mouseBoost) this.current.boost = true;
  }

  /** Controls for the next simulation step. */
  step(): ControlInput {
    return { ...this.current, jump: this.jump.step() };
  }
}
