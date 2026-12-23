import type { Ground } from '../arenas';
import { GRIT } from './grit';
import { filter, gain, type Noises } from './mixer';
import type { SoundName } from './mix';

/** Everything a short sound needs in order to play. */
export interface Stage {
  ctx: BaseAudioContext;
  out: AudioNode;
  noise: Noises;
  random: () => number;
  /** From 0 to 1. */
  strength: number;
  /** Pitch and length are changed in slow motion, and pitch also varies a little each time. */
  pitch: number;
  length: number;
  /** What the floor is made of. Turf if left out. */
  ground?: Ground;
}

/** Loudness of each sound. All balancing between short sounds happens here. */
export const LEVEL: Record<SoundName, number> = {
  jump: 0.3, jump2: 0.32, dodge: 0.55, land: 0.55, landGlass: 0.45, bump: 0.6, padSmall: 0.2, padLarge: 0.3, demo: 0.95,
  respawn: 0.3, supersonic: 0.45, hit: 0.95, bounce: 0.55, bounceGlass: 0.45, soil: 0.85, count: 0.42, go: 0.5, explosion: 0.75, horn: 0.85,
  overtime: 0.7, tick: 0.18, win: 0.7, loss: 0.6, made: 0.32, missed: 0.34, climb: 0.18, fire: 0.62, crack: 0.32, chime: 0.23, surge: 0.5, net: 0.85, flap: 0.55, flash: 0.19, menuMove: 0.1, menuChange: 0.14, menuPick: 0.2, menuBack: 0.16,
};

interface Shape { time: number; level?: number; attack?: number; delay?: number }

/** Collects the parts of one sound. */
class Builder {
  readonly sources: AudioScheduledSourceNode[] = [];
  end: number;
  readonly k: number;

  constructor(private readonly s: Stage) {
    this.end = s.ctx.currentTime;
    this.k = s.strength;
  }

  /** A volume curve: a quick rise, then a fade to silence. */
  private envelope({ time, level = 1, attack = 0.004, delay = 0 }: Shape): { node: GainNode; from: number; to: number } {
    const from = this.s.ctx.currentTime + delay * this.s.length;
    const to = from + time * this.s.length;
    const node = gain(this.s.ctx, this.s.out, 0);
    node.gain.setValueAtTime(0, from);
    // A slow swell stretches with the sound. A hard start stays hard.
    node.gain.linearRampToValueAtTime(level, from + (attack > 0.1 ? attack * this.s.length : attack));
    // The fade cannot aim at zero, not even for a part that is left out.
    node.gain.exponentialRampToValueAtTime(Math.max(level * 0.001, 1e-6), to);
    node.gain.linearRampToValueAtTime(0, to + 0.005);
    this.end = Math.max(this.end, to + 0.01);
    return { node, from, to };
  }

  private run(source: AudioScheduledSourceNode, from: number, to: number, offset?: number): void {
    if (offset === undefined) source.start(from);
    else (source as AudioBufferSourceNode).start(from, offset);
    source.stop(to + 0.01);
    this.sources.push(source);
  }

  tone(type: OscillatorType, hz: number, toHz: number, shape: Shape): this {
    const { node, from, to } = this.envelope(shape);
    const o = this.s.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(hz * this.s.pitch, from);
    if (toHz !== hz) o.frequency.exponentialRampToValueAtTime(toHz * this.s.pitch, to);
    o.connect(node);
    this.run(o, from, to);
    return this;
  }

  /** Filtered noise whose filter slides from one frequency to another. */
  hiss(type: BiquadFilterType, hz: number, toHz: number, shape: Shape, q = 0.8, of: keyof Noises = 'white'): this {
    const { node, from, to } = this.envelope(shape);
    const f = filter(this.s.ctx, node, type, hz, q);
    f.frequency.setValueAtTime(hz * this.s.pitch, from);
    if (toHz !== hz) f.frequency.exponentialRampToValueAtTime(toHz * this.s.pitch, to);
    const n = this.s.ctx.createBufferSource();
    n.buffer = this.s.noise[of];
    n.loop = true;
    n.connect(f);
    this.run(n, from, to, this.s.random() * n.buffer.duration * 0.95);
    return this;
  }

  /** The ground that breaks or falls. The numbers are those for turf. */
  soil(how: 'press' | 'fall', of: 'grains' | 'bits', hz: number, toHz: number, shape: Shape): this {
    const grit = GRIT[this.s.ground ?? 'turf'];
    const { pitch, time } = grit.hit;
    return this.hiss('bandpass', hz * pitch, toHz * pitch, { ...shape, time: shape.time * time, level: (shape.level ?? 1) * grit.hit[how] }, 0.5, grit[of]);
  }

  /** A held chord of bright waves with its top rolled off, like a stadium horn. */
  brass(notes: number[], { time, level = 1, delay = 0 }: Shape): this {
    const { ctx } = this.s;
    const from = ctx.currentTime + delay * this.s.length;
    const to = from + time * this.s.length;
    const node = gain(ctx, this.s.out, 0);
    node.gain.setValueAtTime(0, from);
    node.gain.linearRampToValueAtTime(level, from + 0.05);
    node.gain.setValueAtTime(level, Math.max(from + 0.05, to - 0.25));
    node.gain.linearRampToValueAtTime(0, to);
    const f = filter(ctx, node, 'lowpass', 1500, 0.9);
    for (const hz of notes) for (const detune of [-7, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz * this.s.pitch;
      o.detune.value = detune;
      o.connect(gain(ctx, f, 0.5 / notes.length));
      this.run(o, from, to);
    }
    this.end = Math.max(this.end, to + 0.01);
    return this;
  }
}

const RECIPE: Record<SoundName, (b: Builder) => void> = {
  jump: (b) => { b.tone('sine', 150, 380, { time: 0.16, level: 0.8 }).hiss('bandpass', 700, 1600, { time: 0.12, level: 0.5 }); },
  jump2: (b) => { b.tone('triangle', 260, 620, { time: 0.17, level: 0.8 }).hiss('bandpass', 1200, 2600, { time: 0.14, level: 0.5 }); },
  dodge: (b) => {
    b.hiss('bandpass', 420, 2100, { time: 0.34, level: 1.3, attack: 0.05 }, 1.2)
      .tone('triangle', 330, 110, { time: 0.26, level: 0.5 });
  },
  land: (b) => {
    const v = 0.25 + 0.75 * b.k;
    b.tone('sine', 110 - 30 * b.k, 38, { time: 0.15 + 0.14 * b.k, level: v }).hiss('lowpass', 600, 140, { time: 0.12, level: 0.5 * v })
      .soil('press', 'grains', 750, 320, { time: 0.16 + 0.3 * b.k, level: 1.5 * v * (0.3 + 0.7 * b.k), attack: 0.008 });
  },
  landGlass: (b) => {
    const v = 0.25 + 0.75 * b.k;
    b.tone('sine', 230 - 40 * b.k, 105, { time: 0.1 + 0.07 * b.k, level: 0.9 * v }).tone('triangle', 690, 610, { time: 0.09, level: 0.16 * v })
      .hiss('bandpass', 3400, 1800, { time: 0.07, level: 1.1 * v });
  },
  bump: (b) => {
    const v = 0.3 + 0.7 * b.k;
    b.tone('sine', 170, 60, { time: 0.18, level: v }).hiss('bandpass', 1400, 500, { time: 0.14, level: v }, 0.9);
    for (const hz of [311, 467, 733]) b.tone('triangle', hz, hz * 0.96, { time: 0.22, level: 0.16 * v });
  },
  padSmall: (b) => { b.tone('sine', 880, 880, { time: 0.1, level: 0.7 }).tone('sine', 1320, 1320, { time: 0.16, level: 0.7, delay: 0.05 }); },
  padLarge: (b) => {
    [330, 440, 660, 880, 1320].forEach((hz, i) => b.tone('triangle', hz, hz, { time: 0.5 - i * 0.03, level: 0.4, delay: i * 0.045 }));
    b.tone('sine', 110, 220, { time: 0.45, level: 0.7 }).hiss('bandpass', 600, 3200, { time: 0.45, level: 0.3, attack: 0.1 });
  },
  demo: (b) => {
    b.tone('sine', 125, 28, { time: 0.9, level: 1 }).hiss('lowpass', 3600, 160, { time: 0.95, level: 0.9 })
      .hiss('bandpass', 2600, 900, { time: 0.22, level: 0.7 }, 1.5);
    for (const hz of [277, 419, 652]) b.tone('triangle', hz, hz * 0.9, { time: 0.4, level: 0.13, delay: 0.02 });
  },
  respawn: (b) => { b.tone('sine', 220, 880, { time: 0.4, level: 0.7, attack: 0.05 }).tone('triangle', 440, 1320, { time: 0.45, level: 0.3, attack: 0.08 }); },
  supersonic: (b) => { b.hiss('bandpass', 2600, 500, { time: 0.45, level: 1.2 }, 0.8).tone('sine', 90, 45, { time: 0.35, level: 0.9 }); },
  // Harder contact is louder, longer and deeper.
  hit: (b) => {
    const v = 0.14 + 0.86 * b.k ** 0.8;
    b.tone('sine', 300 - 150 * b.k, 110 - 65 * b.k, { time: 0.13 + 0.27 * b.k, level: v })
      .tone('triangle', 420 - 160 * b.k, 200 - 90 * b.k, { time: 0.09 + 0.06 * b.k, level: 0.45 * v })
      .hiss('bandpass', 2400 - 1100 * b.k, 700, { time: 0.05 + 0.09 * b.k, level: 0.7 * v });
  },
  bounce: (b) => {
    const v = 0.12 + 0.88 * b.k;
    b.tone('sine', 220 - 90 * b.k, 85 - 35 * b.k, { time: 0.12 + 0.18 * b.k, level: v }).hiss('lowpass', 900, 200, { time: 0.07, level: 0.4 * v })
      .soil('press', 'grains', 800, 340, { time: 0.1 + 0.3 * b.k, level: 1.3 * v * b.k, attack: 0.006 });
  },
  bounceGlass: (b) => {
    const v = 0.12 + 0.88 * b.k;
    b.tone('sine', 380 - 120 * b.k, 190 - 60 * b.k, { time: 0.1 + 0.12 * b.k, level: v }).tone('triangle', 1040 - 160 * b.k, 900 - 160 * b.k, { time: 0.12 + 0.1 * b.k, level: 0.28 * v })
      .hiss('bandpass', 3800, 2000, { time: 0.08, level: 1.1 * v });
  },
  // Clods come down over a second or so, the heavy ones first.
  soil: (b) => {
    const v = 0.3 + 0.7 * b.k;
    b.soil('fall', 'grains', 900, 420, { time: 0.9 + 0.5 * b.k, level: 1.6 * v, attack: 0.18, delay: 0.12 })
      .soil('fall', 'bits', 1300, 1900, { time: 1.4 + 0.6 * b.k, level: 1.5 * v, attack: 0.3, delay: 0.25 });
  },
  count: (b) => { b.tone('triangle', 440, 440, { time: 0.22, level: 0.9 }).tone('sine', 880, 880, { time: 0.14, level: 0.3 }); },
  go: (b) => { for (const hz of [880, 1108.7, 1318.5]) b.tone('triangle', hz, hz, { time: 0.6, level: 0.4 }); },
  explosion: (b) => {
    b.tone('sine', 105, 24, { time: 1.5, level: 1 }).tone('sine', 58, 30, { time: 1.7, level: 0.6 })
      .hiss('lowpass', 5200, 130, { time: 1.7, level: 0.9 }).hiss('bandpass', 1800, 400, { time: 0.4, level: 0.6 });
  },
  horn: (b) => { b.brass([233.1, 293.7, 349.2, 466.2], { time: 0.55 }).brass([233.1, 293.7, 349.2, 466.2], { time: 1.35, delay: 0.68 }); },
  overtime: (b) => { b.brass([196, 293.7], { time: 0.3 }).brass([220, 329.6], { time: 0.3, delay: 0.34 }).brass([293.7, 440, 587.3], { time: 0.95, delay: 0.68 }); },
  tick: (b) => { b.tone('square', 1050, 1050, { time: 0.05, level: 0.7, attack: 0.001 }); },
  win: (b) => { [[261.6, 392], [329.6, 493.9], [392, 587.3]].forEach((n, i) => b.brass(n, { time: 0.24, delay: i * 0.2 })); b.brass([523.3, 659.3, 784], { time: 1.2, delay: 0.6 }); },
  loss: (b) => { [[392, 466.2], [349.2, 415.3], [311.1, 370]].forEach((n, i) => b.brass(n, { time: 0.32, delay: i * 0.28 })); b.brass([196, 233.1, 293.7], { time: 1.1, delay: 0.84 }); },
  // The same key as the goal horn, since the two are often heard together.
  made: (b) => { [932.3, 1174.7, 1396.9].forEach((hz, i) => b.tone('triangle', hz, hz, { time: 0.4 - i * 0.05, level: 0.5, delay: i * 0.08 })); },
  missed: (b) => { b.tone('triangle', 330, 311, { time: 0.18, level: 0.7 }).tone('triangle', 233, 208, { time: 0.34, level: 0.8, delay: 0.16 }); },
  // Low in the chord of the horn. It swells until the light has reached the fires.
  climb: (b) => {
    b.tone('triangle', 58.3, 116.5, { time: 1.15, level: 0.9, attack: 0.7 }).tone('sine', 116.5, 233.1, { time: 1.1, level: 0.5, attack: 0.75 })
      .hiss('bandpass', 260, 1100, { time: 1.05, level: 1.3, attack: 0.7 }, 1.1);
  },
  // Air is sucked in, then the flame roars and crackles.
  fire: (b) => {
    const v = 0.4 + 0.6 * b.k;
    b.hiss('bandpass', 260, 760, { time: 1.15, level: 1.5 * v, attack: 0.09 }, 0.7).hiss('lowpass', 1500, 180, { time: 0.9, level: 0.7 * v, attack: 0.05 })
      .tone('sine', 82, 40, { time: 0.4, level: 0.6 * v, attack: 0.03 })
      .hiss('bandpass', 2600, 1700, { time: 1.2, level: 0.9 * v, attack: 0.12, delay: 0.1 }, 0.6, 'crackle');
  },
  // A sharp split, splinters after it, and the falling whistle that runs through a sheet of ice.
  crack: (b) => {
    const v = 0.3 + 0.7 * b.k;
    b.hiss('highpass', 2200, 1500, { time: 0.05, level: 1.2 * v, attack: 0.001 }).tone('sine', 3200, 420, { time: 0.16, level: 0.5 * v, attack: 0.002 })
      .hiss('bandpass', 1300, 700, { time: 0.13, level: 1.1 * v, attack: 0.001 }, 1.2);
    for (const [delay, level] of [[0.045, 0.7], [0.075, 0.45], [0.13, 0.55], [0.2, 0.3]]) b.hiss('highpass', 2800 + 900 * level, 2400, { time: 0.03, level: level * v, attack: 0.001, delay });
  },
  // Struck glass: a pure tone, with overtones that do not fit it and die first.
  chime: (b) => {
    const v = 0.3 + 0.7 * b.k;
    b.tone('sine', 466.2, 466.2, { time: 0.9, level: v, attack: 0.003 }).tone('sine', 1286, 1286, { time: 0.4, level: 0.4 * v, attack: 0.002 })
      .tone('sine', 2518, 2518, { time: 0.18, level: 0.2 * v, attack: 0.001 });
  },
  surge: (b) => {
    const v = 0.25 + 0.75 * b.k;
    b.tone('sawtooth', 116.5, 233.1, { time: 0.42, level: 0.42 * v, attack: 0.05 }).tone('square', 233.1, 466.2, { time: 0.34, level: 0.2 * v, attack: 0.05 })
      .hiss('bandpass', 900, 3600, { time: 0.4, level: 0.8 * v, attack: 0.06 }, 2.2).hiss('highpass', 4200, 5200, { time: 0.36, level: 0.45 * v, attack: 0.02 }, 0.7, 'crackle');
  },
  // The ropes tighten with a jerk, then swing back.
  net: (b) => {
    b.hiss('bandpass', 620, 260, { time: 0.22, level: 1.3, attack: 0.012 }, 0.9).hiss('bandpass', 3000, 1500, { time: 0.3, level: 0.7, attack: 0.02 }, 0.7, 'crackle')
      .hiss('bandpass', 420, 700, { time: 0.4, level: 0.5, attack: 0.16, delay: 0.24 }, 0.9);
  },
  // Cloth that cracks like a whip.
  flap: (b) => {
    const v = 0.2 + 0.8 * b.k;
    b.hiss('bandpass', 520, 1500, { time: 0.1, level: 1.1 * v, attack: 0.05 }, 0.9).hiss('bandpass', 1900, 800, { time: 0.09, level: 1.5 * v, attack: 0.002, delay: 0.06 }, 0.8)
      .tone('sine', 150, 80, { time: 0.09, level: 0.5 * v, delay: 0.06 });
  },
  flash: (b) => { b.tone('square', 932.3, 932.3, { time: 0.1, level: 0.6, attack: 0.002 }).tone('sine', 1864.7, 1864.7, { time: 0.12, level: 0.5, attack: 0.002 }); },
  menuMove: (b) => { b.tone('sine', 620, 620, { time: 0.05 }); },
  menuChange: (b) => { b.tone('triangle', 520, 700, { time: 0.07 }); },
  menuPick: (b) => { b.tone('triangle', 520, 520, { time: 0.08 }).tone('triangle', 784, 784, { time: 0.14, delay: 0.05 }); },
  menuBack: (b) => { b.tone('triangle', 520, 520, { time: 0.07 }).tone('triangle', 370, 370, { time: 0.12, delay: 0.05 }); },
};

export const SOUND_NAMES = Object.keys(RECIPE) as SoundName[];

/** Start a sound now. Returns its parts, and when it ends. */
export function playSound(name: SoundName, stage: Stage): { sources: AudioScheduledSourceNode[]; end: number } {
  const b = new Builder({ ...stage, out: gain(stage.ctx, stage.out, LEVEL[name]) });
  RECIPE[name](b);
  return { sources: b.sources, end: b.end };
}
