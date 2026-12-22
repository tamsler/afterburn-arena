import { DT } from './sim/constants';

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
