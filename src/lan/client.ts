import type { Look } from '../looks';
import { neutralInput } from '../sim/types';
import { BUILD } from '../version';
import { PATH, type Choices, type Controls, type SeatId, type ToPage, type ToServer } from './messages';
import { Timeline } from './timeline';

/** Seconds without a word from the server after which the connection counts as lost. */
const SILENCE = 4;
const KEY = 'afterburn-arena:seat';

let own = '';

/**
 * Tells the server that a reloaded page is the same player. It is only stored while the page is away,
 * because a second tab made from this one would start with a copy.
 */
function pageId(): string {
  if (own) return own;
  try { own = sessionStorage.getItem(KEY) ?? ''; sessionStorage.removeItem(KEY); } catch { /* Not stored: a reloaded page is someone new. */ }
  own ||= [...crypto.getRandomValues(new Uint8Array(12))].map((n) => n.toString(16).padStart(2, '0')).join('');
  window.addEventListener('pagehide', () => { try { sessionStorage.setItem(KEY, own); } catch { /* As above. */ } });
  return own;
}

/** Waiting is for the other player, before a match or in the middle of one. */
export type LanState = 'connecting' | 'waiting' | 'playing' | 'paused' | 'full' | 'outdated' | 'lost';

/** One player's side of a match that runs on the server. */
export class LanClient {
  state: LanState = 'connecting';
  seat: SeatId = 0;
  /** Where the other player can open the game. */
  addresses: string[] = [];
  looks!: [Look, Look];
  /** Who has paused the match. */
  paused: SeatId | null = null;
  /** Who has chosen a rematch. */
  again: [boolean, boolean] = [false, false];
  readonly timeline = new Timeline();
  private readonly socket: WebSocket;
  private silence = 0;
  private sent = '';
  private told = '';

  /** Presses of jump that the server has been told about, and what to take off the count of this page for that. */
  private presses = 0;
  private before: number | null = null;

  /** `changed` is called when anything but the match itself is new. */
  constructor(choices: Choices, private readonly changed: () => void) {
    this.socket = new WebSocket(`ws://${location.host}${PATH}`);
    this.socket.addEventListener('open', () => this.say({ type: 'join', build: BUILD, id: pageId(), choices }));
    this.socket.addEventListener('message', (e) => this.hear(JSON.parse(e.data as string) as ToPage));
    this.socket.addEventListener('close', () => this.become('lost'));
  }

  private get ended(): boolean { return this.state === 'full' || this.state === 'outdated' || this.state === 'lost'; }

  private become(state: LanState): void {
    const { paused, again } = this;
    const news = [state, paused, again].join();
    if (this.ended || news === this.told) return;
    this.told = news;
    this.state = state;
    this.changed();
  }

  say(message: ToServer): void {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private hear(message: ToPage): void {
    if (this.ended) return;
    this.silence = 0;
    if (message.type === 'refused') {
      this.become(message.why);
      this.socket.close();
    } else if (message.type === 'joined') {
      this.seat = message.seat;
      this.addresses = message.addresses;
    } else {
      this.looks = message.looks;
      if (message.match) this.timeline.push({ ...message, match: message.match }, performance.now() / 1000);
      this.paused = message.paused;
      this.again = message.again;
      this.become(!message.here[0] || !message.here[1] ? 'waiting' : message.paused !== null ? 'paused' : 'playing');
    }
  }

  /** Notice a server that has gone silent. A hidden page draws no frames, and does not count them. */
  advance(elapsed: number): void {
    this.silence += elapsed;
    if (this.silence > SILENCE) { this.become('lost'); this.socket.close(); }
  }

  /** Pass on the controls, or let go of all of them. Presses in the meantime, such as in a menu, do not count later. */
  control(controls: Controls | null): void {
    if (controls) {
      this.before ??= controls.presses - this.presses;
      this.presses = controls.presses - this.before;
    } else {
      this.before = null;
    }
    const { jump: _, ...none } = neutralInput();
    const text = JSON.stringify({
      type: 'controls', input: controls?.input ?? none, presses: this.presses, held: controls?.held ?? false,
    } satisfies ToServer);
    if (text === this.sent || this.socket.readyState !== WebSocket.OPEN) return;
    this.sent = text;
    this.socket.send(text);
  }

  close(): void { this.state = 'lost'; this.socket.close(); }
}
