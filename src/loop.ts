import { DT } from './sim/constants';
import { smoothstep } from './sim/math';

/** Turns uneven display frames into fixed simulation steps. */
export class FixedLoop {
  private owed = 0;

  /**
   * Run as many steps as `elapsed` seconds call for. Returns how far the display is between the
   * last two steps, from 0 to 1. A very long frame slows the game down instead of piling up work.
   */
  advance(elapsed: number, step: () => void): number {
    this.owed += Math.min(Math.max(elapsed, 0), 0.1);
    while (this.owed >= DT) {
      this.owed -= DT;
      step();
    }
    return this.owed / DT;
  }

  reset(): void { this.owed = 0; }
}

/** A moment of slow motion when a goal goes in. */
export class SlowMotion {
  private left = 0;

  start(): void { this.left = 0.75; }
  stop(): void { this.left = 0; }

  /** Let `elapsed` seconds pass, and return how fast game time runs now, up to 1. */
  advance(elapsed: number): number {
    this.left = Math.max(0, this.left - elapsed);
    return 1 - 0.72 * smoothstep(0, 0.5, this.left);
  }
}
