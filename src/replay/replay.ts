import { clamp, lerp, smoothstep } from '../sim/math';
import type { SimEvent } from '../sim/types';
import { blendFrames, type Frame } from './frame';

const RECORD_RATE = 60;
/** Seconds shown before and after the goal. */
export const BEFORE_GOAL = 5.5;
export const AFTER_GOAL = 1.1;

interface TimedEvent { time: number; event: SimEvent }

export interface Clip { frames: Frame[]; events: TimedEvent[]; goalTime: number; shotTime: number }

/** Keeps the last few seconds of play. */
export class Recorder {
  private frames: Frame[] = [];
  private events: TimedEvent[] = [];
  private goalTime = 0;
  private shotTime = 0;

  clear(): void { this.frames = []; this.events = []; this.goalTime = this.shotTime = 0; }

  /** Call after every simulation step. `frame` is only built when it is needed. */
  record(time: number, events: SimEvent[], frame: () => Frame): void {
    for (const event of events) {
      // A replay never reaches back past the start of play.
      if (event.type === 'go') this.clear();
      if (event.type === 'hit' && !this.goalTime) this.shotTime = time;
      if (event.type === 'goal') this.goalTime = time;
      this.events.push({ time, event });
    }
    const last = this.frames[this.frames.length - 1];
    if (last && time - last.time < 1 / RECORD_RATE - 1e-6) return;
    if (this.goalTime && time > this.goalTime + AFTER_GOAL + 0.1) return;
    this.frames.push(frame());
    const oldest = time - BEFORE_GOAL - AFTER_GOAL - 0.5;
    if (this.frames[0].time < oldest - 1) {
      this.frames = this.frames.filter((f) => f.time >= oldest);
      this.events = this.events.filter((e) => e.time >= oldest);
    }
  }

  clip(): Clip {
    const from = this.goalTime - BEFORE_GOAL;
    const to = this.goalTime + AFTER_GOAL;
    return {
      frames: this.frames.filter((f) => f.time >= from && f.time <= to),
      events: this.events.filter((e) => e.time >= from && e.time <= to),
      goalTime: this.goalTime,
      shotTime: this.shotTime,
    };
  }
}

/** Playback speed: normal through the build-up, slow for the shot, slowest as the ball goes in. */
export function replaySpeed(clip: Clip, time: number): number {
  const toGoal = clip.goalTime - time;
  const nearShot = 1 - smoothstep(0.1, 0.45, Math.abs(time - clip.shotTime));
  const nearGoal = toGoal > 0 ? 1 - smoothstep(0.15, 0.5, toGoal) : 1 - smoothstep(0.25, 0.9, -toGoal);
  return Math.min(lerp(1, 0.4, nearShot), lerp(1, 0.28, nearGoal));
}

export class Playback {
  time: number;
  private frameIndex = 0;
  private eventIndex = 0;

  constructor(readonly clip: Clip) { this.time = clip.frames[0]?.time ?? 0; }

  get done(): boolean {
    const { frames } = this.clip;
    return frames.length < 2 || this.time >= frames[frames.length - 1].time;
  }

  get speed(): number { return replaySpeed(this.clip, this.time); }

  /** Move on by real seconds. Returns the frame to show and the events passed on the way. */
  advance(elapsed: number): { frame: Frame; events: SimEvent[]; step: number } {
    const { frames, events } = this.clip;
    const step = elapsed * this.speed;
    this.time = Math.min(this.time + step, frames[frames.length - 1].time);
    while (this.frameIndex < frames.length - 2 && frames[this.frameIndex + 1].time <= this.time) this.frameIndex++;
    const a = frames[this.frameIndex];
    const b = frames[Math.min(this.frameIndex + 1, frames.length - 1)];
    const t = b.time > a.time ? clamp((this.time - a.time) / (b.time - a.time), 0, 1) : 1;
    const passed: SimEvent[] = [];
    while (this.eventIndex < events.length && events[this.eventIndex].time <= this.time) {
      passed.push(events[this.eventIndex++].event);
    }
    return { frame: blendFrames(a, b, t), events: passed, step };
  }
}
