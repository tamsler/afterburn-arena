import { clamp, damp } from '../sim/math';
import { filter, gain, Knob, loopNoise } from './mixer';

export const CROWD_LEVEL = { murmur: 0.13, swell: 0.3, roar: 0.6 };

/** Thousands of people as shaped noise: a steady murmur, and a brighter roar when something happens. */
export class Crowd {
  private readonly murmur: Knob;
  private readonly body: Knob;
  private readonly roar: Knob;
  private interest = 0;
  private cheer = 0;
  private clock = 0;

  constructor(ctx: BaseAudioContext, to: AudioNode, noise: AudioBuffer) {
    const low = gain(ctx, to, 0);
    this.murmur = new Knob(ctx, low.gain);
    const body = filter(ctx, low, 'bandpass', 420, 0.7);
    this.body = new Knob(ctx, body.frequency, 420);
    const high = gain(ctx, to, 0);
    this.roar = new Knob(ctx, high.gain);
    // Two bands about where open vowels are strongest make the roar sound like voices.
    const vowels = [filter(ctx, high, 'bandpass', 780, 1.6), filter(ctx, high, 'bandpass', 1250, 2)];
    // Different speeds keep the two loops from repeating together.
    loopNoise(ctx, noise, body, 0.81);
    for (const v of vowels) loopNoise(ctx, noise, v, v === vowels[0] ? 0.93 : 1.07);
  }

  /** Something happened. `amount` is from 0 to 1. */
  react(amount: number): void { this.cheer = Math.max(this.cheer, amount); }

  calm(): void { this.cheer = 0; this.interest = 0; }

  /** `threat` is how close the play is to a goal, from 0 to 1. */
  update(threat: number, dt: number): void {
    this.clock += dt;
    this.interest += (threat - this.interest) * damp(threat > this.interest ? 3.5 : 1.1, dt);
    this.cheer = Math.max(0, this.cheer - dt * (0.12 + 0.3 * this.cheer));
    // Slow waves keep the murmur alive.
    const wave = 1 + 0.12 * Math.sin(this.clock * 0.7) + 0.08 * Math.sin(this.clock * 1.9 + 1);
    this.murmur.to((CROWD_LEVEL.murmur + CROWD_LEVEL.swell * this.interest + 0.2 * this.cheer) * wave, 0.15);
    this.body.to(420 + 260 * clamp(this.interest + this.cheer, 0, 1), 0.2);
    this.roar.to(CROWD_LEVEL.roar * clamp(this.cheer ** 1.2 + 0.22 * this.interest ** 2, 0, 1) * wave, 0.12);
  }
}
