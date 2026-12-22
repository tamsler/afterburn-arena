export type Quality = 'low' | 'medium' | 'high';

export interface Settings {
  quality: Quality;
  shake: boolean;
  /** Horizontal field of view in degrees. */
  fov: number;
  /** Camera distance in meters. */
  distance: number;
  /** Match length in minutes. */
  minutes: number;
  /** Volumes in percent. */
  volume: number;
  crowd: number;
  muted: boolean;
  /** Boost in free play. */
  freeBoost: 'unlimited' | 'normal';
  mode: 1 | 2;
  difficulty: 'rookie' | 'pro' | 'ace';
}

export const CHOICES = {
  quality: ['low', 'medium', 'high'],
  shake: [true, false],
  fov: [80, 85, 90, 95, 100, 105, 110],
  distance: [2.4, 2.8, 3.2, 3.6, 4, 4.4],
  minutes: [1, 3, 5, 10],
  volume: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
  crowd: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
  muted: [false, true],
  freeBoost: ['unlimited', 'normal'],
  mode: [1, 2],
  difficulty: ['rookie', 'pro', 'ace'],
} as const;

export const DEFAULTS: Settings = {
  quality: 'high', shake: true, fov: 100, distance: 3.2, minutes: 5, volume: 70, crowd: 60, muted: false,
  freeBoost: 'unlimited', mode: 1, difficulty: 'rookie',
};

const KEY = 'afterburn-arena:settings';

/** Load saved choices. Anything missing, invalid or blocked falls back to the default. */
export function loadSettings(): Settings {
  const out = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    for (const key of Object.keys(CHOICES) as (keyof Settings)[]) {
      if ((CHOICES[key] as readonly unknown[]).includes(saved[key])) Object.assign(out, { [key]: saved[key] });
    }
  } catch { /* Storage is blocked or damaged: play with the defaults. */ }
  return out;
}

export function saveSettings(s: Settings): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* Not saved; the game still works. */ }
}
