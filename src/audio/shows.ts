import type { ArenaId } from '../arenas';
import { FEET, FIRE_AGAIN, FIRE_WAIT, FLASHES, LAPS, SWEEP, WHIP, WORD_END } from '../shows';
import type { SoundName } from './mix';

/** One sound of the show after a goal, and how many seconds of game time after the goal it begins. */
export interface Step { name: SoundName; at: number; strength: number; pitch?: number }

const DUNES: readonly Step[] = [
  { name: 'climb', at: 0.05, strength: 1 },
  { name: 'fire', at: FIRE_WAIT, strength: 1 },
  { name: 'fire', at: FIRE_WAIT + FIRE_AGAIN, strength: 0.6 },
];

/** Steps of the chord that the horn plays, B flat major, from its root up. */
const CHORD = [1, 1.26, 1.498, 2, 2.52, 2.997, 4];
const inOrder = (all: Step[]) => all.sort((a, b) => a.at - b.at);
const steps = (count: number, step: (i: number) => Step) => Array.from({ length: count }, (_, i) => step(i));

/** Each run of the light is higher and fainter than the one before. The last ones can hardly be seen. */
const NEON = steps(5, (i): Step => ({ name: 'surge', at: i / LAPS, strength: 1 - i * 0.16, pitch: CHORD[i] }));

const DAYLIGHT = inOrder([
  { name: 'net', at: 0.04, strength: 1 },
  ...[1, 0.75, 0.5, 0.3].map((strength, i): Step => ({ name: 'flap', at: WHIP + i * 0.34, strength })),
  // The first flash is lost in the explosion.
  ...steps(Math.ceil(WORD_END * FLASHES) - 1, (i): Step => ({ name: 'flash', at: (i + 1) / FLASHES, strength: 1 })),
]);

/** The light is in the feet for three notes, then runs along the crown for four. */
const AURORA = inOrder([
  { name: 'crack', at: 0.05, strength: 1 },
  ...CHORD.map((pitch, i): Step => ({ name: 'chime', at: SWEEP * (i < 3 ? (FEET * (i + 1)) / 3 : FEET + ((1 - FEET) * (i - 2)) / 4), strength: 0.4 + 0.1 * i, pitch })),
  { name: 'crack', at: SWEEP * FEET, strength: 0.6 },
  { name: 'crack', at: SWEEP, strength: 0.85 },
]);

/** In order of time. */
export const SHOWS: Record<ArenaId, readonly Step[]> = { neon: NEON, daylight: DAYLIGHT, dunes: DUNES, aurora: AURORA };

/** The sounds of a show that are still to come. They wait in game time, so they keep step with the picture. */
export class Show {
  private left: Step[] = [];
  private age = 0;

  start(arena: ArenaId): void { this.left = [...SHOWS[arena]]; this.age = 0; }
  stop(): void { this.left = []; }

  /** Move on by seconds of game time. Returns what begins now. */
  advance(dt: number): Step[] {
    this.age += dt;
    const now = this.left.filter((s) => s.at <= this.age);
    this.left = this.left.filter((s) => s.at > this.age);
    return now;
  }
}
