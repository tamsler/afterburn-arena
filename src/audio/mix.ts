import type { Frame } from '../replay/frame';
import { FIELDS } from '../sim/arena';
import { clamp, cross, dot, len, norm, smoothstep, sub, type Vec3 } from '../sim/math';
import type { SimEvent } from '../sim/types';
import { onTurf } from '../turf';

/** Decides what is heard, how loud and from where. Nothing here touches the browser. */

/** Where the listener is: the camera. */
export interface Ear { pos: Vec3; look: Vec3; up: Vec3 }
export interface Placement { gain: number; pan: number }

export const CENTER: Placement = { gain: 1, pan: 0 };

/** Volume and left-right position (-1 to 1) of a sound in the arena. */
export function place(p: Vec3, ear: Ear): Placement {
  const to = sub(p, ear.pos);
  const distance = len(to);
  const right = norm(cross(sub(ear.look, ear.pos), ear.up));
  // The camera sits about four meters behind the car, so anything that close counts as here.
  const far = Math.max(0, distance - 4) / 12;
  return {
    gain: 1 / (1 + far ** 1.5),
    pan: clamp((dot(to, right) / Math.max(distance, 5)) * 0.85, -1, 1),
  };
}

/** Pitch and length of sounds when game time runs at `rate`. */
export const slowPitch = (rate: number): number => clamp(rate, 0.1, 1) ** 0.6;
export const slowLength = (rate: number): number => 1 / clamp(rate, 0.4, 1);

/** Base frequency of an engine in hertz. */
export const enginePitch = (speed: number, throttle: number): number =>
  46 + 92 * Math.min(speed / 23, 1.1) ** 0.85 + 7 * Math.min(1, Math.abs(throttle));

/** How excited the crowd is about the ball's position and movement, from 0 to 1. */
export function crowdThreat({ ball, size }: Pick<Frame, 'ball' | 'size'>): number {
  if (!ball.active) return 0;
  const end = ball.pos.z >= 0 ? 1 : -1;
  const goal = { x: 0, y: 2, z: end * FIELDS[size].halfLength };
  const to = sub(goal, ball.pos);
  const close = 1 - smoothstep(10, 46, len(to));
  const toward = smoothstep(3, 22, dot(ball.vel, norm(to)));
  return close * (0.3 + 0.7 * toward);
}

/** True when the clock passes into one of the last ten seconds. */
export const clockTicks = (before: number, now: number): boolean =>
  now > 0 && now < before && Math.ceil(now) <= 10 && Math.ceil(now) < Math.ceil(before);

export type SoundName =
  | 'jump' | 'jump2' | 'dodge' | 'land' | 'landGlass' | 'bump' | 'padSmall' | 'padLarge' | 'demo' | 'respawn' | 'supersonic'
  | 'hit' | 'bounce' | 'bounceGlass' | 'soil' | 'count' | 'go' | 'explosion' | 'horn' | 'overtime' | 'tick' | 'win' | 'loss'
  | 'made' | 'missed' | 'climb' | 'fire' | 'crack' | 'chime' | 'surge' | 'net' | 'flap' | 'flash' | 'menuMove' | 'menuChange' | 'menuPick' | 'menuBack';

export interface Cue {
  name: SoundName;
  /** From 0 to 1. */
  strength: number;
  /** Null for sounds that belong to the match rather than to a place. */
  pos: Vec3 | null;
  /** The car that makes the sound, or null. */
  car: number | null;
  /** How much higher than usual it sounds, for sounds that make up a tune. */
  pitch?: number;
}

/**
 * The sounds an event makes. Replays leave out the sounds that belong to the match itself, such as
 * the countdown, which would be confusing the second time. `soil` is how much of it an explosion
 * throws up, from 0 to 1.
 */
export function cuesFor(e: SimEvent, frame: Frame, live: boolean, playerTeam = 0, soil = 0): Cue[] {
  const one = (name: SoundName, pos: Vec3 | null = null, strength = 1, car: number | null = null): Cue[] =>
    [{ name, strength: clamp(strength, 0, 1), pos, car }];
  const rain = (pos: Vec3 | null, car: number | null) => (soil > 0 ? one('soil', pos, soil, car) : []);
  switch (e.type) {
    case 'hit': return one('hit', e.pos, e.strength / 35, e.car);
    case 'bounce': return e.strength > 2.5 ? one(onTurf(e.pos, e.normal) ? 'bounce' : 'bounceGlass', e.pos, e.strength / 35) : [];
    case 'bump': return one('bump', e.pos, e.strength / 20, e.a);
    case 'jump': return one(e.second ? 'jump2' : 'jump', e.pos, 1, e.car);
    case 'dodge': return one('dodge', e.pos, 1, e.car);
    case 'land': return e.strength > 1 ? one(onTurf(e.pos, e.normal) ? 'land' : 'landGlass', e.pos, e.strength / 12, e.car) : [];
    case 'pad': return one(e.large ? 'padLarge' : 'padSmall', frame.cars[e.car].pos, 1, e.car);
    case 'demo': return [...one('demo', e.pos, 1, e.car), ...rain(e.pos, e.car)];
    case 'respawn': return one('respawn', e.pos, 1, e.car);
    case 'goal': return [...one('explosion'), ...rain(null, null), ...(live ? one('horn') : [])];
    case 'count': return live ? one('count') : [];
    case 'go': return live ? one('go') : [];
    case 'overtime': return live ? one('overtime') : [];
    case 'over': return live ? one(e.winner === playerTeam ? 'win' : 'loss') : [];
    default: return [];
  }
}

/** How strongly the crowd reacts to an event, from 0 to 1. */
export function crowdReaction(e: SimEvent): number {
  if (e.type === 'goal' || e.type === 'over') return 1;
  if (e.type === 'save') return 0.65;
  if (e.type === 'demo') return 0.4;
  return 0;
}

export const MAX_SHOTS = 24;
const REPEAT = 0.04;

/** Keeps the number of short sounds in check. */
export class Limits<T> {
  private active: { item: T; loudness: number; until: number }[] = [];
  private readonly started = new Map<string, number>();

  get count(): number { return this.active.length; }

  /**
   * Ask to play a sound at time `now`. Returns null if it should be left out, or else the sounds
   * that must stop to make room for it.
   */
  admit(key: string, loudness: number, now: number): T[] | null {
    this.active = this.active.filter((a) => a.until > now);
    if (loudness < 0.004 || now - (this.started.get(key) ?? -1) < REPEAT) return null;
    const stop: T[] = [];
    if (this.active.length >= MAX_SHOTS) {
      const quietest = this.active.reduce((a, b) => (b.loudness < a.loudness ? b : a));
      if (quietest.loudness >= loudness) return null;
      this.active.splice(this.active.indexOf(quietest), 1);
      stop.push(quietest.item);
    }
    this.started.set(key, now);
    return stop;
  }

  add(item: T, loudness: number, until: number): void { this.active.push({ item, loudness, until }); }

  /** Forget every sound that `which` picks and return them, so that they can be stopped. */
  clear(which: (item: T) => boolean = () => true): T[] {
    const gone = this.active.filter((a) => which(a.item));
    this.active = this.active.filter((a) => !gone.includes(a));
    this.started.clear();
    return gone.map((a) => a.item);
  }
}
