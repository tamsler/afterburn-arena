/** A value that glides to its target, so that changes never click. */
export class Knob {
  private target: number;

  constructor(private readonly ctx: BaseAudioContext, private readonly param: AudioParam, value = 0) {
    this.target = value;
    param.setValueAtTime(value, 0);
  }

  to(value: number, seconds = 0.05): void {
    // Skip changes too small to hear, since most knobs are set on every frame.
    if (value === this.target || (value !== 0 && Math.abs(value - this.target) < Math.abs(this.target) * 0.004)) return;
    this.target = value;
    this.param.setTargetAtTime(value, this.ctx.currentTime, seconds / 3);
  }
}

export const gain = (ctx: BaseAudioContext, to: AudioNode, value = 1): GainNode => {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(to);
  return g;
};

export const filter = (ctx: BaseAudioContext, to: AudioNode, type: BiquadFilterType, hz: number, q = 0.7): BiquadFilterNode => {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  f.connect(to);
  return f;
};

/** Noise that is made once and shared by everything that needs it. */
export interface Noises {
  /** Even noise, for all that hisses, roars or cheers. */
  white: AudioBuffer;
  /** Noise broken into many small grains, like soil and roots giving way. */
  crackle: AudioBuffer;
  /** A few sharp grains, like clods that hit something. */
  patter: AudioBuffer;
  /** Countless tiny grains that flow together, thicker and thinner by turns. */
  sand: AudioBuffer;
  /** Fine grains that hit something. */
  spray: AudioBuffer;
  /** Short creaks: grains that follow each other so quickly that they have a pitch. */
  snow: AudioBuffer;
  /** Soft lumps that hit something. */
  lumps: AudioBuffer;
}

export function makeNoises(ctx: BaseAudioContext, random: () => number): Noises {
  const buffer = (seconds: number, fill: (data: Float32Array) => void) => {
    const b = ctx.createBuffer(1, Math.round(ctx.sampleRate * seconds), ctx.sampleRate);
    fill(b.getChannelData(0));
    return b;
  };
  /** Each grain starts at full strength and dies away within `from` to `to` seconds. */
  const grains = (perSecond: number, from: number, to: number, uneven = 0) => (data: Float32Array) => {
    for (let n = Math.round((data.length / ctx.sampleRate) * perSecond); n > 0; n--) {
      const start = Math.floor(random() * data.length);
      // Whole waves over the length of the loop, so that it has no seam here either.
      const turn = (start / data.length) * Math.PI * 2;
      if (uneven > 0 && random() < uneven * (0.5 + 0.3 * Math.sin(turn * 7) + 0.2 * Math.sin(turn * 17 + 1))) continue;
      const length = (from + (to - from) * random()) * ctx.sampleRate;
      // Most grains are small.
      const level = 0.3 + 1.5 * random() ** 3;
      // Those at the end go on at the beginning, so that the loop has no seam.
      for (let i = 0; i < length; i++) data[(start + i) % data.length] += (random() * 2 - 1) * level * (1 - i / length) ** 3;
    }
  };
  /** Packed snow sticks and slips a few hundred times a second, and each slip rings a little. */
  const creaks = (perSecond: number) => (data: Float32Array) => {
    for (let n = Math.round((data.length / ctx.sampleRate) * perSecond); n > 0; n--) {
      let at = random() * data.length;
      const gap = ctx.sampleRate / (170 + 260 * random());
      const slips = 5 + Math.floor(random() * 14);
      const ring = ((900 + 1500 * random()) / ctx.sampleRate) * Math.PI * 2;
      const level = 0.25 + 0.75 * random() ** 2;
      const length = 0.004 * ctx.sampleRate;
      for (let k = 0; k < slips; k++) {
        const swell = Math.sin(((k + 1) / (slips + 1)) * Math.PI);
        const start = Math.floor(at);
        for (let i = 0; i < length; i++) data[(start + i) % data.length] += (0.7 * Math.sin(ring * i) + 0.6 * (random() * 2 - 1)) * level * swell * (1 - i / length) ** 3;
        at += gap * (0.85 + 0.3 * random());
      }
    }
  };
  // What only some arenas need is made when it is first asked for, so that sound starts without a pause.
  const made: Partial<Noises> = {};
  return {
    white: buffer(2, (data) => { for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1; }),
    // Odd lengths, so that the two never fall into a rhythm together.
    crackle: buffer(4.3, grains(110, 0.004, 0.03)),
    patter: buffer(6.1, grains(16, 0.003, 0.014)),
    get sand() { return made.sand ??= buffer(3.7, grains(1500, 0.0008, 0.004, 0.8)); },
    get snow() { return made.snow ??= buffer(4.7, creaks(26)); },
    get lumps() { return made.lumps ??= buffer(5.9, grains(14, 0.012, 0.035)); },
    get spray() { return made.spray ??= buffer(5.3, grains(130, 0.0008, 0.003, 0.9)); },
  };
}

/** `from` is where in the loop to begin, so that several cars do not play the same grains. */
export function loopNoise(ctx: BaseAudioContext, noise: AudioBuffer, to: AudioNode, speed = 1, from = 0): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  s.playbackRate.value = speed;
  s.connect(to);
  s.start(0, from % noise.duration);
  return s;
}

/** Steps of the volume settings are spaced so that each sounds like an even change. */
export const volumeGain = (percent: number): number => (percent / 100) ** 1.6;

/** Leaves normal levels alone and rounds off anything that would go past full scale. */
function softClip(): Float32Array<ArrayBuffer> {
  const n = 2049;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 4 - 2;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27));
  }
  return curve;
}

/**
 * The path from sounds to the speakers. Pausing, volume and mute each have their own control, so
 * that they never undo one another.
 */
export class Chain {
  /** Cars, hits and match sounds. */
  readonly arena: GainNode;
  readonly crowd: GainNode;
  readonly menu: GainNode;
  /** What is left of the arena and crowd after the pause control, and of everything after mute. */
  readonly arenaOut: GainNode;
  readonly crowdOut: GainNode;
  readonly allOut: GainNode;
  /** Past the pause control, so that a new crowd volume can be heard while paused. */
  readonly crowdPreview: GainNode;
  readonly arenaGate: Knob;
  readonly crowdGate: Knob;
  readonly crowdVolume: Knob;
  readonly volume: Knob;
  readonly mute: Knob;

  constructor(ctx: BaseAudioContext) {
    const clip = ctx.createWaveShaper();
    clip.curve = softClip();
    clip.connect(ctx.destination);
    // The curve covers levels up to 2, and a wave shaper reads its input from -1 to 1.
    const trim = gain(ctx, clip, 0.5 * 0.7);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 10;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.18;
    limiter.connect(trim);
    const mute = gain(ctx, limiter, 1);
    const master = gain(ctx, mute, 1);
    const crowdVolume = gain(ctx, master, 1);
    const crowdGate = gain(ctx, crowdVolume, 0);
    const arenaGate = gain(ctx, master, 0);
    this.arenaOut = arenaGate;
    this.crowdOut = crowdGate;
    this.allOut = mute;
    this.arena = gain(ctx, arenaGate);
    this.crowd = gain(ctx, crowdGate);
    this.menu = gain(ctx, master);
    this.crowdPreview = gain(ctx, crowdVolume);
    this.mute = new Knob(ctx, mute.gain, 1);
    this.volume = new Knob(ctx, master.gain, 1);
    this.crowdVolume = new Knob(ctx, crowdVolume.gain, 1);
    this.crowdGate = new Knob(ctx, crowdGate.gain, 0);
    this.arenaGate = new Knob(ctx, arenaGate.gain, 0);
  }
}
