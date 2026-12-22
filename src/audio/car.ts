import type { CarFrame } from '../replay/frame';
import { len, smoothstep } from '../sim/math';
import { enginePitch, slowPitch, type Placement } from './mix';
import { filter, gain, Knob, loopNoise } from './mixer';

/** Loudness of the continuous sounds of a car. */
export const CAR_LEVEL = { idle: 0.05, engine: 0.12, boost: 0.34, slide: 0.16, wind: 0.09 };

/** The sounds a car makes for as long as it does something: engine, boost, sliding and rushing air. */
export class CarVoice {
  private readonly pan: Knob;
  private readonly loudness: Knob;
  private readonly pitches: Knob[];
  private readonly tone: Knob;
  private readonly engine: Knob;
  private readonly boost: Knob;
  private readonly boostTone: Knob;
  private readonly slide: Knob;
  private readonly slideTone: Knob;
  private readonly wind: Knob;

  /** `variant` sets engines slightly apart, so that several cars do not sound like one. */
  constructor(ctx: BaseAudioContext, to: AudioNode, noise: AudioBuffer, private readonly variant = 0) {
    const panner = ctx.createStereoPanner();
    panner.connect(to);
    this.pan = new Knob(ctx, panner.pan);
    const out = gain(ctx, panner, 0);
    this.loudness = new Knob(ctx, out.gain);

    const engine = gain(ctx, out, 0);
    this.engine = new Knob(ctx, engine.gain);
    const top = filter(ctx, engine, 'lowpass', 300, 1.1);
    this.tone = new Knob(ctx, top.frequency, 300);
    this.pitches = ([['sawtooth', 0, 0.5], ['sawtooth', 9, 0.4], ['square', -1200, 0.45]] as const).map(([type, detune, level]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.detune.value = detune;
      o.connect(gain(ctx, top, level));
      o.start();
      return new Knob(ctx, o.frequency, 46);
    });

    const boost = gain(ctx, out, 0);
    this.boost = new Knob(ctx, boost.gain);
    const roar = filter(ctx, boost, 'bandpass', 620, 0.6);
    this.boostTone = new Knob(ctx, roar.frequency, 620);
    const rumble = filter(ctx, gain(ctx, boost, 1.3), 'lowpass', 150, 0.8);

    const slide = gain(ctx, out, 0);
    this.slide = new Knob(ctx, slide.gain);
    const squeal = filter(ctx, slide, 'bandpass', 1900, 5);
    this.slideTone = new Knob(ctx, squeal.frequency, 1900);

    const wind = gain(ctx, out, 0);
    this.wind = new Knob(ctx, wind.gain);
    const air = filter(ctx, wind, 'highpass', 1700, 0.6);

    const hiss = loopNoise(ctx, noise, roar, 1 - variant * 0.03);
    for (const node of [rumble, squeal, air]) hiss.connect(node);
  }

  update(c: CarFrame, at: Placement, rate: number): void {
    if (c.demolished) { this.loudness.to(0, 0.03); return; }
    this.pan.to(at.pan, 0.08);
    this.loudness.to(at.gain, 0.08);
    const speed = len(c.vel);
    const slow = slowPitch(rate);
    const push = Math.min(1, Math.abs(c.boosting ? 1 : c.throttle));
    const hz = enginePitch(speed, push) * slow * (1 + this.variant * 0.045);
    for (const p of this.pitches) p.to(hz, 0.09);
    this.tone.to((220 + speed * 26 + push * 260) * slow, 0.1);
    this.engine.to(CAR_LEVEL.idle + (CAR_LEVEL.engine - CAR_LEVEL.idle) * Math.max(push * 0.75, Math.min(1, speed / 23)), 0.12);
    this.boost.to(c.boosting ? CAR_LEVEL.boost : 0, c.boosting ? 0.06 : 0.12);
    this.boostTone.to((520 + speed * 16) * slow, 0.1);
    this.slide.to(c.sliding ? CAR_LEVEL.slide * smoothstep(4, 14, speed) : 0, 0.08);
    this.slideTone.to((1500 + speed * 22) * slow, 0.1);
    this.wind.to(CAR_LEVEL.wind * (c.supersonic ? 1 : 0.35 * smoothstep(14, 22, speed)), 0.2);
  }

  silence(): void { this.loudness.to(0, 0.05); }
}
