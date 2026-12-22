import type { ControlInput } from '../sim/types';

/** Physical keys, so the layout is the same on any keyboard language. */
export const KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  rollLeft: ['KeyQ'],
  rollRight: ['KeyE'],
  jump: ['Space'],
  boost: ['KeyJ'],
  slide: ['KeyK'],
  camera: ['KeyL'],
  mute: ['KeyM'],
  primary: ['KeyR'],
  secondary: ['KeyF'],
  pause: ['Escape', 'KeyP'],
} as const;

export type KeyAction = keyof typeof KEYS;

const ACTION = new Map<string, KeyAction>();
for (const [action, codes] of Object.entries(KEYS)) for (const c of codes) ACTION.set(c, action as KeyAction);

export class Keyboard {
  private readonly down = new Set<string>();
  private axisSteer = 0;
  private axisPitch = 0;

  /** Returns the action for a new press, or null for repeats and unused keys. */
  press(code: string, repeat = false): KeyAction | null {
    const action = ACTION.get(code) ?? null;
    if (!action || repeat || this.down.has(code)) return null;
    this.down.add(code);
    return action;
  }

  release(code: string): void { this.down.delete(code); }
  clear(): void { this.down.clear(); this.axisSteer = this.axisPitch = 0; }
  uses(code: string): boolean { return ACTION.has(code); }
  held(action: KeyAction): boolean { return KEYS[action].some((c) => this.down.has(c)); }

  /** Keys are on or off, so steering and pitch are eased in to allow small corrections. */
  read(dt: number): Omit<ControlInput, 'jump'> {
    const n = (a: KeyAction, b: KeyAction) => (this.held(a) ? 1 : 0) - (this.held(b) ? 1 : 0);
    const drive = n('forward', 'back');
    this.axisSteer = ease(this.axisSteer, n('right', 'left'), dt, 9);
    this.axisPitch = ease(this.axisPitch, -drive, dt, 12);
    return {
      throttle: drive,
      steer: this.axisSteer,
      yaw: this.axisSteer,
      pitch: this.axisPitch,
      roll: n('rollRight', 'rollLeft'),
      boost: this.held('boost'),
      slide: this.held('slide'),
    };
  }
}

/** Move toward the target at a steady rate, but snap when letting go or reversing. */
function ease(value: number, target: number, dt: number, rate: number): number {
  if (target === 0) return 0;
  const from = value * target < 0 ? 0 : value;
  // Start partway, so that a tap has an immediate effect and dodges always register.
  const start = Math.abs(from) < 0.5 ? target * 0.5 : from;
  return target > 0 ? Math.min(target, start + rate * dt) : Math.max(target, start - rate * dt);
}
