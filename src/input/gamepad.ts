import type { ControlInput } from '../sim/types';

/** Button numbers of the standard gamepad mapping. */
export const PAD = {
  jump: 0, boost: 1, slide: 2, camera: 3, rollLeft: 4, rollRight: 5, brake: 6, throttle: 7,
  mute: 8, pause: 9, up: 12, down: 13, left: 14, right: 15,
  // The D-pad again, under names that the stick does not share.
  primary: 13, secondary: 12,
} as const;

export type PadAction = keyof typeof PAD;

const DEADZONE = 0.16;

/** Ignore small stick movement, then use the full remaining range. */
export function deadzone(x: number): number {
  const a = Math.abs(x);
  return a < DEADZONE ? 0 : Math.sign(x) * Math.min(1, (a - DEADZONE) / (0.97 - DEADZONE));
}

export interface PadLike { buttons: readonly { pressed: boolean; value: number }[]; axes: readonly number[] }

export class GamepadReader {
  private previous = new Set<PadAction>();

  /** Actions pressed since the last call. Call once per frame. */
  pressed(pad: PadLike): PadAction[] {
    const now = new Set<PadAction>();
    for (const [name, i] of Object.entries(PAD)) if (pad.buttons[i]?.pressed) now.add(name as PadAction);
    // The stick also works as arrows in menus.
    const x = pad.axes[0] ?? 0;
    const y = pad.axes[1] ?? 0;
    if (y < -0.6) now.add('up');
    if (y > 0.6) now.add('down');
    if (x < -0.6) now.add('left');
    if (x > 0.6) now.add('right');
    const fresh = [...now].filter((a) => !this.previous.has(a));
    this.previous = now;
    return fresh;
  }

  active(pad: PadLike): boolean {
    return pad.buttons.some((b) => b.pressed || b.value > 0.3) || pad.axes.slice(0, 2).some((a) => deadzone(a) !== 0);
  }

  held(pad: PadLike, action: PadAction): boolean { return pad.buttons[PAD[action]]?.pressed ?? false; }

  read(pad: PadLike): Omit<ControlInput, 'jump'> {
    const value = (a: PadAction) => pad.buttons[PAD[a]]?.value ?? 0;
    const x = deadzone(pad.axes[0] ?? 0);
    const y = deadzone(pad.axes[1] ?? 0);
    const slide = this.held(pad, 'slide');
    const shoulder = (this.held(pad, 'rollRight') ? 1 : 0) - (this.held(pad, 'rollLeft') ? 1 : 0);
    return {
      throttle: value('throttle') - value('brake'),
      steer: x,
      // Holding powerslide in the air turns the stick into a roll control.
      yaw: slide ? 0 : x,
      roll: slide ? x : shoulder,
      pitch: y, // pulling the stick back raises the nose
      boost: this.held(pad, 'boost'),
      slide,
    };
  }
}
