import { clockTicks } from './audio/mix';
import { Sound, type Scene } from './audio/sound';
import { Bots } from './bots/bots';
import { Input, type MenuKey } from './input/input';
import { FixedLoop } from './loop';
import { ChaseCamera, OrbitCamera, ReplayCamera, type CameraPose } from './render/camera';
import { TEAM_CSS } from './render/palette';
import { World } from './render/world';
import { blendFrames, takeFrame, type Frame } from './replay/frame';
import { Playback, Recorder } from './replay/replay';
import { saveSettings, type Settings } from './settings';
import { DT } from './sim/constants';
import { smoothstep } from './sim/math';
import { createMatch, endReplay, stepMatch } from './sim/match';
import { neutralInput, other, type ControlInput, type MatchState, type SimEvent } from './sim/types';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';

const PLAYER = 0;
/** Stands in for the camera before the first frame of a match, when only sounds without a place can play. */
const NOWHERE: CameraPose = { pos: { x: 0, y: 5, z: 0 }, look: { x: 0, y: 5, z: 1 }, up: { x: 0, y: 1, z: 0 }, fov: 90 };
const BOT_NAMES = ['Rivet', 'Comet', 'Sprocket', 'Nova', 'Dynamo', 'Gasket', 'Pixel', 'Torque', 'Ember', 'Zigzag', 'Mango', 'Static'];

export class Game {
  mode: 'menu' | 'match' = 'menu';
  match!: MatchState;
  paused = false;
  playback: Playback | null = null;
  private bots!: Bots;
  private names: string[] = [];
  private inputs: ControlInput[] = [];
  private prev!: Frame;
  private next!: Frame;
  private time = 0;
  private slow = 0;
  private replays = 0;
  private replayCamera: ReplayCamera | null = null;
  private last = 0;
  private readonly loop = new FixedLoop();
  private readonly recorder = new Recorder();
  private readonly chase = new ChaseCamera();
  private readonly orbit = new OrbitCamera();
  /** The clock at the last frame, for the ticks of the last ten seconds. */
  private clock = 0;
  readonly input: Input;
  readonly sound: Sound;
  readonly world: World;
  private readonly hud: Hud;
  private readonly menu: Menu;

  constructor(canvas: HTMLCanvasElement, hud: HTMLElement, menu: HTMLElement, readonly settings: Settings) {
    this.world = new World(canvas, settings.quality);
    this.sound = new Sound(settings);
    this.hud = new Hud(hud);
    this.menu = new Menu(menu, settings, {
      play: () => this.start(),
      resume: () => this.resume(),
      restart: () => this.start(),
      quit: () => this.toMenu(),
      change: (s, key) => { saveSettings(s); this.world.setQuality(s.quality); this.sound.changed(key); },
      sound: (name) => this.sound.menu(name),
    });
    this.input = new Input({
      camera: () => { if (this.mode === 'match') this.chase.ballCam = !this.chase.ballCam; },
      pause: () => this.pause(),
      mute: () => this.toggleMute(),
      padPress: () => this.sound.unlock(),
      menu: (key: MenuKey) => this.menu.key(key),
      device: (d) => { this.hud.setDevice(d); this.menu.setDevice(d); },
      blur: () => this.pause(),
      skip: () => { if (this.playback) this.finishReplay(); },
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.menu.setDevice('keyboard');
    this.toMenu();
  }

  /** Bots play each other behind the menu. */
  private toMenu(): void {
    this.mode = 'menu';
    this.setup(createMatch({ teamSize: 2, seed: Math.floor(Math.random() * 1e9), duration: 3600 }), true);
    this.hud.show(false);
    this.menu.open('main');
  }

  private start(): void {
    const { mode, minutes } = this.settings;
    this.mode = 'match';
    this.setup(createMatch({
      teamSize: mode, duration: minutes * 60, replays: true, seed: Math.floor(Math.random() * 1e9),
    }), false);
    this.menu.close();
    this.hud.start(this.match, this.names, PLAYER);
    this.hud.show(true);
    this.remindSound();
    this.chase.ballCam = true;
    this.input.clear();
  }

  private setup(match: MatchState, allBots: boolean): void {
    this.match = match;
    const seats = match.cars.filter((c) => allBots || c.id !== PLAYER)
      .map((c) => ({ id: c.id, difficulty: allBots ? 'ace' as const : this.settings.difficulty }));
    this.bots = new Bots(seats, match.config.seed);
    const pool = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    this.names = match.cars.map((c) => (c.id === PLAYER && !allBots ? 'You' : pool[c.id]));
    this.inputs = match.cars.map(() => neutralInput());
    this.paused = false;
    this.playback = null;
    this.slow = 0;
    this.time = 0;
    // A pause before the first frame must not bring back a frame of the last match, with its other cars.
    this.lastFrame = this.lastPose = null;
    this.clock = match.clock;
    this.sound.cut();
    this.recorder.clear();
    this.loop.reset();
    this.world.setCars(match.cars.map((c) => c.team));
    this.prev = this.next = takeFrame(match, 0);
    this.chase.snap();
  }

  private pause(): void {
    if (this.mode !== 'match' || this.paused || this.match.phase === 'over') return;
    this.paused = true;
    this.menu.open('pause');
  }

  private resume(): void {
    this.paused = false;
    this.menu.close();
    this.input.clear();
  }

  private toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    saveSettings(this.settings);
    this.sound.changed('muted');
    if (this.mode === 'match') this.hud.note(this.settings.muted ? 'Sound off' : 'Sound on', null);
  }

  /** The browser is holding sound back, and a gamepad alone may not release it. */
  private get soundWaits(): boolean {
    return this.sound.blocked && this.input.padConnected && !this.settings.muted;
  }

  /** Starting a match from a gamepad closes the menu before its note can be read, so say it again. */
  private remindSound(): void {
    // Give the browser a moment, because sound that was just allowed takes a little time to start.
    setTimeout(() => {
      if (this.mode === 'match' && this.soundWaits) this.hud.note('Press a key or click to turn on sound', null);
    }, 600);
  }

  /** What the sound needs to know about the moment on screen. */
  private scene(frame: Frame, pose: CameraPose, rate: number, dt: number): Scene {
    const { phase } = this.match;
    return {
      frame, ear: pose, rate, dt, player: PLAYER,
      show: this.playback ? 'replay' : this.mode === 'menu' ? 'menu' : 'live',
      still: !this.playback && (phase === 'overtime' || phase === 'over'),
    };
  }

  /** Begin drawing frames. */
  run(): void {
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      const elapsed = this.last ? Math.min((now - this.last) / 1000, 0.1) : 0;
      this.last = now;
      this.update(elapsed);
    };
    requestAnimationFrame(frame);
  }

  private update(elapsed: number): void {
    this.input.poll(elapsed);
    this.menu.setSoundNote(this.settings.muted ? 'muted' : this.soundWaits ? 'blocked' : '');
    if (this.paused) {
      this.sound.pause();
      // Keep drawing the frozen moment, so that settings changes are visible at once.
      const { frame, pose } = this.view(1, 0);
      this.world.render(frame, 0, pose);
      return;
    }
    if (this.playback) { this.showReplay(elapsed); return; }

    // A moment of slow motion when a goal goes in.
    this.slow = Math.max(0, this.slow - elapsed);
    const rate = 1 - 0.72 * smoothstep(0, 0.5, this.slow);
    const dt = elapsed * rate;
    const events: SimEvent[] = [];
    const blend = this.loop.advance(dt, () => {
      this.bots.update(this.match, this.inputs);
      if (this.mode === 'match') this.inputs[PLAYER] = this.input.step();
      const ev = stepMatch(this.match, this.inputs);
      this.time += DT;
      this.prev = this.next;
      this.next = takeFrame(this.match, this.time);
      if (this.mode === 'match') this.recorder.record(this.time, ev, () => this.next);
      events.push(...ev);
    });
    for (const e of events) this.react(e, rate);
    if (this.playback) { this.showReplay(0); return; }

    const { frame, pose } = this.view(blend, dt);
    this.sound.update(this.scene(frame, pose, rate, elapsed));
    const { clock, phase, overtime } = this.match;
    if (this.mode === 'match' && phase === 'play' && !overtime && clockTicks(this.clock, clock)) this.sound.tick();
    this.clock = clock;
    const me = frame.cars[PLAYER];
    const inMatch = this.mode === 'match';
    const speed = inMatch ? smoothstep(17, 23, Math.hypot(me.vel.x, me.vel.y, me.vel.z)) : 0;
    this.world.render(frame, dt, pose, speed, inMatch && me.demolished ? 1 : 0);
    if (inMatch) this.hud.update(this.match, frame, PLAYER, (p) => this.world.project(p), this.chase.ballCam, elapsed);
  }

  private lastFrame: Frame | null = null;
  private lastPose: CameraPose | null = null;

  private view(blend: number, dt: number): { frame: Frame; pose: CameraPose } {
    if (this.paused && this.lastFrame && this.lastPose) {
      return { frame: this.lastFrame, pose: { ...this.lastPose, fov: this.settings.fov } };
    }
    const frame = blendFrames(this.prev, this.next, blend);
    const pose = this.mode === 'menu'
      ? this.orbit.update(frame, dt)
      : this.chase.update(frame, frame.cars[PLAYER], dt, this.settings);
    this.lastFrame = frame;
    this.lastPose = pose;
    return { frame, pose };
  }

  /** Show what just happened: effects, camera and messages. */
  private react(e: SimEvent, rate = 1): void {
    const { hud, match: m, names } = this;
    const { shake } = this.world.event(e, this.next);
    if (e.type === 'kickoff') { this.world.clearEffects(); this.chase.snap(); this.prev = this.next; }
    if (this.mode === 'menu') return;
    this.sound.event(e, this.scene(this.next, this.lastPose ?? NOWHERE, rate, 0));

    const me = this.next.cars[PLAYER].pos;
    const near = (p: { x: number; y: number; z: number }, reach: number) =>
      Math.max(0, 1 - Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) / reach);
    if (shake > 0 && 'pos' in e) this.chase.shake(shake * (e.type === 'goal' ? 0.35 + 0.65 * near(e.pos, 60) : near(e.pos, 16)));

    switch (e.type) {
      case 'count': hud.count(String(e.n)); break;
      case 'go': hud.count('GO'); break;
      case 'respawn': if (e.car === PLAYER) this.chase.snap(); break;
      case 'save': hud.note(`${names[e.car]}: save`, m.cars[e.car].team); break;
      case 'demo': {
        const by = m.cars[e.by].team;
        hud.note(`${names[e.by]} demolished ${e.car === PLAYER ? 'you' : names[e.car]}`, by);
        if (e.by === PLAYER) hud.call('Demolition', '', TEAM_CSS[by], 1.2);
        break;
      }
      case 'goal': {
        const { team, scorer, ownGoal, speed } = e.info;
        this.slow = 0.75;
        const who = ownGoal ? `Own goal by the ${other(team) === 0 ? 'blue' : 'orange'} team`
          : scorer === null ? '' : scorer === PLAYER ? 'You scored' : `${names[scorer]} scored`;
        hud.call('Goal', `${who}${who ? ', ' : ''}${Math.round(speed * 3.6)} km/h`, TEAM_CSS[team], 2.6);
        break;
      }
      case 'overtime': hud.call('Overtime', 'Next goal wins', '#ffd76a', 2.2); break;
      case 'replay': this.beginReplay(); break;
      case 'over':
        hud.show(false);
        this.menu.showResults(m, names, PLAYER);
        break;
    }
  }

  private beginReplay(): void {
    const clip = this.recorder.clip();
    if (clip.frames.length < 10) { this.finishReplay(); return; }
    const goal = this.match.lastGoal!;
    this.playback = new Playback(clip);
    this.replayCamera = new ReplayCamera(clip, goal.scorer, this.replays++);
    this.world.clearEffects();
    this.hud.hideCall();
    this.hud.replay(goal.ownGoal || goal.scorer === null ? 'Own goal' : goal.scorer === PLAYER ? 'Your goal' : `${this.names[goal.scorer]}'s goal`);
  }

  private showReplay(elapsed: number): void {
    const { frame, events, step } = this.playback!.advance(elapsed);
    const pose = this.replayCamera!.update(frame, elapsed);
    const scene = this.scene(frame, pose, this.playback!.speed, elapsed);
    for (const e of events) {
      if (e.type === 'kickoff') continue;
      this.world.event(e, frame);
      this.sound.event(e, scene);
    }
    this.sound.update(scene);
    this.lastFrame = frame;
    this.lastPose = pose;
    this.world.render(frame, step, pose);
    if (this.playback!.done) this.finishReplay();
  }

  private finishReplay(): void {
    this.playback = null;
    this.sound.cut();
    this.hud.replay(null);
    this.recorder.clear();
    this.input.clear();
    this.world.clearEffects();
    const events = endReplay(this.match);
    this.prev = this.next = takeFrame(this.match, this.time);
    this.loop.reset();
    for (const e of events) this.react(e);
  }
}
