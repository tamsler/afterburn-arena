import type { ControlInput } from '../sim/types';
import { Bindings, type PadAction } from './bindings';

const DEADZONE = 0.16;

/** Ignore small stick movement, then use the full remaining range. */
export function deadzone(x: number): number {
  const a = Math.abs(x);
  return a < DEADZONE ? 0 : Math.sign(x) * Math.min(1, (a - DEADZONE) / (0.97 - DEADZONE));
}

export interface PadLike { buttons: readonly { pressed: boolean; value: number }[]; axes: readonly number[] }

export type Direction = 'up' | 'down' | 'left' | 'right';

/** What was pressed since the last look. */
export interface Fresh {
  buttons: number[];
  /** Buttons pressed at least halfway, which matters for triggers. */
  firm: number[];
  /** The stick also works as arrows in menus. */
  stick: Direction[];
}

export class GamepadReader {
  private before: Fresh = { buttons: [], firm: [], stick: [] };
  /** Where the stick is while nobody uses it. A worn one does not return to the middle. */
  private idle: number[] | null = null;

  constructor(private readonly bindings = new Bindings()) {}

  /** Call once per frame. */
  pressed(pad: PadLike): Fresh {
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    const all = pad.buttons.map((_, i) => i);
    const now: Fresh = {
      buttons: all.filter((i) => pad.buttons[i].pressed),
      firm: all.filter((i) => pad.buttons[i].value > 0.5),
      stick: (['up', 'down', 'left', 'right'] as const).filter((_, i) => [y < -0.6, y > 0.6, x < -0.6, x > 0.6][i]),
    };
    const { before } = this;
    this.before = now;
    return {
      buttons: now.buttons.filter((i) => !before.buttons.includes(i)),
      firm: now.firm.filter((i) => !before.firm.includes(i)),
      stick: now.stick.filter((d) => !before.stick.includes(d)),
    };
  }

  /** Take the stick to be at rest wherever it is at the next look. */
  rest(): void { this.idle = null; }

  /** The stick was moved away from where it rests. Call once per frame. */
  moved(pad: PadLike): boolean {
    const now = [pad.axes[0] ?? 0, pad.axes[1] ?? 0];
    const { idle } = this;
    // It may have been held when it was taken to be at rest, so follow it back toward the middle.
    this.idle = now.map((a, i) => (idle && Math.abs(idle[i]) < Math.abs(a) ? idle[i] : a));
    return now.some((a, i) => deadzone(a) !== 0 && Math.abs(a - this.idle![i]) > DEADZONE);
  }

  held(pad: PadLike, action: PadAction): boolean { return pad.buttons[this.bindings.button(action)]?.pressed ?? false; }

  read(pad: PadLike): Omit<ControlInput, 'jump'> {
    const value = (a: PadAction) => pad.buttons[this.bindings.button(a)]?.value ?? 0;
    const x = deadzone(pad.axes[0] ?? 0);
    const y = deadzone(pad.axes[1] ?? 0);
    const slide = this.held(pad, 'slide');
    const shoulder = (this.held(pad, 'rollRight') ? 1 : 0) - (this.held(pad, 'rollLeft') ? 1 : 0);
    return {
      throttle: value('forward') - value('back'),
      steer: x,
      // Holding powerslide in the air turns the stick into a roll control.
      yaw: slide ? 0 : x,
      roll: slide ? x : shoulder,
      pitch: y, // pulling the stick back raises the nose
      throttlePitch: 0,
      boost: this.held(pad, 'boost'),
      slide,
    };
  }
}
