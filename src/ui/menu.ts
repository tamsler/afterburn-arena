import { ACCENTS, BLASTS, BODIES, PAINTS, TRAILS } from '../looks';
import { CHOICES, type Settings } from '../settings';
import type { MatchState } from '../sim/types';
import type { Device, MenuKey } from '../input/input';
import type { Bests } from '../bests';
import { PACKS, type PackId } from '../practice/shots';
import type { Training } from '../practice/training';
import type { Kind } from './hud';

export type Screen = 'main' | 'settings' | 'controls' | 'pause' | 'results' | 'training' | 'pack' | 'car';

export interface MenuActions {
  play(): void;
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
  primary?: boolean;
  /** Shown at the right end of a button. */
  note?: string;
}

const LABEL: { [K in keyof Settings]: (v: Settings[K]) => string } = {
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

const CONTROLS: [string, string, string][] = [
  ['Drive and reverse', 'W / S', 'RT / LT'],
  ['Steer', 'A / D', 'Left stick'],
  ['Jump, double jump', 'Space', 'A'],
  ['Dodge', 'Direction + Space in the air', 'Stick + A in the air'],
  ['Boost', 'J or left mouse', 'B'],
  ['Powerslide', 'K', 'X'],
  ['Nose down / up in the air', 'W / S', 'Left stick'],
  ['Air roll', 'Q / E', 'LB / RB, or hold X'],
  ['Ball camera', 'L', 'Y'],
  ['Sound on or off', 'M', 'View'],
  ['Pause', 'Esc or P', 'Menu'],
  ['Practice: reset, or restart a shot', 'R', 'D-pad down'],
  ['Practice: bring the ball, or skip a shot', 'F', 'D-pad up'],
];

/** Milliseconds for which a new result screen ignores the confirm key. */
const RESULT_GUARD = 600;

/** All full-screen menus. Works the same with mouse, keyboard and gamepad. */
export class Menu {
  screen: Screen | null = null;
  private rows: Row[] = [];
  private index = 0;
  private parent: Screen = 'main';
  private results = '';
  private opened = 0;
  /** What the pause menu belongs to. */
  kind: Kind = 'match';

  constructor(private readonly root: HTMLElement, private readonly settings: Settings, private readonly bests: Bests, private readonly on: MenuActions) {
    root.addEventListener('mousedown', (e) => e.preventDefault()); // keep keyboard focus on the game
    root.addEventListener('mousemove', (e) => {
      const i = this.rowAt(e.target);
      if (i !== null && i !== this.index) { this.index = i; this.mark(); this.on.sound('menuMove'); }
    });
    root.addEventListener('click', (e) => {
      const i = this.rowAt(e.target);
      if (i === null) return;
      this.index = i;
      const step = (e.target as HTMLElement).closest<HTMLElement>('[data-step]')?.dataset.step;
      if (this.rows[i].key) this.step(step === '-1' ? -1 : 1);
      else this.choose(this.rows[i]);
    });
  }

  private rowAt(target: EventTarget | null): number | null {
    const row = (target as HTMLElement | null)?.closest<HTMLElement>('[data-row]');
    return row ? Number(row.dataset.row) : null;
  }

  /** The middle of the space beside the panel, from -1 at the left edge of the window to 1 at the right. */
  get free(): number {
    const edge = this.root.querySelector('.panel')?.getBoundingClientRect().right ?? 0;
    const width = window.innerWidth;
    return width - edge < 320 ? 0 : edge / width;
  }

  setDevice(device: Device): void { this.root.dataset.device = device; }
  setSoundNote(note: SoundNote): void { if (this.root.dataset.sound !== note) this.root.dataset.sound = note; }

  private choose(row: Row): void {
    this.on.sound(row.label === 'Back' ? 'menuBack' : 'menuPick');
    row.go?.();
  }

  open(screen: Screen): void {
    if (screen === 'main' || screen === 'pause') this.parent = screen;
    this.screen = screen;
    this.opened = performance.now();
    this.index = 0;
    const back: Row = { label: 'Back', go: () => this.open(this.parent) };
    this.rows = {
      main: [
        { label: 'Play', go: () => this.on.play(), primary: true },
        { label: 'Mode', key: 'mode' as const },
        { label: 'Bots', key: 'difficulty' as const },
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
        this.kind === 'free' ? { label: 'Boost', key: 'freeBoost' as const }
          : { label: this.kind === 'training' ? 'Restart pack' : 'Restart match', go: () => this.on.restart() },
        { label: 'Settings', go: () => this.open('settings') },
        { label: 'Controls', go: () => this.open('controls') },
        { label: 'Quit to menu', go: () => this.on.quit() },
      ],
      settings: [
        { label: 'Volume', key: 'volume' as const },
        { label: 'Crowd volume', key: 'crowd' as const },
        { label: 'Graphics', key: 'quality' as const },
        { label: 'Camera shake', key: 'shake' as const },
        { label: 'Field of view', key: 'fov' as const },
        { label: 'Camera distance', key: 'distance' as const },
        { label: 'Match length', key: 'minutes' as const },
        back,
      ],
      controls: [back],
      results: [
        { label: 'Rematch', go: () => this.on.restart(), primary: true },
        { label: 'Main menu', go: () => this.on.quit() },
      ],
    }[screen];
    this.on.screen(screen);
    this.draw();
  }

  close(): void { this.screen = null; this.root.hidden = true; this.root.replaceChildren(); }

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
      pause: '<h2>Paused</h2>', settings: '<h2>Settings</h2>',
      controls: `<h2>Controls</h2><table class="keys"><thead><tr><th scope="col">Action</th><th scope="col">Keyboard</th><th scope="col">Gamepad</th></tr></thead><tbody>${
        CONTROLS.map(([a, k, g]) => `<tr><th scope="row">${a}</th><td>${k}</td><td>${g}</td></tr>`).join('')}</tbody></table>`,
      training: '<h2>Training</h2>',
      car: '<h2>Your car</h2>',
      results: this.results,
      pack: this.results,
    }[this.screen!];
    this.root.hidden = false;
    this.root.dataset.screen = this.screen!;
    this.root.innerHTML = `<div class="panel">${heading}<div class="rows">${this.rows.map((r, i) => this.row(r, i)).join('')}</div>
      <p class="hint"><span class="kb">Arrow keys to choose, Enter to select</span><span class="gp">Left stick to choose, A to select</span></p>
      <p class="hint sound"><span class="off">Sound is off. Press <span class="kb">M</span><span class="gp">View</span> to turn it on.</span><span class="wait">Press a key or click to turn on sound.</span></p></div>`;
    this.mark();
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
    this.root.querySelectorAll<HTMLElement>('[data-row]').forEach((e, i) => e.classList.toggle('focus', i === this.index));
    this.on.focus(this.rows[this.index].key);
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
    // Holding a key moves through a menu, but must not choose anything.
    if (repeat && (k === 'confirm' || k === 'back')) return true;
    // A result comes up in the middle of play, so a jump meant for the car must not close it.
    const result = this.screen === 'results' || this.screen === 'pack';
    if (result && k === 'confirm' && performance.now() - this.opened < RESULT_GUARD) return true;
    const n = this.rows.length;
    const row = this.rows[this.index];
    if (k === 'up') this.index = (this.index + n - 1) % n;
    if (k === 'down') this.index = (this.index + 1) % n;
    if (k === 'up' || k === 'down') { this.mark(); this.on.sound('menuMove'); }
    if (k === 'left') this.step(-1);
    if (k === 'right') this.step(1);
    if (k === 'confirm') { if (row.key) this.step(1); else this.choose(row); }
    if (k === 'back') {
      if (this.screen === 'pause') { this.on.sound('menuBack'); this.on.resume(); }
      else if (this.screen === 'settings' || this.screen === 'controls' || this.screen === 'training' || this.screen === 'car') { this.on.sound('menuBack'); this.open(this.parent); }
    }
    return true;
  }
}
