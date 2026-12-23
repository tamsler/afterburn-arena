import type { CarFrame } from '../replay/frame';
import { len, smoothstep } from '../sim/math';
import { enginePitch, slowPitch, type Placement } from './mix';
import type { Ground } from '../arenas';
import { FLOOR, type Soil } from '../turf';
import { GRIT, type Grit } from './grit';
import { filter, gain, Knob, loopNoise, type Noises } from './mixer';

/** Loudness of the continuous sounds of a car. */
export const CAR_LEVEL = { idle: 0.05, engine: 0.12, boost: 0.34, slide: 0.16, wind: 0.09, tear: 0.56, patter: 0.4, scour: 0.95 };

const NONE: Soil = { tear: 0, flame: 0 };

/** The sounds a car makes for as long as it does something: engine, boost, sliding, torn turf and rushing air. */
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
  private readonly tear: Knob;
  private readonly tearTone: Knob;
  private readonly tearSpeed: Knob;
  private readonly patter: Knob;
  private readonly patterTone: Knob;
  private readonly patterSpeed: Knob;
  private readonly scour: Knob;
  private readonly grit: Grit;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly end: () => void;

  /** `variant` sets engines slightly apart, so that several cars do not sound like one. */
  constructor(ctx: BaseAudioContext, to: AudioNode, noise: Noises, private readonly variant = 0, ground: Ground = 'turf') {
    this.grit = GRIT[ground];
    const { grains, bits, rumble: deep, tear: torn, patter: tapped, scour: blown } = this.grit;
    const loop: typeof loopNoise = (...a) => { const s = loopNoise(...a); this.sources.push(s); return s; };
    const panner = ctx.createStereoPanner();
    panner.connect(to);
    this.pan = new Knob(ctx, panner.pan);
    this.end = () => {
      for (const s of this.sources) s.stop(ctx.currentTime + 0.1);
      this.sources[0].onended = () => panner.disconnect();
    };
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
      this.sources.push(o);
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

    const hiss = loop(ctx, noise.white, roar, 1 - variant * 0.03);
    for (const node of [rumble, squeal, air]) hiss.connect(node);

    // The ground: a low rumble under crackling grains, and clods that hit the car.
    const tear = gain(ctx, out, 0);
    this.tear = new Knob(ctx, tear.gain);
    hiss.connect(filter(ctx, gain(ctx, tear, deep), 'lowpass', 170, 0.7));
    const rip = filter(ctx, tear, 'bandpass', torn.hz, torn.q);
    this.tearTone = new Knob(ctx, rip.frequency, torn.hz);
    const crackle = loop(ctx, noise[grains], rip, 1, variant * 1.07);
    this.tearSpeed = new Knob(ctx, crackle.playbackRate, 1);
    // The flame tears at the ground too, deeper than the tires.
    const scour = gain(ctx, out, 0);
    this.scour = new Knob(ctx, scour.gain);
    crackle.connect(filter(ctx, scour, 'lowpass', blown.hz, 0.8));
    const patter = gain(ctx, out, 0);
    this.patter = new Knob(ctx, patter.gain);
    const tap = filter(ctx, patter, 'bandpass', tapped.hz, tapped.q);
    this.patterTone = new Knob(ctx, tap.frequency, tapped.hz);
    this.patterSpeed = new Knob(ctx, loop(ctx, noise[bits], tap, 1, variant * 1.43).playbackRate, 1);
  }

  update(c: CarFrame, at: Placement, rate: number, { tear, flame } = NONE): void {
    if (c.demolished) { this.silence(0.03); return; }
    const { tear: torn, patter: tapped, scour: blown } = this.grit;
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
    this.boostTone.to((520 + speed * 16) * slow * (1 - 0.3 * flame), 0.1);
    this.scour.to(c.boosting ? CAR_LEVEL.scour * blown.level * flame : 0, 0.06);
    // Harder is louder, deeper and denser.
    this.tear.to(CAR_LEVEL.tear * torn.level * tear ** 0.8, tear > 0 ? 0.04 : 0.1);
    this.tearTone.to((torn.hz - torn.drop * tear) * slow, 0.08);
    this.tearSpeed.to((0.75 + 0.55 * tear) * slow, 0.08);
    this.patter.to(CAR_LEVEL.patter * tapped.level * smoothstep(0.35, 0.9, tear), 0.1);
    this.patterTone.to(tapped.hz * slow, 0.1);
    this.patterSpeed.to((1 + this.variant * 0.04) * slow, 0.1);
    // Tires only squeal on glass.
    this.slide.to(c.sliding && c.up.y < FLOOR ? CAR_LEVEL.slide * smoothstep(4, 14, speed) : 0, 0.08);
    this.slideTone.to((1500 + speed * 22) * slow, 0.1);
    this.wind.to(CAR_LEVEL.wind * (c.supersonic ? 1 : 0.35 * smoothstep(14, 22, speed)), 0.2);
  }

  /** Fade out and let go of everything, for a voice that is replaced. */
  stop(): void { this.silence(0.05); this.end(); }

  silence(seconds = 0.05): void {
    this.loudness.to(0, seconds);
    // What the car was doing must not be heard when it comes back.
    for (const k of [this.tear, this.patter, this.scour, this.slide, this.boost]) k.to(0, seconds);
  }
}
