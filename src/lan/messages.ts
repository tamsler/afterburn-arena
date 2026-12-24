import { LOOK_KEYS, type Look } from '../looks';
import { CHOICES } from '../settings';
import type { SizeId } from '../sim/sizes';
import type { ControlInput, MatchState, SimEvent } from '../sim/types';

/** Where the game connects to, on the server that it came from. */
export const PATH = '/lan';
/** Longest message a page may send, in bytes. */
export const MAX_MESSAGE = 2048;

export type SeatId = 0 | 1;

/** What a player brings along. Length and size only count from the Blue player. */
export interface Choices { look: Look; minutes: number; size: SizeId }

/** The controls as they are now. Presses of jump are counted, so that a short tap is neither lost nor seen twice. */
export interface Controls {
  input: Omit<ControlInput, 'jump'>;
  /** How often jump was pressed since the page joined. */
  presses: number;
  /** Jump is still down. */
  held: boolean;
}

export type ToServer =
  | { type: 'join'; build: string; id: string; choices: Choices }
  | ({ type: 'controls' } & Controls)
  | { type: 'pause' }
  | { type: 'resume' }
  /** The choices may have changed since the last match. */
  | { type: 'rematch'; choices: Choices };

/** Something that happened, and in which step of the room. */
export interface Happened { step: number; event: SimEvent }

/** The whole state, so that a page can start or go on from any of them. */
export interface Update {
  type: 'update';
  /** Steps since the room was opened. Unlike the tick of a match, it never starts again. */
  step: number;
  /** How fast time passes: 1 in play, less in slow motion, 0 while the match stands still. */
  rate: number;
  /** Which seats are taken. */
  here: [boolean, boolean];
  looks: [Look, Look];
  /** Who has paused the match, if anyone. */
  paused: SeatId | null;
  /** Whole seconds until the match goes on after it stood still, or 0. */
  count: number;
  /** Who has chosen a rematch. */
  again: [boolean, boolean];
  /** Counts the matches in this room. */
  round: number;
  /** Nothing until both players have been there. */
  match: MatchState | null;
  events: Happened[];
}

export type ToPage =
  | { type: 'joined'; seat: SeatId; addresses: string[] }
  | { type: 'refused'; why: 'full' | 'outdated' }
  | Update;

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isAxis = (v: unknown): v is number => typeof v === 'number' && v >= -1 && v <= 1;

const AXES = ['throttle', 'steer', 'pitch', 'throttlePitch', 'yaw', 'roll'] as const;
const BUTTONS = ['boost', 'slide'] as const;

function readChoices(v: unknown): Choices | null {
  if (!isObject(v) || !isObject(v.look)) return null;
  const { look, minutes, size } = v;
  const known = (key: keyof typeof CHOICES, value: unknown) => (CHOICES[key] as readonly unknown[]).includes(value);
  if (!known('minutes', minutes) || !known('size', size) || !LOOK_KEYS.every((k) => known(k, look[k]))) return null;
  return {
    look: Object.fromEntries(LOOK_KEYS.map((k) => [k, look[k]])) as unknown as Look,
    minutes: minutes as number, size: size as SizeId,
  };
}

function readControls(v: Raw): Controls | null {
  const { input, presses, held } = v;
  if (!isObject(input) || typeof held !== 'boolean' || !Number.isSafeInteger(presses) || (presses as number) < 0) return null;
  if (!AXES.every((k) => isAxis(input[k])) || !BUTTONS.every((k) => typeof input[k] === 'boolean')) return null;
  return {
    input: Object.fromEntries([...AXES, ...BUTTONS].map((k) => [k, input[k]])) as unknown as Controls['input'],
    presses: presses as number, held,
  };
}

/** What a page has sent, with nothing in it but what is known, or null if it is not a valid message. */
export function readMessage(text: string): ToServer | null {
  if (text.length > MAX_MESSAGE) return null;
  let v: unknown;
  try { v = JSON.parse(text); } catch { return null; }
  if (!isObject(v)) return null;
  if (v.type === 'join') {
    const choices = readChoices(v.choices);
    if (!choices || typeof v.build !== 'string' || typeof v.id !== 'string' || !/^[\w-]{8,64}$/.test(v.id)) return null;
    return { type: 'join', build: v.build, id: v.id, choices };
  }
  if (v.type === 'pause' || v.type === 'resume') return { type: v.type };
  if (v.type === 'rematch') {
    const choices = readChoices(v.choices);
    return choices && { type: 'rematch', choices };
  }
  if (v.type === 'controls') {
    const controls = readControls(v);
    return controls && { type: 'controls', ...controls };
  }
  return null;
}
