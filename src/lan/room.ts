import { PressLatch } from '../input/latch';
import { FixedLoop, SlowMotion } from '../loop';
import { ORIGINAL, type Look } from '../looks';
import { createMatch, stepMatch } from '../sim/match';
import { neutralInput, type MatchState } from '../sim/types';
import type { Choices, Controls, Happened, SeatId, Update } from './messages';

/** An update is due after this many steps, and after each one in slow motion, when they are further apart. */
export const UPDATE_STEPS = 2;
/** Seconds between updates while nothing moves, so that a page can tell that the server is still there. */
const QUIET = 1;

class Player {
  readonly jump = new PressLatch();
  input: Controls['input'] = neutralInput();
  presses = 0;

  constructor(readonly id: string, readonly choices: Choices) {}
}

/**
 * One match between two people, without sockets or a clock. Whoever runs it says how much time has passed
 * and passes on what the pages send.
 */
export class Room {
  private readonly players: [Player | null, Player | null] = [null, null];
  private looks: [Look, Look] = [ORIGINAL, ORIGINAL];
  private match: MatchState | null = null;
  private step = 0;
  private rate = 0;
  private events: Happened[] = [];
  private quiet = 0;
  /** Something other than a step has changed what the pages should show. */
  private changed = false;
  private readonly loop = new FixedLoop();
  private readonly slow = new SlowMotion();

  /** `seed` gives a new number for each match. `seconds` replaces the length that Blue has chosen, for tests. */
  constructor(private readonly seed: () => number, private readonly seconds?: number) {}

  get empty(): boolean { return !this.players.some(Boolean); }

  /** Take a seat. A page that is still seated, from a connection that broke, gets the same one again. Null if there is none. */
  join(id: string, choices: Choices): SeatId | null {
    const own = this.players.findIndex((p) => p?.id === id);
    const seat = (own >= 0 ? own : this.players.indexOf(null)) as SeatId | -1;
    if (seat < 0) return null;
    this.players[seat as SeatId] = new Player(id, choices);
    // All paints are close to blue, so an Orange car keeps the color of its team.
    this.looks[seat as SeatId] = seat === 1 ? { ...choices.look, paint: ORIGINAL.paint } : choices.look;
    this.changed = true;
    if (!this.match && this.players.every(Boolean)) this.start();
    return seat as SeatId;
  }

  /** Free a seat. The match waits for someone to take it, and ends when nobody is left. */
  leave(seat: SeatId): void {
    this.players[seat] = null;
    this.changed = true;
    if (this.empty) this.match = null;
  }

  controls(seat: SeatId, { input, presses, held }: Controls): void {
    const p = this.players[seat];
    if (!p) return;
    p.input = input;
    for (let i = Math.min(presses - p.presses, 2); i > 0; i--) p.jump.press();
    p.presses = presses;
    if (!held) p.jump.release();
  }

  private start(): void {
    const { minutes, size } = this.players[0]!.choices;
    this.match = createMatch({ teamSize: 1, duration: this.seconds ?? minutes * 60, size, seed: this.seed() });
    this.events = [];
    this.slow.stop();
    for (const p of this.players) p!.jump.clear();
  }

  /** The match goes on: both players are there and there is no result yet. */
  private get running(): boolean {
    return !!this.match && this.match.phase !== 'over' && this.players.every(Boolean);
  }

  /** Let time pass. Returns what the pages should be told, if anything. */
  advance(elapsed: number): Update | null {
    this.quiet += elapsed;
    let due = this.changed || this.quiet >= QUIET;
    if (this.running) {
      this.rate = this.slow.advance(elapsed);
      this.loop.advance(elapsed * this.rate, () => {
        if (!this.running) return;
        this.stepOnce();
        due ||= this.step % UPDATE_STEPS === 0 || this.rate < 1 || !this.running;
      });
    } else {
      this.loop.reset();
    }
    if (!this.running) this.rate = 0;
    return due ? this.update() : null;
  }

  private stepOnce(): void {
    const inputs = this.players.map((p) => ({ ...p!.input, jump: p!.jump.step() }));
    const events = stepMatch(this.match!, inputs);
    this.step++;
    for (const event of events) {
      this.events.push({ step: this.step, event });
      // Told at once, so that the pages do not run ahead of the server.
      if (event.type === 'goal') { this.slow.start(); this.rate = this.slow.advance(0); }
    }
  }

  private update(): Update {
    const { step, rate, match, events } = this;
    this.quiet = 0;
    this.changed = false;
    this.events = [];
    return {
      type: 'update', step, rate, match, events, looks: [...this.looks],
      here: [!!this.players[0], !!this.players[1]],
    };
  }
}
