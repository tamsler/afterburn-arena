import type { Frame } from '../replay/frame';
import type { Settings } from '../settings';
import { GROUND, type ArenaId } from '../arenas';
import { FIELDS } from '../sim/arena';
import type { SimEvent } from '../sim/types';
import type { Soil } from '../turf';
import { CarVoice } from './car';
import { Crowd } from './crowd';
import {
  CENTER, crowdReaction, crowdThreat, cuesFor, Limits, place, slowLength, slowPitch,
  type Cue, type Ear, type SoundName,
} from './mix';
import { Chain, gain, loopNoise, filter, makeNoises, volumeGain, type Noises } from './mixer';
import { Show } from './shows';
import { playSound } from './sounds';

export interface Scene {
  frame: Frame;
  ear: Ear;
  /** Speed of game time, below 1 in slow motion. */
  rate: number;
  /** Seconds since the last update. */
  dt: number;
  /** `live` and `replay` play everything. `menu` leaves only a quiet crowd. */
  show: 'live' | 'replay' | 'menu';
  /** The match has stopped moving, so cars no longer make noise. */
  still: boolean;
  player: number;
  /** What each car does to the turf. */
  soil: readonly Soil[];
  /** In practice the stands are quieter. */
  practice: boolean;
  arena: ArenaId;
}

interface Shot { out: GainNode; sources: AudioScheduledSourceNode[]; menu: boolean }

interface Rig { ctx: AudioContext; chain: Chain; noise: Noises; crowd: Crowd }

/**
 * All sound in the game. It reads the same frames and events as the graphics. Until the browser
 * allows sound, and in browsers without it, every call does nothing.
 */
export class Sound {
  private rig: Rig | null = null;
  private failed = typeof AudioContext === 'undefined';
  private cars: CarVoice[] = [];
  private readonly shots = new Limits<Shot>();
  private fast: boolean[] = [];
  private lastShow: Scene['show'] | null = null;
  private arena: ArenaId = 'neon';
  /** What a goal set off, and at which end. */
  private readonly after = new Show();
  private end = 1;

  constructor(private readonly settings: Settings) {
    // Browsers only allow sound after a key press or click, so every one of them is a chance to start.
    for (const type of ['keydown', 'pointerdown'] as const) window.addEventListener(type, () => this.unlock(), true);
    document.addEventListener('visibilitychange', () => {
      if (!this.rig) return;
      if (document.hidden) this.rig.ctx.suspend().catch(() => {});
      else this.unlock();
    });
  }

  get running(): boolean { return this.rig?.ctx.state === 'running'; }
  /** The browser has sound but has not allowed it yet. */
  get blocked(): boolean { return !this.failed && !this.running; }

  unlock(): void {
    if (this.failed || document.hidden) return;
    try {
      this.rig ??= this.build();
      if (this.rig.ctx.state !== 'running') this.rig.ctx.resume().catch(() => {});
    } catch {
      // No usable sound device or support: play on in silence.
      this.failed = true;
      this.rig = null;
    }
  }

  private build(): Rig {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const chain = new Chain(ctx);
    const noise = makeNoises(ctx, Math.random);
    const rig = { ctx, chain, noise, crowd: new Crowd(ctx, chain.crowd, noise.white) };
    this.setVolumes(rig);
    return rig;
  }

  private setVolumes({ chain }: Rig): void {
    chain.volume.to(volumeGain(this.settings.volume));
    chain.crowdVolume.to(volumeGain(this.settings.crowd));
    chain.mute.to(this.settings.muted ? 0 : 1, 0.03);
  }

  /** Call after a setting changed. A crowd volume is played for a moment, so it can be judged. */
  changed(key: keyof Settings): void {
    // At once, since a pause would hide a change of arena that is taken back.
    if (key === 'arena') this.after.stop();
    if (!this.rig) return;
    this.setVolumes(this.rig);
    if (key !== 'crowd' || !this.running) return;
    const { ctx, chain, noise } = this.rig;
    const g = gain(ctx, chain.crowdPreview, 0);
    g.gain.setValueAtTime(0, ctx.currentTime);
    g.gain.linearRampToValueAtTime(0.4, ctx.currentTime + 0.08);
    g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.7);
    const source = loopNoise(ctx, noise.white, filter(ctx, g, 'bandpass', 700, 1.2), 0.9);
    source.stop(ctx.currentTime + 0.75);
  }

  /** A sound of the menus or the clock, which has no place in the arena. */
  menu(name: SoundName): void {
    if (this.running) this.shoot({ name, strength: 1, pos: null, car: null }, CENTER, 1, this.rig!.chain.menu);
  }

  tick(): void {
    if (this.running) this.shoot({ name: 'tick', strength: 1, pos: null, car: null }, CENTER, 1, this.rig!.chain.arena);
  }

  /** A training shot was made or missed. */
  result(made: boolean): void {
    if (this.running) this.shoot({ name: made ? 'made' : 'missed', strength: 1, pos: null, car: null }, CENTER, 1, this.rig!.chain.arena);
  }

  /** `soil` is how much of it an explosion throws up. */
  event(e: SimEvent, scene: Pick<Scene, 'frame' | 'ear' | 'rate' | 'show' | 'player' | 'arena'>, soil = 0): void {
    if (e.type === 'kickoff') this.after.stop();
    if (!this.running || scene.show === 'menu') return;
    this.enter(scene.arena);
    if (e.type === 'goal') { this.after.start(scene.arena); this.end = Math.sign(e.pos.z) || 1; }
    const { frame, ear, rate, show, player } = scene;
    const live = show === 'live';
    this.rig!.crowd.react(crowdReaction(e));
    for (const cue of cuesFor(e, frame, live, frame.cars[player]?.team, soil)) {
      const at = !cue.pos || (live && cue.car === player) ? CENTER : place(cue.pos, ear);
      // Match sounds keep their normal pitch in slow motion.
      this.shoot(cue, at, cue.pos || !live ? rate : 1, this.rig!.chain.arena);
    }
  }

  /** The arena is this one now. Cars get new voices if its floor is another, since a playing sound cannot be exchanged. */
  private enter(arena: ArenaId): void {
    if (arena === this.arena) return;
    if (GROUND[arena] !== GROUND[this.arena]) for (const v of this.cars.splice(0)) v.stop();
    this.arena = arena;
    this.after.stop();
  }

  private shoot(cue: Cue, at: { gain: number; pan: number }, rate: number, to: AudioNode): void {
    const { ctx, noise } = this.rig!;
    const now = ctx.currentTime;
    const loudness = at.gain * (0.2 + 0.8 * cue.strength);
    const stop = this.shots.admit(`${cue.name}:${cue.car}`, loudness, now);
    if (!stop) return;
    for (const s of stop) this.stop(s);
    const panner = ctx.createStereoPanner();
    panner.pan.value = at.pan;
    panner.connect(to);
    const out = gain(ctx, panner, at.gain);
    const varied = cue.pos ? 0.95 + Math.random() * 0.1 : 1;
    const { sources, end } = playSound(cue.name, {
      ctx, out, noise, random: Math.random, strength: cue.strength, ground: GROUND[this.arena],
      pitch: slowPitch(rate) * varied * (cue.pitch ?? 1), length: slowLength(rate),
    });
    // Unhook a finished sound, so that nothing is left behind it in the graph.
    let left = sources.length;
    for (const s of sources) s.onended = () => { if (--left === 0) panner.disconnect(); };
    this.shots.add({ out, sources, menu: to === this.rig!.chain.menu }, loudness, end);
  }

  private stop(s: Shot): void {
    const now = this.rig!.ctx.currentTime;
    s.out.gain.setTargetAtTime(0, now, 0.012);
    for (const source of s.sources) source.stop(now + 0.06);
  }

  /** End every short sound of the arena, for example when a replay is skipped. The click that did it goes on. */
  cut(): void {
    for (const s of this.shots.clear((shot) => !shot.menu)) this.stop(s);
    this.rig?.crowd.calm();
    this.after.stop();
  }

  /** Hold all arena sound. Menu sounds go on. */
  pause(): void {
    this.rig?.chain.arenaGate.to(0, 0.04);
    this.rig?.chain.crowdGate.to(0, 0.08);
  }

  update(scene: Scene): void {
    if (!this.rig || !this.running) return;
    const { ctx, chain, noise, crowd } = this.rig;
    const { frame, ear, rate, dt, show, still, player, practice, soil } = scene;
    const inMenu = show === 'menu';
    this.enter(scene.arena);
    // What is seen of a show ends when a replay begins, so what is heard of it does too.
    if (inMenu || show !== this.lastShow) this.after.stop();
    for (const { name, strength, pitch } of this.after.advance(dt * rate)) {
      // Like the explosion it is heard everywhere, but from the side where the goal is. The short slow motion
      // of a live goal does not bend it, so that its tones fit the horn. In a replay it is slowed like the rest.
      const { pan } = place({ x: 0, y: 4, z: this.end * FIELDS[frame.size].halfLength }, ear);
      this.shoot({ name, strength, pitch, pos: null, car: null }, { gain: 1, pan }, show === 'live' ? 1 : rate, chain.arena);
    }
    chain.arenaGate.to(inMenu ? 0 : 1, 0.04);
    chain.crowdGate.to(inMenu || practice ? 0.5 : 1, 0.15);
    crowd.update(inMenu ? 0 : crowdThreat(frame), dt);

    while (this.cars.length < frame.cars.length) this.cars.push(new CarVoice(ctx, chain.arena, noise, this.cars.length, GROUND[this.arena]));
    // Going from play to a replay or back is not a change of speed.
    if (show !== this.lastShow) this.fast = frame.cars.map((c) => c.supersonic);
    this.lastShow = show;
    this.cars.forEach((voice, i) => {
      const c = frame.cars[i];
      if (!c || inMenu || still) { voice.silence(); return; }
      const at = show === 'live' && i === player ? CENTER : place(c.pos, ear);
      voice.update(c, at, rate, soil[i]);
      if (c.supersonic && !this.fast[i]) this.shoot({ name: 'supersonic', strength: 1, pos: c.pos, car: i }, at, rate, chain.arena);
      this.fast[i] = c.supersonic;
    });
  }
}
