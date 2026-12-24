import { takeFrame, type Frame } from '../replay/frame';
import { DT, TICK_RATE } from '../sim/constants';
import { clamp } from '../sim/math';
import type { MatchState } from '../sim/types';
import type { Happened, Update } from './messages';

/** How far behind the server a page draws, in steps, so that an update may be late without being missed. */
export const DELAY = 6;
/** With nothing new for this many steps, a page goes straight to the newest state instead of catching up. */
const GAP = 30;
/** Share of an error in the expected step that is taken back with each update. An early update shows how quick the way can be. */
const EARLY = 0.2;
const LATE = 0.005;
/** How much faster or slower time may pass to get back to the right distance, and how much of it for each step too many. */
const HURRY = 0.5;
const PULL = 0.15;

type Playing = Update & { match: MatchState };
interface Entry { update: Playing; frame: Frame }

/** Decides which moment of a match from the server is drawn, and which events are due. Time only moves forward. */
export class Timeline {
  /** The first one is at or before the moment that is drawn, all others come after it. */
  private entries: Entry[] = [];
  private waiting: Happened[] = [];
  /** The step that the server is expected to have reached at the time `at`, as far as this page can know. */
  private head = 0;
  private at = 0;
  private drawn = 0;
  private frame = 0;
  private heard = 0;
  /** Updates have been missed, so everything that arrives before the next frame replaces what came before it. */
  private stale = false;
  private jumped = false;

  get empty(): boolean { return !this.entries.length; }
  get newest(): Playing { return this.entries.at(-1)!.update; }

  /** Let the expected step go on until `now`. Without news it stops at some point, as the server may have. */
  private expect(now: number): void {
    const { step, rate } = this.newest;
    this.head = Math.min(this.head + Math.max(0, now - this.at) * TICK_RATE * rate, step + GAP);
    this.at = now;
  }

  /** Take in an update that has arrived at the time `now`, in seconds. */
  push(update: Playing, now: number): void {
    const entry = { update, frame: takeFrame(update.match, update.step * DT) };
    if (!this.empty) this.expect(now);
    const first = this.empty || update.round !== this.newest.round;
    if (first || this.stale || update.step - this.drawn > DELAY + GAP) {
      this.stale = !first;
      this.jumped = true;
      this.entries = [entry];
      this.waiting = first ? [...update.events] : [];
      this.head = this.drawn = update.step;
      this.at = this.heard = now;
      return;
    }
    this.heard = now;
    if (update.rate > 0 && this.newest.rate === 0) this.head = update.step;
    else if (update.rate > 0) {
      const off = update.step - this.head;
      this.head += off * (off > 0 ? EARLY : LATE);
      // No update is expected to be later than there is room for. In slow motion the server gets less far in that time.
      this.head = Math.min(this.head, update.step + DELAY * update.rate);
    }
    this.waiting.push(...update.events);
    // The match stood still, and something else about it is new.
    if (update.step === this.newest.step) this.entries.pop();
    this.entries.push(entry);
  }

  /** What to draw at the time `now`, in seconds. `jumped` says that it does not follow from the frame before, and `rate` how fast time runs. */
  advance(now: number): { prev: Frame; next: Frame; blend: number; match: MatchState; events: Happened[]; jumped: boolean; rate: number } {
    const { step, rate } = this.newest;
    const passed = clamp(now - this.frame, 0, 0.1) * TICK_RATE;
    this.frame = now;
    this.stale = rate > 0 && now - this.heard > GAP * DT;
    this.expect(now);
    if (rate > 0) {
      // Change the pace and not the place, so that nothing jumps.
      const usual = passed * rate;
      this.drawn += usual * (1 + clamp(PULL * (this.head - DELAY - this.drawn - usual), -HURRY, HURRY));
    } else {
      // Nothing more is coming, so draw the rest of what is there.
      this.drawn += passed;
    }
    this.drawn = Math.min(this.drawn, step);

    while (this.entries.length > 1 && this.entries[1].update.step <= this.drawn) this.entries.shift();
    const [a, b = a] = this.entries;
    let due = 0;
    while (due < this.waiting.length && this.waiting[due].step <= this.drawn) due++;
    const events = this.waiting.splice(0, due);
    const { jumped } = this;
    this.jumped = false;
    return { prev: a.frame, next: b.frame, blend: this.blend(a.update, b.update), match: b.update.match, events, jumped, rate: rate || (this.drawn < step ? 1 : 0) };
  }

  private blend(a: Playing, b: Playing): number {
    if (a === b) return 0;
    // Cars and ball are put in their places for a kickoff, and must not be seen on their way there.
    const kickoff = b.events.find((e) => e.event.type === 'kickoff')?.step;
    if (kickoff !== undefined) return this.drawn >= kickoff ? 1 : 0;
    return (this.drawn - a.step) / (b.step - a.step);
  }
}
