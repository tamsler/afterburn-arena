import type { ControlInput } from '../sim/types';
import { Bindings, type Action } from './bindings';

/** Keys that work besides the chosen ones, unless the player gives them an action of their own. */
const EXTRA: Record<string, Action> = {
  ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right', Escape: 'pause',
};

export class Keyboard {
  private readonly down = new Set<string>();
  private axisSteer = 0;
  private axisPitch = 0;

  constructor(private readonly bindings = new Bindings()) {}

  /** All actions of a key, chosen or extra. */
  actions(code: string): Action[] {
    const chosen = this.bindings.onKey(code);
    const extra = EXTRA[code];
    if (chosen.length || !extra) return chosen;
    // An arrow does what the driving key does, which may include pitch.
    return extra === 'forward' || extra === 'back' ? this.bindings.onKey(this.bindings.key(extra)) : [extra];
  }

  /** Returns the actions of a new press, or none for repeats and unused keys. */
  press(code: string, repeat = false): Action[] {
    if (repeat || this.down.has(code)) return [];
    const actions = this.actions(code);
    if (actions.length) this.down.add(code);
    return actions;
  }

  release(code: string): void { this.down.delete(code); }
  clear(): void { this.down.clear(); this.axisSteer = this.axisPitch = 0; }

  /** Keys are on or off, so steering and pitch are eased in to allow small corrections. */
  read(dt: number): Omit<ControlInput, 'jump'> {
    const pressed = [...this.down].map((code) => this.actions(code));
    const held = new Set(pressed.flat());
    const n = (a: Action, b: Action, of = held) => (of.has(a) ? 1 : 0) - (of.has(b) ? 1 : 0);
    const throttle = new Set(pressed.filter((a) => a.includes('forward')).flat());
    // A pitch key of its own comes before pitch that is only a side effect of driving.
    const own = new Set(pressed.filter((a) => a.length === 1).flat());
    const pitch = n('noseUp', 'noseDown', own) || n('noseUp', 'noseDown');
    this.axisSteer = ease(this.axisSteer, n('right', 'left'), dt, 9);
    this.axisPitch = ease(this.axisPitch, pitch, dt, 12);
    return {
      throttle: n('forward', 'back'),
      steer: this.axisSteer,
      yaw: this.axisSteer,
      pitch: this.axisPitch,
      throttlePitch: n('noseUp', 'noseDown', throttle),
      roll: n('rollRight', 'rollLeft'),
      boost: held.has('boost'),
      slide: held.has('slide'),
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
