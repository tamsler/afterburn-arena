import { PressLatch } from '../input/latch';
import { FixedLoop, SlowMotion } from '../loop';
import { ORIGINAL, type Look } from '../looks';
import { MATCH } from '../sim/constants';
import { createMatch, stepMatch } from '../sim/match';
import { neutralInput, type MatchState } from '../sim/types';
import type { Choices, Controls, Happened, SeatId, Update } from './messages';

/** An update is due after this many steps, and after each one in slow motion, when they are further apart. */
export const UPDATE_STEPS = 2;
/** Seconds between updates while nothing moves, so that a page can tell that the server is still there. */
const QUIET = 1;
/** Seconds from the end of a pause until cars and ball move on. */
const RESUME = 3;

class Player {
  readonly jump = new PressLatch();
  input: Controls['input'] = neutralInput();
  presses = 0;

  /** Has chosen a rematch. */
  again = false;

  constructor(readonly id: string, public choices: Choices) {}
}

/**
 * One match between two people, without sockets or a clock. Whoever runs it says how much time has passed
 * and passes on what the pages send.
 */
export class Room {
  private readonly players: [Player | null, Player | null] = [null, null];
  private match: MatchState | null = null;
  private step = 0;
  private rate = 0;
  private round = 0;
  private paused: SeatId | null = null;
  /** Seconds until the match goes on after a pause, or after someone has come back. */
  private wait = 0;
  private looks: [Look, Look] = [ORIGINAL, ORIGINAL];
  private events: Happened[] = [];
  private quiet = 0;
  /** Something other than a step has changed what the pages should show. */
  private changed = false;
  private readonly loop = new FixedLoop();
  private readonly slow = new SlowMotion();

  /** `seed` gives a new number for each match. `seconds` replaces the length that Blue has chosen, for tests. */
  constructor(private readonly seed: () => number, private readonly seconds?: number) {}

  get empty(): boolean { return !this.players.some(Boolean); }
  private get full(): boolean { return this.players.every(Boolean); }
  private get over(): boolean { return this.match?.phase === 'over'; }

  /** Take a seat. A page that is still seated, from a connection that broke, gets the same one again. Null if there is none. */
  join(id: string, choices: Choices): SeatId | null {
    const own = this.players.findIndex((p) => p?.id === id);
    const seat = (own >= 0 ? own : this.players.indexOf(null)) as SeatId | -1;
    if (seat < 0) return null;
    const player = this.players[seat as SeatId] = new Player(id, choices);
    this.dress(seat as SeatId);
    this.changed = true;
    // Whoever arrives at the result of a match is there for the next one.
    player.again = this.over;
    if (!this.match) { if (this.full) this.start(); }
    else if (this.over) this.startAgain();
    else this.goOn();
    return seat as SeatId;
  }

  /** All paints are close to blue, so an Orange car keeps the color of its team. */
  private dress(seat: SeatId): void {
    const { look } = this.players[seat]!.choices;
    this.looks[seat] = seat === 1 ? { ...look, paint: ORIGINAL.paint } : look;
  }

  /** Free a seat. The match waits for someone to take it, and ends when nobody is left. */
  leave(seat: SeatId): void {
    this.players[seat] = null;
    this.paused = null;
    this.wait = 0;
    this.changed = true;
    if (this.empty) this.match = null;
  }

  pause(seat: SeatId): void {
    if (!this.match || this.over || !this.full || this.paused !== null) return;
    this.paused = seat;
    this.wait = 0;
    this.changed = true;
  }

  /** Either player can end a pause, whoever began it. */
  resume(): void { if (this.paused !== null) this.goOn(); }

  /** Count down before cars and ball move on. A kickoff has a countdown of its own, which starts again. */
  private goOn(): void {
    this.paused = null;
    this.changed = true;
    if (this.match!.phase === 'countdown') this.match!.timer = MATCH.countdown;
    else this.wait = RESUME;
  }

  rematch(seat: SeatId, choices: Choices): void {
    const p = this.players[seat];
    if (!p || !this.over) return;
    p.choices = choices;
    p.again = true;
    this.changed = true;
    this.startAgain();
  }

  private startAgain(): void { if (this.players.every((p) => p?.again)) this.start(); }

  controls(seat: SeatId, { input, presses, held }: Controls): void {
    const p = this.players[seat];
    if (!p) return;
    p.input = input;
    // As in the countdown of a kickoff, a press while everything stands still is not kept for later.
    const kept = this.running ? Math.min(presses - p.presses, 2) : 0;
    for (let i = kept; i > 0; i--) p.jump.press();
    p.presses = presses;
    if (!held) p.jump.release();
  }

  private start(): void {
    const { minutes, size } = this.players[0]!.choices;
    this.match = createMatch({ teamSize: 1, duration: this.seconds ?? minutes * 60, size, seed: this.seed() });
    this.round++;
    this.events = [];
    this.changed = true;
    this.slow.stop();
    this.players.forEach((p, seat) => { p!.jump.clear(); p!.again = false; this.dress(seat as SeatId); });
  }

  /** Cars and ball move: both players are there, nobody has paused, and there is no result yet. */
  private get running(): boolean {
    return !!this.match && !this.over && this.full && this.paused === null && this.wait === 0;
  }

  /** Let time pass. Returns what the pages should be told, if anything. */
  advance(elapsed: number): Update | null {
    this.quiet += elapsed;
    let due = this.changed || this.quiet >= QUIET;
    if (this.wait > 0 && this.full) {
      const before = Math.ceil(this.wait);
      this.wait = Math.max(0, this.wait - elapsed);
      due ||= Math.ceil(this.wait) !== before;
    }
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
    const { step, rate, match, events, paused, round } = this;
    this.quiet = 0;
    this.changed = false;
    this.events = [];
    return {
      type: 'update', step, rate, match, events, looks: [...this.looks],
      here: [!!this.players[0], !!this.players[1]],
      paused, round, count: Math.ceil(this.wait),
      again: [!!this.players[0]?.again, !!this.players[1]?.again],
    };
  }
}
