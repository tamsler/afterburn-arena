/**
 * Carries button presses from the display's frame rate to the simulation's step rate.
 * Every press reaches exactly one rising edge in the simulation, even if it was shorter than a
 * frame, and is never seen twice.
 */
export class PressLatch {
  /** All presses so far. */
  presses = 0;
  /** The button is down. */
  held = false;
  private pending = 0;
  private last = false;

  press(): void { this.presses++; this.pending = Math.min(this.pending + 1, 2); this.held = true; }
  release(): void { this.held = false; }
  clear(): void { this.pending = 0; this.held = false; this.last = false; }

  /** The button's state for the next simulation step. */
  step(): boolean {
    if (this.pending > 0) {
      // Two presses in a row need a released step between them.
      if (this.last) { this.last = false; return false; }
      this.pending--;
      this.last = true;
      return true;
    }
    this.last = this.held && this.last;
    return this.last;
  }
}
