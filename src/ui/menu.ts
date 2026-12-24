import { ACCENTS, BLASTS, BODIES, PAINTS, TRAILS } from '../looks';
import { ARENAS } from '../arenas';
import { CHOICES, type Settings } from '../settings';
import type { MatchState } from '../sim/types';
import { ACTIONS, hasButton, usableKey, type Action, type Bindings, type Device, type Outcome } from '../input/bindings';
import { usedByMenus, type Capture, type MenuKey } from '../input/input';
import type { Bests } from '../bests';
import { PACKS, type PackId } from '../practice/shots';
import type { Training } from '../practice/training';
import type { LanState } from '../lan/client';
import { COMMIT, LAN, NOTES_URL, VERSION } from '../version';
import type { Kind } from './hud';

export type Screen = 'main' | 'settings' | 'controls' | 'pause' | 'results' | 'training' | 'pack' | 'car' | 'lan';

export interface MenuActions {
  play(): void;
  /** Join a match between two people. Only offered by a server at home. Also tries again. */
  together(): void;
  free(): void;
  train(pack: PackId): void;
  /** Leave a finished pack to choose another. */
  packs(): void;
  resume(): void;
  restart(): void;
  quit(): void;
  change(settings: Settings, key: keyof Settings): void;
  /** A screen has opened. */
  screen(name: Screen): void;
  /** The setting of the row in focus, or nothing if the row is a button. */
  focus(key: keyof Settings | undefined): void;
  /** Wait for the next key or button. */
  capture(capture: Capture): void;
  /** Stop waiting for a control. */
  release(): void;
  sound(name: 'menuMove' | 'menuChange' | 'menuPick' | 'menuBack'): void;
}

/** What the menu says about sound: nothing, that it is off, or that the browser is waiting for a key or click. */
export type SoundNote = '' | 'muted' | 'blocked';

interface Row {
  label: string;
  /** A button when set. */
  go?: () => void;
  /** A list of values to step through when set. */
  key?: keyof Settings;
  /** A row of the controls table when set. */
  action?: Action;
  primary?: boolean;
  /** Shown at the right end of a button. */
  note?: string;
}

const LABEL: { [K in keyof Settings]: (v: Settings[K]) => string } = {
  arena: (v) => ARENAS[v],
  size: (v) => ({ standard: 'Standard', large: 'Large' })[v],
  quality: (v) => ({ low: 'Low', medium: 'Medium', high: 'High' })[v],
  shake: (v) => (v ? 'On' : 'Off'),
  fov: (v) => `${v}°`,
  distance: (v) => `${v.toFixed(1)} m`,
  minutes: (v) => `${v} min`,
  volume: (v) => (v ? `${v}%` : 'Off'),
  crowd: (v) => (v ? `${v}%` : 'Off'),
  muted: (v) => (v ? 'Yes' : 'No'),
  freeBoost: (v) => (v === 'unlimited' ? 'Unlimited' : 'Normal'),
  mode: (v) => `${v}v${v}`,
  difficulty: (v) => ({ rookie: 'Rookie', pro: 'Pro', ace: 'Ace' })[v],
  body: (v) => BODIES[v],
  paint: (v) => PAINTS[v].name,
  accent: (v) => ACCENTS[v].name,
  trail: (v) => TRAILS[v],
  blast: (v) => BLASTS[v],
};

const ROWS = Object.keys(ACTIONS) as Action[];
const DEVICES = ['keyboard', 'gamepad'] as const;
const RESET = 'Reset to defaults';
const NOTE = 'To change a key, select it with Enter or a click, then press the new one. To flip, hold a direction and jump in the air. The left mouse button also boosts. On a gamepad, hold powerslide in the air to roll.';

const NO_PADS = 'If a gamepad does nothing, this browser may not allow it at this address. Try Chrome then.';

/** A session keeps the size it started with. */
const SIZE_LATER = 'A new arena size applies from the next start.';
const SIZE_ORANGE = 'Against another person, the Blue player chooses arena size and match length.';
const SIZE_TRAINING = 'Training always uses the Standard size.';

/** Only for the mouse: a key pressed on it would also choose the row in focus. */
const VERSION_LINK = `<a class="version" href="${NOTES_URL}" target="_blank" rel="noopener" tabindex="-1" title="What is new${COMMIT && ` (build ${COMMIT})`}">v${VERSION}</a>`;

/** Milliseconds for which a screen that comes up in the middle of play ignores all keys. */
const GUARD = 600;

/** All full-screen menus. Works the same with mouse, keyboard and gamepad. */
export class Menu {
  screen: Screen | null = null;
  private rows: Row[] = [];
  private index = 0;
  private parent: Screen = 'main';
  private results = '';
  /** Until this time, keys do nothing. */
  private guarded = 0;
  /** No key has been pressed anew since then, so one that repeats is still held from driving. */
  private driving = false;
  /** The column of the controls table in focus. */
  private column: Device = 'keyboard';
  /** A control is being chosen, so nothing else in the menu reacts. */
  private waiting = false;
  /** "Reset to defaults" was pressed once. */
  private sure = false;
  private device: Device = 'keyboard';
  /** What the pause menu belongs to. */
  kind: Kind | 'lan' = 'match';
  /** What there is to say about a match between two people, and the button that may help. */
  private news = '';
  private help: Row[] = [];
  /** The player is Orange in a match between two people. */
  orange = false;
  /** Who has paused, when it was not this player. */
  pausedBy = '';
  private rematch = '';

  constructor(private readonly root: HTMLElement, private readonly settings: Settings, private readonly bests: Bests, private readonly bindings: Bindings, private readonly on: MenuActions) {
    root.addEventListener('mousedown', (e) => e.preventDefault()); // keep keyboard focus on the game
    root.addEventListener('mousemove', (e) => {
      const i = this.rowAt(e.target);
      if (i === null || this.waiting) return;
      const { action } = this.rows[i];
      const column = this.columnAt(e.target) ?? (action && !hasButton(action) ? 'keyboard' : this.column);
      if (i === this.index && column === this.column) return;
      this.index = i;
      this.column = column;
      this.mark();
      this.on.sound('menuMove');
    });
    root.addEventListener('click', (e) => {
      const i = this.rowAt(e.target);
      if (i === null) return;
      // The mouse boosts as well. A result can be clicked at once, as it does not depend on another player.
      if ((this.screen === 'pause' || this.screen === 'lan') && performance.now() < this.guarded) return;
      this.index = i;
      if (this.rows[i].action) {
        const column = this.columnAt(e.target);
        if (column) { this.column = column; this.wait(); }
        return;
      }
      const step = (e.target as HTMLElement).closest<HTMLElement>('[data-step]')?.dataset.step;
      if (this.rows[i].key) this.step(step === '-1' ? -1 : 1);
      else this.choose(this.rows[i]);
    });
  }

  private rowAt(target: EventTarget | null): number | null {
    const row = (target as HTMLElement | null)?.closest<HTMLElement>('[data-row]');
    return row ? Number(row.dataset.row) : null;
  }

  /** The column of a control that can be changed. */
  private columnAt(target: EventTarget | null): Device | null {
    return ((target as HTMLElement | null)?.closest<HTMLElement>('button[data-device]')?.dataset.device as Device | undefined) ?? null;
  }

  /** The middle of the space beside the panel, from -1 at the left edge of the window to 1 at the right. */
  get free(): number {
    const edge = this.root.querySelector('.panel')?.getBoundingClientRect().right ?? 0;
    const width = window.innerWidth;
    return width - edge < 320 ? 0 : edge / width;
  }

  setDevice(device: Device): void { this.device = device; this.root.dataset.device = device; }
  setSoundNote(note: SoundNote): void { if (this.root.dataset.sound !== note) this.root.dataset.sound = note; }

  private choose(row: Row): void {
    this.on.sound(row.label === 'Back' ? 'menuBack' : 'menuPick');
    row.go?.();
  }

  /** `sudden` says that the player may still be driving, and did not ask for this screen. */
  open(screen: Screen, sudden = screen === 'results' || screen === 'pack'): void {
    this.release();
    if (screen === 'main' || screen === 'pause') this.parent = screen;
    this.screen = screen;
    this.guarded = sudden ? performance.now() + GUARD : 0;
    this.driving = sudden;
    this.index = 0;
    this.sure = false;
    this.column = this.device;
    const back: Row = { label: 'Back', go: () => this.open(this.parent) };
    this.rows = {
      main: [
        { label: 'Play', go: () => this.on.play(), primary: true },
        { label: 'Mode', key: 'mode' as const },
        { label: 'Bots', key: 'difficulty' as const },
        ...(LAN ? [{ label: 'Two players', go: () => this.on.together() }] : []),
        { label: 'Free play', go: () => this.on.free() },
        { label: 'Training', go: () => this.open('training') },
        { label: 'Your car', go: () => this.open('car') },
        { label: 'Settings', go: () => this.open('settings') },
        { label: 'Controls', go: () => this.open('controls') },
      ],
      car: [
        { label: 'Body', key: 'body' as const },
        { label: 'Paint', key: 'paint' as const },
        { label: 'Accent', key: 'accent' as const },
        { label: 'Boost trail', key: 'trail' as const },
        { label: 'Goal explosion', key: 'blast' as const },
        back,
      ],
      training: [
        ...Object.values(PACKS).map(({ id, name, shots }): Row => ({
          label: name, go: () => this.on.train(id),
          note: this.bests[id] === undefined ? `${shots.length} shots` : `Best ${this.bests[id]} of ${shots.length}`,
        })),
        back,
      ],
      pack: [
        { label: 'Try again', go: () => this.on.restart(), primary: true },
        { label: 'Other packs', go: () => this.on.packs() },
        { label: 'Main menu', go: () => this.on.quit() },
      ],
      pause: [
        { label: 'Resume', go: () => this.on.resume(), primary: true },
        ...(this.kind === 'lan' ? [] : [this.kind === 'free' ? { label: 'Boost', key: 'freeBoost' as const }
          : { label: this.kind === 'training' ? 'Restart pack' : 'Restart match', go: () => this.on.restart() }]),
        { label: 'Settings', go: () => this.open('settings') },
        { label: 'Controls', go: () => this.open('controls') },
        { label: LAN && this.kind === 'lan' ? 'Leave match' : 'Quit to menu', go: () => this.on.quit() },
      ],
      settings: [
        { label: 'Arena', key: 'arena' as const },
        { label: 'Arena size', key: 'size' as const },
        { label: 'Volume', key: 'volume' as const },
        { label: 'Crowd volume', key: 'crowd' as const },
        { label: 'Graphics', key: 'quality' as const },
        { label: 'Camera shake', key: 'shake' as const },
        { label: 'Field of view', key: 'fov' as const },
        { label: 'Camera distance', key: 'distance' as const },
        { label: 'Match length', key: 'minutes' as const },
        back,
      ],
      controls: [
        ...ROWS.map((action): Row => ({ label: ACTIONS[action].label, action })),
        { label: RESET, go: () => this.reset() },
        back,
      ],
      results: [
        { label: 'Rematch', go: () => this.on.restart(), primary: true, note: this.kind === 'lan' ? this.rematch : '' },
        { label: 'Main menu', go: () => this.on.quit() },
      ],
      lan: [...this.help, { label: 'Main menu', go: () => this.on.quit() }],
    }[screen];
    this.on.screen(screen);
    this.draw();
  }

  /** Say where a match between two people stands, when it cannot be played now. `begun` is set in the middle of a match. */
  showLan(state: LanState, addresses: string[], begun: boolean): void {
    if (!LAN) return;
    const where = addresses.length
      ? `<p>On the other computer, in the same network, open</p>${addresses.map((a) => `<p class="address">${a}</p>`).join('')}<p>and choose <b>Two players</b> there. If the page does not open, the firewall of the computer that runs the server may be blocking it.</p>`
      : '<p>The computer that runs the server is not connected to a network.</p>';
    const retry: Row = { label: 'Try again', go: () => this.on.together(), primary: true };
    const [heading, text, help] = ({
      connecting: ['Joining', '<p>Looking for the match on the server.</p>'],
      waiting: begun
        ? ['The other player left', `<p>The match goes on when somebody takes their place.</p>${where}`]
        : ['Waiting for the other player', where],
      full: ['The match is full', '<p>Two people are playing already.</p>', retry],
      outdated: ['Reload the page', '<p>The server has another version of the game than this page.</p>', { label: 'Reload', go: () => location.reload(), primary: true }],
      lost: ['Connection lost', '<p>The server has been stopped or cannot be reached.</p>', retry],
      playing: ['', ''], paused: ['', ''],
    } satisfies Record<LanState, [string, string, Row?]> as Record<LanState, [string, string, Row?]>)[state];
    this.news = `<h2>${heading}</h2>${text}`;
    this.help = help ? [help] : [];
    this.open('lan', begun);
  }

  /** Say at the results who wants a rematch. */
  setRematch(note: string): void {
    if (!LAN) return;
    this.rematch = note;
    if (this.screen !== 'results') return;
    this.rows[0].note = note;
    this.root.querySelector('[data-row="0"]')!.outerHTML = this.row(this.rows[0], 0);
    this.mark();
  }

  /** The screen goes away, perhaps because of the other player, while it waits for a new control. */
  private release(): void {
    if (!this.waiting) return;
    this.waiting = false;
    this.on.release();
  }

  close(): void { this.release(); this.screen = null; this.root.hidden = true; this.root.replaceChildren(); }

  showResults(m: MatchState, names: string[], player: number): void {
    const won = m.winner === m.cars[player].team;
    const rows = m.cars
      .map((c) => ({ c, s: m.stats[c.id] }))
      .sort((a, b) => a.c.team - b.c.team)
      .map(({ c, s }) => `<tr class="${c.team === 0 ? 'blue' : 'orange'}${c.id === player ? ' me' : ''}"><th scope="row">${names[c.id]}</th><td>${s.goals}</td><td>${s.shots}</td><td>${s.saves}</td><td>${s.demos}</td></tr>`)
      .join('');
    this.results = `
      <h2 class="${won ? 'win' : 'loss'}">${won ? 'Victory' : 'Defeat'}</h2>
      <p class="final"><b class="blue">${m.score[0]}</b><span>${m.overtime ? 'after overtime' : 'final score'}</span><b class="orange">${m.score[1]}</b></p>
      <table><thead><tr><th scope="col">Player</th><th scope="col">Goals</th><th scope="col">Shots</th><th scope="col">Saves</th><th scope="col">Demos</th></tr></thead><tbody>${rows}</tbody></table>`;
    this.open('results');
  }

  /** The result of a training pack. */
  showPack(t: Training, newBest: boolean): void {
    const total = t.pack.shots.length;
    this.results = `
      <h2>${t.pack.name}</h2>
      <p class="outcome">${t.score} of ${total} made on the first try${newBest ? '. <b>New best!</b>' : ''}</p>
      <ol class="shots">${t.pack.shots.map((s, i) => `<li class="${t.results[i] ? 'made' : ''}">${s.name}<span>${t.results[i] ? 'Made' : 'Not yet'}</span></li>`).join('')}</ol>`;
    this.open('pack');
  }

  private draw(): void {
    const heading = {
      main: '<h1><span>Afterburn</span> <em>Arena</em></h1>',
      pause: `<h2>Paused</h2>${LAN && this.pausedBy ? `<p class="by">${this.pausedBy} paused the match.</p>` : ''}`, settings: '<h2>Settings</h2>',
      controls: `<h2>Controls</h2><table class="keys"><thead><tr><th scope="col">Action</th><th scope="col">Keyboard</th><th scope="col">Gamepad</th></tr></thead><tbody>${
        ROWS.map((a, i) => `<tr data-row="${i}"><th scope="row">${ACTIONS[a].label}</th>${DEVICES.map((d) => `<td>${this.cell(a, d)}</td>`).join('')}</tr>`).join('')}</tbody></table>
        <p class="status" aria-live="polite"></p>`,
      training: '<h2>Training</h2>',
      car: '<h2>Your car</h2>',
      results: this.results,
      lan: this.news,
      pack: this.results,
    }[this.screen!];
    this.root.hidden = false;
    this.root.dataset.screen = this.screen!;
    this.root.innerHTML = `<div class="panel">${heading}<div class="rows">${this.rows.map((r, i) => (r.action ? '' : this.row(r, i))).join('')}</div>${this.screen === 'settings' && this.parent === 'pause' ? `<p class="hint size">${this.kind === 'training' ? SIZE_TRAINING : LAN && this.orange ? SIZE_ORANGE : SIZE_LATER}</p>` : ''}
      <p class="hint"><span class="kb">Arrow keys to choose, Enter to select</span><span class="gp">Left stick to choose, A to select</span></p>
      <p class="hint sound"><span class="off">Sound is off. Press <span class="kb" data-name="mute" data-of="keyboard"></span><span class="gp" data-name="mute" data-of="gamepad"></span><span class="kb" data-play="keyboard"></span><span class="gp" data-play="gamepad"></span> to turn it on.</span><span class="wait">Press a key or click to turn on sound.</span></p>${this.screen === 'main' ? VERSION_LINK : ''}</div>`;
    this.name();
    if (this.screen === 'controls') this.say(this.note);
    this.mark();
  }

  private cell(a: Action, d: Device): string {
    if (d === 'gamepad' && !hasButton(a)) return `<span class="fixed">${ACTIONS[a].pad}</span>`;
    return `<button type="button" tabindex="-1" data-device="${d}" data-name="${a}" data-of="${d}"${d === 'keyboard' ? ` aria-describedby="also-${a}"` : ''}></button>${d === 'keyboard' ? `<span class="also" id="also-${a}" data-also="${a}"></span>` : ''}`;
  }

  /** Write the names of controls, also after they changed elsewhere. A key can carry any character, so they are set as text and never as HTML. */
  private name(): void {
    this.root.querySelectorAll<HTMLElement>('[data-name]').forEach((e) => {
      e.textContent = this.bindings.label(e.dataset.of as Device, e.dataset.name as Action);
    });
    this.root.querySelectorAll<HTMLElement>('[data-also]').forEach((e) => {
      const extra = this.bindings.extra(e.dataset.also as Action);
      e.textContent = extra && `or ${extra}`;
    });
    this.root.querySelectorAll<HTMLElement>('[data-play]').forEach((e) => {
      e.textContent = usedByMenus(this.bindings, e.dataset.play as Device, 'mute') ? ' during play' : '';
    });
  }

  /** The controls were changed in another tab, so what this screen last said about them is out of date. */
  refresh(): void {
    this.name();
    if (this.screen !== 'controls' || this.waiting) return;
    this.say(this.note);
    this.ask(false);
  }

  /** What the Controls screen says at first. Some browsers offer gamepads only on secure pages, and a server at home is none. */
  private get note(): string {
    const unsure = LAN && !isSecureContext && !navigator.getGamepads?.().length;
    return unsure ? `${NOTE} ${NO_PADS}` : NOTE;
  }

  private say(text: string): void { this.root.querySelector('.status')!.textContent = text; }

  /** Wait for a new control for the cell in focus. */
  private wait(): void {
    const { column } = this;
    const action = this.rows[this.index].action!;
    const { label } = ACTIONS[action];
    if (column === 'gamepad' && !navigator.getGamepads?.().some((p) => p?.connected)) {
      this.on.sound('menuBack');
      this.say('Connect a gamepad and press one of its buttons first.');
      return;
    }
    this.waiting = true;
    this.on.sound('menuPick');
    this.mark();
    const cell = this.root.querySelector<HTMLElement>('td .focus')!;
    cell.classList.add('waiting');
    cell.textContent = column === 'keyboard' ? 'Press a key' : 'Press a button';
    this.say(`${label}: press the new ${column === 'keyboard' ? `key. ${this.device === 'gamepad' ? 'B' : 'Esc'} cancels` : 'button. Press the current one to keep it'}.`);
    const done = (text: string, sound: 'menuChange' | 'menuBack') => {
      this.waiting = false;
      this.name();
      this.mark();
      this.say(text);
      this.on.sound(sound);
    };
    const settle = (o: Outcome) => {
      const now = this.bindings.label(column, action);
      if (!o.ok) { done(`That key is used for "${ACTIONS[o.blocked].label}". Move that first.`, 'menuBack'); return; }
      this.bindings.save();
      const moved = o.moved.map((a) => `"${ACTIONS[a].label}"`).join(' and ');
      done(`"${label}" is now on ${now}.${moved ? ` ${moved} moved to ${this.bindings.label(column, o.moved[0])}.` : ''}`, 'menuChange');
    };
    this.on.capture({
      device: column,
      take: (control, character) => {
        if (typeof control === 'number') { if (hasButton(action)) settle(this.bindings.setButton(action, control)); return true; }
        if (!usableKey(control)) { this.say('That key cannot be used, because the browser, the system or the menus need it. Press another.'); return false; }
        settle(this.bindings.setKey(action, control, character));
        return true;
      },
      cancel: () => { if (this.waiting) done(this.note, 'menuBack'); },
    });
  }

  private reset(): void {
    if (this.sure) {
      this.bindings.reset();
      this.bindings.save();
      this.name();
      this.say('All controls are back to their defaults.');
    }
    this.ask(!this.sure);
  }

  /** Whether the next press of the reset button resets. */
  private ask(sure: boolean): void {
    this.sure = sure;
    const i = this.rows.findIndex((r) => r.label === RESET);
    this.root.querySelector(`button[data-row="${i}"]`)!.textContent = sure ? 'Press again to reset' : RESET;
  }

  private row(r: Row, i: number): string {
    if (!r.key) return `<button type="button" tabindex="-1" data-row="${i}" class="${r.primary ? 'primary' : ''}">${r.label}${r.note ? `<small>${r.note}</small>` : ''}</button>`;
    return `<div class="choice" data-row="${i}" data-key="${r.key}"><span>${r.label}</span>
      <button type="button" tabindex="-1" data-step="-1" aria-label="Previous ${r.label}">‹</button>
      <output>${this.value(r.key)}</output>
      <button type="button" tabindex="-1" data-step="1" aria-label="Next ${r.label}">›</button></div>`;
  }

  private value<K extends keyof Settings>(key: K): string { return LABEL[key](this.settings[key]); }

  private mark(): void {
    const { action } = this.rows[this.index];
    this.root.querySelectorAll<HTMLElement>('[data-row]').forEach((e, i) => e.classList.toggle('focus', i === this.index));
    this.root.querySelectorAll<HTMLElement>('td button').forEach((e) => {
      e.classList.remove('waiting');
      e.classList.toggle('focus', e.dataset.name === action && e.dataset.device === this.column);
    });
    if (this.sure && this.rows[this.index].label !== RESET) {
      this.sure = false;
      this.root.querySelector(`button[data-row="${ROWS.length}"]`)!.textContent = RESET;
    }
    this.on.focus(this.rows[this.index].key);
  }

  /** Move by one row. In the gamepad column, rows that the stick controls are passed over. */
  private move(by: 1 | -1): void {
    const n = this.rows.length;
    do this.index = (this.index + by + n) % n;
    while (this.column === 'gamepad' && this.rows[this.index].action && !hasButton(this.rows[this.index].action!));
    this.mark();
    this.root.querySelector(`[data-row="${this.index}"]`)!.scrollIntoView({ block: 'nearest' });
    this.on.sound('menuMove');
  }

  /** Left and right in the controls table choose the device, and below it one of the two buttons. */
  private sideways(): void {
    const { action } = this.rows[this.index];
    if (!action) this.index = this.index === ROWS.length ? ROWS.length + 1 : ROWS.length;
    else if (hasButton(action)) this.column = this.column === 'keyboard' ? 'gamepad' : 'keyboard';
    else return;
    this.mark();
    this.on.sound('menuMove');
  }

  private step(by: 1 | -1): void {
    const { key } = this.rows[this.index];
    if (!key) return;
    const list = CHOICES[key] as readonly unknown[];
    const at = list.indexOf(this.settings[key]);
    // Volumes stop at their ends, since going from silent to full volume would be a shock.
    const ends = key === 'volume' || key === 'crowd';
    const next = ends ? Math.min(Math.max(at + by, 0), list.length - 1) : (at + by + list.length) % list.length;
    Object.assign(this.settings, { [key]: list[next] });
    this.root.querySelector(`[data-row="${this.index}"] output`)!.textContent = this.value(key);
    this.on.change(this.settings, key);
    this.on.sound('menuChange');
  }

  /** Returns true if a menu is open, since it then takes all menu keys. */
  key(k: MenuKey, repeat = false): boolean {
    if (!this.screen) return false;
    if (this.waiting) return true;
    // Holding a key moves through a menu, but must not choose anything.
    if (repeat && (k === 'confirm' || k === 'back')) return true;
    // Driving uses the same keys, and one that is meant for the car must not do anything here.
    if (performance.now() < this.guarded || (repeat && this.driving)) return true;
    this.driving = false;
    const row = this.rows[this.index];
    if (k === 'up') this.move(-1);
    if (k === 'down') this.move(1);
    if (k === 'left' || k === 'right') { if (this.screen === 'controls') this.sideways(); else this.step(k === 'left' ? -1 : 1); }
    if (k === 'confirm') { if (row.action) this.wait(); else if (row.key) this.step(1); else this.choose(row); }
    if (k === 'back') {
      if (this.screen === 'pause') { this.on.sound('menuBack'); this.on.resume(); }
      else if (this.screen === 'settings' || this.screen === 'controls' || this.screen === 'training' || this.screen === 'car') { this.on.sound('menuBack'); this.open(this.parent); }
    }
    return true;
  }
}
