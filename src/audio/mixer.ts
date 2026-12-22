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

/** Two seconds of white noise, shared by everything that hisses, roars or cheers. */
export function makeNoise(ctx: BaseAudioContext, random: () => number): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
  return buffer;
}

export function loopNoise(ctx: BaseAudioContext, noise: AudioBuffer, to: AudioNode, speed = 1): AudioBufferSourceNode {
  const s = ctx.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  s.playbackRate.value = speed;
  s.connect(to);
  s.start();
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
