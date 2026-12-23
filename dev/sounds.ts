/** A page for listening to each sound, and the tools the browser tests use to measure them. */
import { ARENAS, GROUND, type ArenaId, type Ground } from '../src/arenas';
import { CarVoice } from '../src/audio/car';
import { Crowd } from '../src/audio/crowd';
import { CENTER, slowLength, slowPitch, type SoundName } from '../src/audio/mix';
import { Chain, makeNoises, type Noises } from '../src/audio/mixer';
import { Show } from '../src/audio/shows';
import { playSound, SOUND_NAMES } from '../src/audio/sounds';
import type { CarFrame } from '../src/replay/frame';
import { nextRandom } from '../src/sim/rng';
import type { Soil } from '../src/turf';

const car = (c: Partial<CarFrame> & { speed?: number } = {}): CarFrame => ({
  id: 0, team: 0, pos: { x: 0, y: 0, z: 0 }, rot: { x: 0, y: 0, z: 0, w: 1 }, spin: { x: 0, y: 0, z: 0 },
  up: { x: 0, y: 1, z: 0 }, wheels: [0, 0, 0, 0], steer: 0, throttle: 0, boost: 100, grounded: true, boosting: false,
  supersonic: false, sliding: false, dodging: false, demolished: false, ...c, vel: { x: 0, y: 0, z: c.speed ?? 0 },
});

export interface Measured { peak: number; rms: number; seconds: number; pitch: number; bright: number; valid: boolean }

const RATE = 44100;
const seeded = () => { const s = { rng: 7 }; return () => nextRandom(s); };

/** Render without speakers and measure the result from `from` seconds on. */
async function measure(seconds: number, build: (ctx: OfflineAudioContext, noise: Noises, random: () => number) => void, from = 0): Promise<Measured> {
  const ctx = new OfflineAudioContext(2, RATE * seconds, RATE);
  const random = seeded();
  build(ctx, makeNoises(ctx, random), random);
  const out = await ctx.startRendering();
  const [a, b] = [out.getChannelData(0), out.getChannelData(1)];
  let peak = 0, sum = 0, edges = 0, before = 0, last = 0, crossings = 0, valid = true, low = 0;
  for (let i = Math.floor(from * RATE); i < a.length; i++) {
    const x = (a[i] + b[i]) / 2;
    if (!Number.isFinite(a[i] + b[i])) valid = false;
    const m = Math.max(Math.abs(a[i]), Math.abs(b[i]));
    peak = Math.max(peak, m);
    sum += x * x;
    edges += (x - before) ** 2;
    before = x;
    if (m > 1e-4) last = i;
    // How much changes from one sample to the next grows with the share of high tones.
    // Zero crossings per second give a rough pitch. A light low-pass keeps hiss from dominating it.
    const next = low + (x - low) * 0.12;
    if (low <= 0 && next > 0) crossings++;
    low = next;
  }
  const n = a.length - Math.floor(from * RATE);
  return { peak, rms: Math.sqrt(sum / n), seconds: last / RATE, pitch: (crossings * RATE) / n, bright: Math.sqrt(edges / (sum || 1)), valid };
}

/** Nothing can be done halfway through a rendering in every browser, so changes get their time in advance. */
function planned(ctx: OfflineAudioContext): { ctx: BaseAudioContext; at(time: number): void } {
  let now = 0;
  const later = new Proxy(ctx, { get: (real, key) => {
    if (key === 'currentTime') return now;
    const value = Reflect.get(real, key, real) as unknown;
    return typeof value === 'function' ? value.bind(real) : value;
  } });
  return { ctx: later, at: (time) => { now = time; } };
}

const lab = {
  names: SOUND_NAMES,
  tone: () => measure(1, (ctx) => {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = 440; g.gain.value = 0.5; o.connect(g).connect(ctx.destination); o.start(); o.stop(0.5);
  }),
  shot: (name: SoundName, strength = 1, rate = 1, seconds = 5, ground: Ground = 'turf') => measure(seconds, (ctx, noise, random) => {
    playSound(name, { ctx, out: ctx.destination, noise, random, strength, ground, pitch: slowPitch(rate), length: slowLength(rate) });
  }),
  car: (c: Parameters<typeof car>[0], rate = 1, soil?: Soil, ground: Ground = 'turf') => measure(1.5, (ctx, noise) => {
    new CarVoice(ctx, ctx.destination, noise, 0, ground).update(car(c), CENTER, rate, soil);
  }, 0.75),
  /** A car that tears the turf, is demolished and comes back a moment later, measured from then on. */
  comeback: () => measure(1.6, (ctx, noise) => {
    const plan = planned(ctx);
    const voice = new CarVoice(plan.ctx, ctx.destination, noise);
    const quiet = { tear: 0, flame: 0 };
    voice.update(car(), CENTER, 1, { tear: 1, flame: 0 });
    plan.at(0.9);
    voice.update(car({ demolished: true }), CENTER, 1, quiet);
    plan.at(1);
    voice.update(car(), CENTER, 1, quiet);
  }, 1),
  /** A car that tears the ground until its voice is replaced after half a second, measured from soon after that. */
  replaced: () => measure(1.4, (ctx, noise) => {
    const plan = planned(ctx);
    const voice = new CarVoice(plan.ctx, ctx.destination, noise);
    voice.update(car({ speed: 14 }), CENTER, 1, { tear: 1, flame: 0 });
    plan.at(0.5);
    voice.stop();
  }, 0.7),
  /** The show after a goal by itself, or what is heard with it, in a part of the time. */
  show: (arena: ArenaId, what: 'show' | 'goal' | 'explosion' | 'horn', from: number, to: number) => measure(to, (ctx, noise, random) => {
    const plan = planned(ctx);
    const play = (name: SoundName, strength: number, pitch = 1) => playSound(name, { ctx: plan.ctx, out: ctx.destination, noise, random, strength, pitch, length: 1 });
    if (what !== 'show') { for (const name of what === 'goal' ? ['explosion', 'horn'] as const : [what]) play(name, 1); return; }
    const show = new Show();
    show.start(arena);
    for (let t = 0; t < 3.2; t += 1 / 60) { plan.at(t); for (const s of show.advance(1 / 60)) play(s.name, s.strength, s.pitch); }
  }, from),
  /** The crowd after `seconds` of the given danger, with an optional reaction at the start. */
  crowd: (threat: number, reaction = 0, settle = 3) => measure(2, (ctx, noise) => {
    const crowd = new Crowd(ctx, ctx.destination, noise.white);
    crowd.react(reaction);
    for (let t = 0; t < settle; t += 1 / 60) crowd.update(threat, 1 / 60);
  }, 1),
  /** The loudest moment the game can produce, through the real output chain at full volume. */
  everything: (ground: Ground = 'turf') => measure(4, (ctx, noise, random) => {
    const chain = new Chain(ctx);
    chain.arenaGate.to(1, 0); chain.crowdGate.to(1, 0);
    for (let i = 0; i < 4; i++) {
      new CarVoice(ctx, chain.arena, noise, i, ground).update(car({ speed: 23, boosting: true, supersonic: true, sliding: true }), CENTER, 1, { tear: 1, flame: 1 });
    }
    const crowd = new Crowd(ctx, chain.crowd, noise.white);
    crowd.react(1); crowd.update(1, 1);
    for (const name of ['explosion', 'horn', 'demo', 'hit', 'bump', 'supersonic', 'soil', 'land', 'landGlass', 'bounce', 'bounceGlass', 'climb', 'fire', 'crack', 'chime', 'surge', 'net', 'flap', 'flash'] as const) {
      playSound(name, { ctx, out: chain.arena, noise, random, ground, strength: 1, pitch: 1, length: 1 });
    }
  }),
};
export type Lab = typeof lab;
Object.assign(window, { lab });

// --- The page itself ---
const $ = (id: string) => document.getElementById(id)!;
const value = (id: string) => Number(($(id) as HTMLInputElement).value);
const arena = () => ($('arena') as HTMLSelectElement).value as ArenaId;
for (const [id, name] of Object.entries(ARENAS)) $('arena').append(new Option(name, id));
$('arena').onchange = () => {
  if (!live) return;
  live.voice.stop();
  live.voice = new CarVoice(live.ctx, live.chain.arena, live.noise, 0, GROUND[arena()]);
};
const show = new Show();
let live: { ctx: AudioContext; chain: Chain; noise: Noises; voice: CarVoice; crowd: Crowd } | null = null;
const state = { engine: false, boosting: false, flame: false, tearing: false, squeal: false, supersonic: false, crowd: false };

function start() {
  if (!live) {
    const ctx = new AudioContext();
    const chain = new Chain(ctx);
    chain.arenaGate.to(1); chain.crowdGate.to(1);
    chain.volume.to(0.57); chain.crowdVolume.to(0.44);
    const noise = makeNoises(ctx, Math.random);
    live = { ctx, chain, noise, voice: new CarVoice(ctx, chain.arena, noise, 0, GROUND[arena()]), crowd: new Crowd(ctx, chain.crowd, noise.white) };
    chain.crowdGate.to(0);
    setInterval(() => {
      const { voice, crowd } = live!;
      const { engine, boosting, flame, tearing, squeal, supersonic } = state;
      if (engine || boosting || flame || tearing || squeal || supersonic) {
        const up = { x: squeal ? 1 : 0, y: squeal ? 0 : 1, z: 0 };
        const c = car({ boosting: boosting || flame, sliding: squeal, supersonic, up, speed: value('speed'), throttle: engine ? 1 : 0 });
        voice.update(c, CENTER, value('rate'), { tear: tearing ? value('tear') : 0, flame: flame ? 1 : 0 });
      } else voice.silence();
      chain.crowdGate.to(state.crowd ? 1 : 0);
      for (const s of show.advance(value('rate') / 60)) play(s.name, s.strength, s.pitch);
      crowd.update(value('threat'), 1 / 60);
    }, 1000 / 60);
  }
  void live.ctx.resume();
  return live;
}
const button = (to: string, label: string, go: (b: HTMLButtonElement) => void) => {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => { start(); go(b); };
  $(to).append(b);
};
function play(name: SoundName, strength: number, pitch = 1) {
  const { ctx, chain, noise } = live!;
  playSound(name, { ctx, out: chain.arena, noise, random: Math.random, strength, ground: GROUND[arena()], pitch: slowPitch(value('rate')) * pitch, length: slowLength(value('rate')) });
}
for (const name of SOUND_NAMES) button('shots', name, () => play(name, value('strength')));
$('goal').onclick = () => {
  start();
  for (const name of ['explosion', 'soil', 'horn'] as const) play(name, 1);
  show.start(arena());
};
for (const [to, key] of [['car', 'engine'], ['car', 'boosting'], ['car', 'flame'], ['car', 'tearing'], ['car', 'squeal'], ['car', 'supersonic'], ['crowd', 'crowd']] as const) {
  button(to, key, (b) => { state[key] = !state[key]; b.classList.toggle('on', state[key]); });
}
button('crowd', 'goal cheer', () => live!.crowd.react(1));
button('crowd', 'save', () => live!.crowd.react(0.65));
