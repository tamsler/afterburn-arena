import { CHOICES, type Settings } from '../settings';
import type { MatchState } from '../sim/types';
import type { Device, MenuKey } from '../input/input';

export type Screen = 'main' | 'settings' | 'controls' | 'pause' | 'results';

export interface MenuActions {
  play(): void;
  resume(): void;
  restart(): void;
  quit(): void;
  change(settings: Settings, key: keyof Settings): void;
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
  mode: (v) => `${v}v${v}`,
  difficulty: (v) => ({ rookie: 'Rookie', pro: 'Pro', ace: 'Ace' })[v],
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
];

/** All full-screen menus. Works the same with mouse, keyboard and gamepad. */
export class Menu {
  screen: Screen | null = null;
  private rows: Row[] = [];
  private index = 0;
  private parent: Screen = 'main';
  private results = '';

  constructor(private readonly root: HTMLElement, private readonly settings: Settings, private readonly on: MenuActions) {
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

  setDevice(device: Device): void { this.root.dataset.device = device; }
  setSoundNote(note: SoundNote): void { if (this.root.dataset.sound !== note) this.root.dataset.sound = note; }

  private choose(row: Row): void {
    this.on.sound(row.label === 'Back' ? 'menuBack' : 'menuPick');
    row.go?.();
  }

  open(screen: Screen): void {
    if (screen === 'main' || screen === 'pause') this.parent = screen;
    this.screen = screen;
    this.index = 0;
    const back: Row = { label: 'Back', go: () => this.open(this.parent) };
    this.rows = {
      main: [
        { label: 'Play', go: () => this.on.play(), primary: true },
        { label: 'Mode', key: 'mode' as const },
        { label: 'Bots', key: 'difficulty' as const },
        { label: 'Match length', key: 'minutes' as const },
        { label: 'Settings', go: () => this.open('settings') },
        { label: 'Controls', go: () => this.open('controls') },
      ],
      pause: [
        { label: 'Resume', go: () => this.on.resume(), primary: true },
        { label: 'Restart match', go: () => this.on.restart() },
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

  private draw(): void {
    const heading = {
      main: '<h1><span>Afterburn</span> <em>Arena</em></h1>',
      pause: '<h2>Paused</h2>', settings: '<h2>Settings</h2>',
      controls: `<h2>Controls</h2><table class="keys"><thead><tr><th scope="col">Action</th><th scope="col">Keyboard</th><th scope="col">Gamepad</th></tr></thead><tbody>${
        CONTROLS.map(([a, k, g]) => `<tr><th scope="row">${a}</th><td>${k}</td><td>${g}</td></tr>`).join('')}</tbody></table>`,
      results: this.results,
    }[this.screen!];
    this.root.hidden = false;
    this.root.dataset.screen = this.screen!;
    this.root.innerHTML = `<div class="panel">${heading}<div class="rows">${this.rows.map((r, i) => this.row(r, i)).join('')}</div>
      <p class="hint"><span class="kb">Arrow keys to choose, Enter to select</span><span class="gp">Left stick to choose, A to select</span></p>
      <p class="hint sound"><span class="off">Sound is off. Press <span class="kb">M</span><span class="gp">View</span> to turn it on.</span><span class="wait">Press a key or click to turn on sound.</span></p></div>`;
    this.mark();
  }

  private row(r: Row, i: number): string {
    if (!r.key) return `<button type="button" tabindex="-1" data-row="${i}" class="${r.primary ? 'primary' : ''}">${r.label}</button>`;
    return `<div class="choice" data-row="${i}" data-key="${r.key}"><span>${r.label}</span>
      <button type="button" tabindex="-1" data-step="-1" aria-label="Previous ${r.label}">‹</button>
      <output>${this.value(r.key)}</output>
      <button type="button" tabindex="-1" data-step="1" aria-label="Next ${r.label}">›</button></div>`;
  }

  private value<K extends keyof Settings>(key: K): string { return LABEL[key](this.settings[key]); }

  private mark(): void {
    this.root.querySelectorAll<HTMLElement>('[data-row]').forEach((e, i) => e.classList.toggle('focus', i === this.index));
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
  key(k: MenuKey): boolean {
    if (!this.screen) return false;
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
      else if (this.screen === 'settings' || this.screen === 'controls') { this.on.sound('menuBack'); this.open(this.parent); }
    }
    return true;
  }
}
