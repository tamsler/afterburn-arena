import type { ArenaId } from '../arenas';
import { FIRE_AGAIN, FIRE_WAIT } from '../shows';
import type { SoundName } from './mix';

/** One sound of the show after a goal, and how many seconds of game time after the goal it begins. */
export interface Step { name: SoundName; at: number; strength: number }

const DUNES: readonly Step[] = [
  { name: 'climb', at: 0.05, strength: 1 },
  { name: 'fire', at: FIRE_WAIT, strength: 1 },
  { name: 'fire', at: FIRE_WAIT + FIRE_AGAIN, strength: 0.6 },
];

/** In order of time. */
export const SHOWS: Record<ArenaId, readonly Step[]> = { neon: [], daylight: [], dunes: DUNES, aurora: [] };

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
