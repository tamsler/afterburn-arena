/** Which key and which gamepad button does what. The player can change both. */

export type Device = 'keyboard' | 'gamepad';

interface ActionInfo {
  label: string;
  /** Default physical key, so the layout is the same on any keyboard language. */
  key: string;
  /** Default button of the standard gamepad mapping, or what does it if that cannot be changed. */
  pad: number | string;
}

/** Everything a player can do, in the order of the Controls screen. */
export const ACTIONS = {
  forward: { label: 'Drive forward', key: 'KeyW', pad: 7 },
  back: { label: 'Reverse', key: 'KeyS', pad: 6 },
  left: { label: 'Steer left', key: 'KeyA', pad: 'Left stick' },
  right: { label: 'Steer right', key: 'KeyD', pad: 'Left stick' },
  jump: { label: 'Jump, double jump', key: 'Space', pad: 0 },
  boost: { label: 'Boost', key: 'KeyJ', pad: 1 },
  slide: { label: 'Powerslide', key: 'KeyK', pad: 2 },
  noseDown: { label: 'Nose down, forward flip', key: 'KeyW', pad: 'Left stick' },
  noseUp: { label: 'Nose up, backward flip', key: 'KeyS', pad: 'Left stick' },
  rollLeft: { label: 'Roll left in the air', key: 'KeyQ', pad: 4 },
  rollRight: { label: 'Roll right in the air', key: 'KeyE', pad: 5 },
  camera: { label: 'Ball camera', key: 'KeyL', pad: 3 },
  mute: { label: 'Sound on or off', key: 'KeyM', pad: 8 },
  pause: { label: 'Pause', key: 'KeyP', pad: 9 },
  primary: { label: 'Practice: reset, or restart a shot', key: 'KeyR', pad: 13 },
  secondary: { label: 'Practice: bring the ball, or skip a shot', key: 'KeyF', pad: 12 },
} as const satisfies Record<string, ActionInfo>;

export type Action = keyof typeof ACTIONS;
export type PadAction = { [A in Action]: (typeof ACTIONS)[A]['pad'] extends number ? A : never }[Action];

const ALL = Object.keys(ACTIONS) as Action[];
export const hasButton = (a: Action): a is PadAction => typeof ACTIONS[a].pad === 'number';
const PAD_ALL = ALL.filter(hasButton);

/** Driving and pitching may share a key with each other, but not within their own group. */
const isDrive = (a: Action) => a === 'forward' || a === 'back';
const isPitch = (a: Action) => a === 'noseDown' || a === 'noseUp';

const BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick press', 'Right stick press', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];

const KEY_NAMES: Record<string, string> = {
  Space: 'Space', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow',
  ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`', Comma: ',', Period: '.', Slash: '/',
  IntlBackslash: '<', IntlRo: 'Ro', IntlYen: '¥', Backspace: 'Backspace', Insert: 'Insert', Delete: 'Delete',
  Home: 'Home', End: 'End', PageUp: 'Page up', PageDown: 'Page down',
  NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /',
  NumpadDecimal: 'Num .', NumpadComma: 'Num ,', NumpadEqual: 'Num =',
};
for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') KEY_NAMES[`Key${c}`] = c;
for (const c of '0123456789') { KEY_NAMES[`Digit${c}`] = c; KEY_NAMES[`Numpad${c}`] = `Num ${c}`; }

/** Left out are keys that browsers, systems or the menus need, such as Ctrl, Alt, Tab, Enter and Esc. */
export const usableKey = (code: unknown): code is string => typeof code === 'string' && Object.hasOwn(KEY_NAMES, code);
export const usableButton = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) < BUTTONS.length;

/** The character on the player's own keyboard, if the key has one. */
function printed(code: string, character: unknown): string | null {
  // The number pad has the same characters as other keys, so it keeps its own names.
  if (typeof character !== 'string' || code.startsWith('Numpad') || !/^[\p{L}\p{N}\p{P}\p{S}]$/u.test(character)) return null;
  const upper = character.toUpperCase();
  return [...upper].length === 1 ? upper : character;
}

/** Keys that work besides the chosen ones, unless the player gives them an action of their own. */
const EXTRA: Record<string, { action: Action; sign: string }> = {
  ArrowUp: { action: 'forward', sign: '↑' }, ArrowDown: { action: 'back', sign: '↓' },
  ArrowLeft: { action: 'left', sign: '←' }, ArrowRight: { action: 'right', sign: '→' },
  Escape: { action: 'pause', sign: 'Esc' },
};

/** What came of choosing a control: other actions that moved in exchange, or the one that was in the way. */
export type Outcome = { ok: true; moved: Action[] } | { ok: false; blocked: Action };

/** Where the choices are stored. */
export const CONTROLS_KEY = 'afterburn-arena:controls';

export class Bindings {
  private keys!: Record<Action, string>;
  private pad!: Record<PadAction, number>;
  /** Characters printed on keys that the player has pressed on the Controls screen. */
  private names!: Record<string, string>;

  constructor() { this.reset(); }

  reset(): void {
    this.keys = Object.fromEntries(ALL.map((a) => [a, ACTIONS[a].key])) as Record<Action, string>;
    this.pad = Object.fromEntries(PAD_ALL.map((a) => [a, ACTIONS[a].pad])) as Record<PadAction, number>;
    this.names = {};
  }

  key(a: Action): string { return this.keys[a]; }
  button(a: PadAction): number { return this.pad[a]; }

  /** All actions of a key. Only driving and pitching can be two at once. */
  onKey(code: string): Action[] { return ALL.filter((a) => this.keys[a] === code); }
  onButton(n: number): PadAction | undefined { return PAD_ALL.find((a) => this.pad[a] === n); }

  /** All actions of a key, chosen or extra. */
  actions(code: string): Action[] {
    const chosen = this.onKey(code);
    const extra = Object.hasOwn(EXTRA, code) ? EXTRA[code].action : null;
    if (chosen.length || !extra) return chosen;
    // An arrow does what the driving key does, which may include pitch.
    return isDrive(extra) ? this.onKey(this.keys[extra]) : [extra];
  }

  /** The key that does the same as the chosen one, or nothing if there is none. */
  extra(a: Action): string {
    const code = Object.keys(EXTRA).find((c) => this.keys[a] !== c && this.actions(c).includes(a));
    return code ? EXTRA[code].sign : '';
  }

  /** The name of an action's control, for display. */
  label(device: Device, a: Action): string {
    if (device === 'gamepad') return hasButton(a) ? BUTTONS[this.pad[a]] : String(ACTIONS[a].pad);
    const code = this.keys[a];
    return this.names[code] ?? KEY_NAMES[code];
  }

  /** Put an action on a key. Whatever is there takes the old key, so that no action is ever without one. */
  setKey(a: Action, code: string, character?: string): Outcome {
    const old = this.keys[a];
    const there = this.onKey(code);
    let moved: Action[] = [];
    if (code !== old) {
      if (isPitch(a)) {
        const taken = there.find((o) => !isDrive(o) && !isPitch(o));
        // The old key must stay with driving, so it cannot be handed on.
        if (taken && this.onKey(old).some(isDrive)) return { ok: false, blocked: taken };
        moved = there.filter((o) => !isDrive(o));
        this.keys[a] = code;
      } else {
        // Pitch that shares the old key moves along. A driving key can join a pitch key that is on its own.
        const along = this.onKey(old);
        const join = isDrive(a) && along.length === 1 && there.every(isPitch);
        for (const o of along) this.keys[o] = code;
        moved = join ? [] : there;
      }
      for (const o of moved) this.keys[o] = old;
    }
    const name = printed(code, character);
    if (name) this.names[code] = name;
    return { ok: true, moved };
  }

  setButton(a: PadAction, n: number): Outcome {
    const other = this.onButton(n);
    if (!other || other === a) { this.pad[a] = n; return { ok: true, moved: [] }; }
    this.pad[other] = this.pad[a];
    this.pad[a] = n;
    return { ok: true, moved: [other] };
  }

  /** Load the player's choices. Anything missing, invalid or blocked falls back. */
  static load(): Bindings {
    const b = new Bindings();
    try { b.restore(JSON.parse(localStorage.getItem(CONTROLS_KEY) ?? '{}')); } catch { /* Storage is blocked or damaged: use the defaults. */ }
    return b;
  }

  /** Take over what was chosen in another tab, so that a later change here does not undo it. */
  adopt(stored: string | null): void {
    try {
      const saved = JSON.parse(stored ?? 'null');
      if (!saved?.keys || !saved.pad) return;
      this.reset();
      this.restore(saved);
    } catch { /* Damaged: keep what is in use. */ }
  }

  /**
   * Choices are made again one at a time, so damaged ones can only lead to another set that works.
   * Driving goes first because pitch moves along with it, and pitch last because it can be refused.
   */
  private restore(saved: { keys?: Record<string, unknown>; pad?: Record<string, unknown>; names?: Record<string, unknown> } | null): void {
    const order = [...ALL.filter(isDrive), ...ALL.filter((a) => !isDrive(a) && !isPitch(a)), ...ALL.filter(isPitch)];
    for (const a of order) {
      const code = saved?.keys?.[a];
      if (usableKey(code)) this.setKey(a, code);
    }
    for (const a of PAD_ALL) {
      const n = saved?.pad?.[a];
      if (usableButton(n)) this.setButton(a, n);
    }
    for (const code of Object.values(this.keys)) {
      const name = printed(code, saved?.names?.[code]);
      if (name) this.names[code] = name;
    }
  }

  save(): void {
    const { keys, pad, names } = this;
    try { localStorage.setItem(CONTROLS_KEY, JSON.stringify({ keys, pad, names })); } catch { /* Kept until the page is closed. */ }
  }
}
