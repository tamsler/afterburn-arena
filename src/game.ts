import { clockTicks } from './audio/mix';
import { Sound, type Scene } from './audio/sound';
import { loadBests, recordBest } from './bests';
import { Bots } from './bots/bots';
import { Bindings, CONTROLS_KEY } from './input/bindings';
import { Input, type MenuKey } from './input/input';
import { LanClient } from './lan/client';
import type { Choices } from './lan/messages';
import { FixedLoop, SlowMotion } from './loop';
import { FreePlay } from './practice/free';
import type { AnyEvent, Practice } from './practice/practice';
import { botLook, LOOK_KEYS, type Look } from './looks';
import type { PackId } from './practice/shots';
import { Training } from './practice/training';
import { ChaseCamera, OrbitCamera, ReplayCamera, type CameraPose } from './render/camera';
import { TEAM_CSS } from './render/palette';
import { Preview } from './render/preview';
import { World } from './render/world';
import { blendFrames, takeFrame, type Frame } from './replay/frame';
import { Playback, Recorder } from './replay/replay';
import { saveSettings, type Settings } from './settings';
import { DT } from './sim/constants';
import { smoothstep } from './sim/math';
import { LAN } from './version';
import { createCar } from './sim/car';
import { createMatch, endReplay, stepMatch } from './sim/match';
import { neutralInput, other, type ControlInput, type MatchState } from './sim/types';
import { Hud, type Kind } from './ui/hud';
import { Menu } from './ui/menu';

/** Stands in for the camera before the first frame of a match, when only sounds without a place can play. */
const NOWHERE: CameraPose = { pos: { x: 0, y: 5, z: 0 }, look: { x: 0, y: 5, z: 1 }, up: { x: 0, y: 1, z: 0 }, fov: 90 };
const BOT_NAMES = ['Rivet', 'Comet', 'Sprocket', 'Nova', 'Dynamo', 'Gasket', 'Pixel', 'Torque', 'Ember', 'Zigzag', 'Mango', 'Static'];

/** What a frame shows: how fast time runs, how much of it has passed, how far to blend, and what has happened. */
interface Moment { rate: number; dt: number; blend: number; events: AnyEvent[] }

export class Game {
  mode: 'menu' | 'match' | 'practice' = 'menu';
  /** Free play or training, when the mode is `practice`. */
  practice: Practice | null = null;
  private readonly bests = loadBests();
  match!: MatchState;
  paused = false;
  /** The player's car. */
  player = 0;
  /** The connection to a match between two people, which runs on a server. */
  lan: LanClient | null = null;
  /** The match from the server stood still when something last changed. */
  private stood = false;
  /** Which match from the server is shown, and the last number of its countdown after a pause. */
  private round = 0;
  /** The result of this round has been shown. */
  private concluded = false;
  private counted = 0;
  playback: Playback | null = null;
  private bots!: Bots;
  private names: string[] = [];
  private inputs: ControlInput[] = [];
  private prev!: Frame;
  private next!: Frame;
  private time = 0;
  private readonly slow = new SlowMotion();
  private replays = 0;
  /** Set while the player chooses the look of their car. The match behind the menu waits meanwhile. */
  private preview: Preview | null = null;
  private readonly model = createCar(0, 0);
  private replayCamera: ReplayCamera | null = null;
  private last = 0;
  private readonly loop = new FixedLoop();
  private readonly recorder = new Recorder();
  private readonly chase = new ChaseCamera();
  private readonly orbit = new OrbitCamera();
  /** The clock at the last frame, for the ticks of the last ten seconds. */
  private clock = 0;
  readonly bindings = Bindings.load();
  readonly input: Input;
  readonly sound: Sound;
  readonly world: World;
  private readonly hud: Hud;
  private readonly menu: Menu;

  constructor(canvas: HTMLCanvasElement, hud: HTMLElement, menu: HTMLElement, readonly settings: Settings) {
    this.world = new World(canvas, settings.quality, settings.arena, settings.size);
    this.sound = new Sound(settings);
    this.hud = new Hud(hud, this.bindings);
    this.menu = new Menu(menu, settings, this.bests, this.bindings, {
      play: () => this.start(),
      together: () => this.together(),
      free: () => this.startPractice('free'),
      train: (pack) => this.startPractice(pack),
      packs: () => { this.toMenu(); this.menu.open('training'); },
      resume: () => this.resume(),
      restart: () => { if (this.playing) this.lan!.say({ type: 'rematch', choices: this.choices }); else if (this.practice instanceof Training) this.startPractice(this.practice.pack.id); else this.start(); },
      quit: () => this.toMenu(),
      change: (s, key) => { saveSettings(s); this.world.setQuality(s.quality); this.world.setArena(s.arena); this.sound.changed(key); this.setFreeBoost(); this.changeLook(key); if (key === 'size' && this.mode === 'menu') this.startBackdrop(); },
      screen: (name) => { if (name === 'car') this.openPreview(); else this.closePreview(); },
      focus: (key) => this.preview?.focus(key),
      sound: (name) => this.sound.menu(name),
      capture: (c) => this.input.capture(c),
      release: () => this.input.cancel(),
    });
    this.input = new Input(this.bindings, {
      camera: () => { if (this.mode !== 'menu' && !this.paused && !this.menu.screen) this.chase.ballCam = !this.chase.ballCam; },
      pause: () => this.pause(),
      mute: () => this.toggleMute(),
      practice: (which) => this.practiceControl(which),
      padPress: () => this.sound.unlock(),
      menu: (key: MenuKey, repeat) => this.menu.key(key, repeat),
      device: (d) => { this.hud.setDevice(d); this.menu.setDevice(d); },
      blur: () => { if (this.playing) this.lan!.control(null); else this.pause(); },
      skip: () => { if (this.playback && !this.paused) this.finishReplay(); },
    });
    // Sent only to the other tabs of the game when one of them saves.
    window.addEventListener('storage', (e) => {
      if (e.key !== CONTROLS_KEY) return;
      this.bindings.adopt(e.newValue);
      this.menu.refresh();
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.menu.setDevice('keyboard');
    this.toMenu();
  }

  /** Bots play each other behind the menu. */
  private startBackdrop(): void {
    this.setup(createMatch({ teamSize: 2, seed: Math.floor(Math.random() * 1e9), duration: 3600, size: this.settings.size }), true);
  }

  /** In a match between two people. */
  private get playing(): boolean { return !!this.lan && this.mode === 'match'; }

  /** What the player brings to a match between two people. */
  private get choices(): Choices {
    const { minutes, size } = this.settings;
    return { look: this.look, minutes, size };
  }

  /** Join the match on the server that this page came from. The bots play on behind the menu until it begins. */
  private together(): void {
    // Keeps everything behind this out of the public build.
    if (!LAN) return;
    if (this.lan) this.toMenu();
    this.lan = new LanClient(this.choices, () => this.lanChanged());
    this.lanChanged();
  }

  /** Something other than the match itself has changed: who is there, who has paused, who wants a rematch. */
  private lanChanged(): void {
    if (!LAN) return;
    const { lan, stood } = this;
    if (!lan) return;
    const { state, addresses, again, seat } = lan;
    this.stood = state !== 'playing';
    if (state === 'lost' || state === 'full' || state === 'outdated' || state === 'connecting') { this.menu.showLan(state, addresses, this.playing); return; }
    if (!this.playing) {
      if (state === 'waiting') this.menu.showLan(state, addresses, false); else this.begin();
      return;
    }
    const mine = again[seat];
    const theirs = again[other(seat)];
    this.menu.setRematch(state === 'waiting' ? 'Opponent has left' : mine ? 'Waiting for opponent' : theirs ? 'Opponent is ready' : '');
    // A result stays on screen, whoever leaves. This page may not have drawn the end of the match yet.
    if (lan.timeline.newest.match.phase === 'over') return;
    if (state === 'waiting') this.menu.showLan(state, addresses, true);
    else if (state === 'paused') this.showPause();
    else if (stood) { this.menu.close(); this.input.clear(); }
  }

  /** The menu of a pause that the server knows of. Whoever paused has it open already. */
  private showPause(): void {
    if (!LAN) return;
    if (this.menu.screen && this.menu.screen !== 'lan') return;
    this.menu.pausedBy = this.lan!.paused === this.player ? '' : 'Your opponent';
    this.menu.open('pause', this.menu.pausedBy !== '');
  }

  /** Show a match from the server, from its kickoff or from wherever it is. */
  private begin(): void {
    if (!LAN) return;
    const lan = this.lan!;
    const { match, round } = lan.timeline.newest;
    this.mode = 'match';
    this.practice = null;
    this.round = round;
    this.concluded = false;
    this.counted = 0;
    this.setup(match, false, lan.seat);
    this.enter('match');
    this.menu.kind = 'lan';
    this.menu.orange = lan.seat === 1;
    if (match.phase === 'over') this.showResults();
    // This page may have been hidden while someone paused or left.
    else if (lan.state !== 'playing') this.lanChanged();
  }

  private showResults(): void {
    this.concluded = true;
    this.hud.show(false);
    this.menu.showResults(this.match, this.names, this.player);
    // Who wants a rematch may have been known before.
    if (this.playing) this.lanChanged();
  }

  private toMenu(): void {
    this.lan?.close();
    this.lan = null;
    this.counted = 0;
    this.menu.orange = false;
    this.menu.pausedBy = '';
    this.mode = 'menu';
    this.practice = null;
    this.startBackdrop();
    this.hud.show(false);
    this.menu.open('main');
  }

  private start(): void {
    const { mode, minutes, size } = this.settings;
    this.mode = 'match';
    this.practice = null;
    this.setup(createMatch({
      teamSize: mode, duration: minutes * 60, size, replays: true, seed: Math.floor(Math.random() * 1e9),
    }), false);
    this.enter('match');
  }

  private startPractice(what: 'free' | PackId): void {
    this.mode = 'practice';
    this.practice = what === 'free' ? new FreePlay(true, this.settings.size) : new Training(what);
    this.setFreeBoost();
    this.setup(this.practice.match, false);
    this.enter(what === 'free' ? 'free' : 'training');
  }

  private setFreeBoost(): void {
    if (this.practice instanceof FreePlay) this.practice.setUnlimited(this.settings.freeBoost === 'unlimited');
  }

  /** Hand the screen and the controls over to the player. */
  private enter(kind: Kind): void {
    this.menu.kind = kind;
    this.menu.close();
    this.hud.start(this.match, this.names, this.player, kind);
    this.hud.show(true);
    this.remindSound();
    this.chase.ballCam = true;
    this.input.clear();
  }

  private setup(match: MatchState, allBots: boolean, player = 0): void {
    const { lan } = this;
    const people = LAN && !!lan && !allBots;
    this.match = match;
    this.player = player;
    const seats = match.cars.filter((c) => allBots || (!people && c.id !== player))
      .map((c) => ({ id: c.id, difficulty: allBots ? 'ace' as const : this.settings.difficulty }));
    this.bots = new Bots(seats, match.config.seed);
    const pool = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    this.names = match.cars.map((c) => (c.id === player && !allBots ? 'You' : people ? 'Opponent' : pool[c.id]));
    this.inputs = match.cars.map(() => neutralInput());
    this.paused = false;
    this.playback = null;
    this.slow.stop();
    this.time = 0;
    // A pause before the first frame must not bring back a frame of the last match, with its other cars.
    this.lastFrame = this.lastPose = null;
    this.clock = match.clock;
    this.sound.cut();
    this.recorder.clear();
    this.loop.reset();
    this.world.setSize(match.config.size);
    this.world.setCars(match.cars.map((c) => ({ team: c.team, look: people ? lan.looks[c.team] : c.id === player && !allBots ? this.look : botLook(c.id, c.team) })));
    this.prev = this.next = takeFrame(match, 0);
    this.chase.snap();
  }

  /** What the player has chosen for their own car. */
  private get look(): Look {
    const { body, paint, accent, trail, blast } = this.settings;
    return { body, paint, accent, trail, blast };
  }

  private openPreview(): void {
    if (this.preview) return;
    this.preview = new Preview();
    this.world.setLook(this.player, this.look);
  }

  /** Give the car back to the bots, and carry on with their match where it stopped. */
  private closePreview(): void {
    if (!this.preview) return;
    this.preview = null;
    this.world.clearEffects();
    this.world.calm();
    this.world.setLook(this.player, botLook(this.player, this.match.cars[this.player].team));
    this.prev = this.next = takeFrame(this.match, this.time);
    this.loop.reset();
  }

  private changeLook(key: keyof Settings): void {
    const part = LOOK_KEYS.find((k) => k === key);
    if (!this.preview || !part) return;
    this.world.setLook(this.player, this.look);
    this.preview.changed(part);
  }

  private showPreview(elapsed: number): void {
    // Effects expect that time never goes back, so it is the match's own time that runs on.
    this.time += elapsed;
    const { frame, pose, cut, goal } = this.preview!.update(elapsed, this.time, this.model, this.next);
    if (cut) { this.world.clearEffects(); this.world.calm(); }
    if (goal) this.world.event(goal, frame);
    this.world.render(frame, elapsed, { ...pose, shift: this.menu.free });
    this.sound.update(this.scene(frame, pose, 1, elapsed));
  }

  private pause(): void {
    // A result on screen is a menu already.
    if (this.mode === 'menu' || this.paused || this.menu.screen) return;
    if (this.lan) {
      this.menu.pausedBy = '';
      this.menu.open('pause');
      this.lan.say({ type: 'pause' });
      return;
    }
    this.paused = true;
    this.fovAtPause = this.settings.fov;
    this.menu.open('pause');
  }

  private resume(): void {
    if (this.playing) this.lan!.say({ type: 'resume' });
    this.paused = false;
    this.menu.close();
    this.input.clear();
  }

  private toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    saveSettings(this.settings);
    this.sound.changed('muted');
    if (this.mode !== 'menu') this.hud.note(this.settings.muted ? 'Sound off' : 'Sound on', null);
  }

  private practiceControl(which: 'primary' | 'secondary'): void {
    if (!this.practice || this.paused || this.menu.screen) return;
    const events = this.practice[which]();
    this.next = takeFrame(this.match, this.time);
    for (const e of events) this.react(e);
  }

  /** The browser is holding sound back, and a gamepad alone may not release it. */
  private get soundWaits(): boolean {
    return this.sound.blocked && this.input.padConnected && !this.settings.muted;
  }

  /** Starting a match from a gamepad closes the menu before its note can be read, so say it again. */
  private remindSound(): void {
    // Give the browser a moment, because sound that was just allowed takes a little time to start.
    setTimeout(() => {
      if (this.mode !== 'menu' && this.soundWaits) this.hud.note('Press a key or click to turn on sound', null);
    }, 600);
  }

  /** What the sound needs to know about the moment on screen. */
  private scene(frame: Frame, pose: CameraPose, rate: number, dt: number): Scene {
    const { phase } = this.match;
    return {
      frame, ear: pose, rate, dt, player: this.player, soil: this.world.soil,
      show: this.playback ? 'replay' : this.mode === 'menu' ? 'menu' : 'live',
      still: !this.playback && (phase === 'overtime' || phase === 'over' || this.menu.screen === 'pack'),
      practice: this.practice !== null,
      arena: this.settings.arena,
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
    if (this.preview) { this.showPreview(elapsed); return; }

    this.lan?.advance(elapsed);
    const { rate, dt, blend, events } = this.playing ? this.follow(elapsed) : this.simulate(elapsed);
    for (const e of events) this.react(e, rate);
    if (this.playback) { this.showReplay(0); return; }
    if (this.mode === 'menu' && this.match.phase === 'over') { this.startBackdrop(); return; }

    const { frame, pose } = this.view(blend, dt);
    if (rate > 0) this.sound.update(this.scene(frame, pose, rate, elapsed));
    // The countdown after a pause is heard, while everything else stands still.
    else if (this.counted) this.sound.update({ ...this.scene(frame, pose, 1, 0), still: true });
    else this.sound.pause();
    const { clock, phase, overtime } = this.match;
    if (this.mode === 'match' && phase === 'play' && !overtime && clockTicks(this.clock, clock)) this.sound.tick();
    this.clock = clock;
    const me = frame.cars[this.player];
    const inMatch = this.mode !== 'menu';
    const speed = inMatch ? smoothstep(17, 23, Math.hypot(me.vel.x, me.vel.y, me.vel.z)) : 0;
    this.world.render(frame, dt, pose, speed, inMatch && me.demolished ? 1 : 0);
    if (inMatch) this.hud.update(this.match, frame, this.player, (p) => this.world.project(p), this.chase.ballCam, elapsed);
    if (this.practice instanceof Training) this.hud.drill(this.practice);
  }

  /** Run the match in this page. */
  private simulate(elapsed: number): Moment {
    const rate = this.slow.advance(elapsed);
    const dt = elapsed * rate;
    const events: AnyEvent[] = [];
    const blend = this.loop.advance(dt, () => {
      this.bots.update(this.match, this.inputs);
      if (this.mode !== 'menu') this.inputs[this.player] = this.input.step();
      this.time += DT;
      if (this.practice) {
        const ev = this.practice.step(this.inputs[this.player]);
        this.prev = this.next;
        this.next = takeFrame(this.match, this.time);
        // Whatever was moved by hand must not be drawn on its way there.
        if (ev.some((e) => e.type === 'reset' || e.type === 'ball')) this.prev = this.next;
        events.push(...ev);
        return;
      }
      const ev = stepMatch(this.match, this.inputs);
      this.prev = this.next;
      this.next = takeFrame(this.match, this.time);
      if (this.mode === 'match') this.recorder.record(this.time, ev, () => this.next);
      events.push(...ev);
    });
    return { rate, dt, blend, events };
  }

  /** Follow a match that runs on the server. */
  private follow(elapsed: number): Moment {
    if (!LAN) return this.simulate(elapsed);
    const lan = this.lan!;
    if (lan.timeline.newest.round !== this.round) this.begin();
    // Keys belong to a menu while one is open, and to another window while that is in front.
    lan.control(this.menu.screen || !document.hasFocus() ? null : this.input.now());
    const { prev, next, blend, match, events, jumped, rate: speed } = lan.timeline.advance(performance.now() / 1000);
    const { rate: now, count } = lan.timeline.newest;
    this.match = match;
    this.prev = prev;
    this.next = next;
    this.time = next.time;
    // Someone else may have taken the seat of the other player.
    lan.looks.forEach((look, i) => this.world.setLook(i, look));
    if (jumped) { this.world.clearEffects(); this.chase.snap(); this.sound.cut(); this.hud.hideCall(); }
    const shown: AnyEvent[] = events.map((e) => e.event);
    if (count !== this.counted) {
      if (count) shown.push({ type: 'count', n: count });
      else if (now > 0) shown.push({ type: 'go' });
      this.counted = count;
    }
    // The end itself may have been missed while the page was hidden.
    if (match.phase === 'over' && speed === 0 && !this.concluded && !shown.some((e) => e.type === 'over')) this.showResults();
    // Behind the result the show goes on, though nothing more comes from the server.
    const rate = match.phase === 'over' ? 1 : lan.state === 'lost' ? 0 : speed;
    return { rate, dt: elapsed * rate, blend, events: shown };
  }

  private lastFrame: Frame | null = null;
  private lastPose: CameraPose | null = null;
  private fovAtPause = 0;

  private view(blend: number, dt: number): { frame: Frame; pose: CameraPose } {
    if (this.paused && this.lastFrame && this.lastPose) {
      // Show a new field of view at once, on top of what speed adds to it. A replay has its own.
      const wider = this.playback ? 0 : this.settings.fov - this.fovAtPause;
      return { frame: this.lastFrame, pose: { ...this.lastPose, fov: this.lastPose.fov + wider } };
    }
    const frame = blendFrames(this.prev, this.next, blend);
    const pose = this.mode === 'menu'
      ? this.orbit.update(frame, dt)
      : this.chase.update(frame, frame.cars[this.player], dt, this.settings);
    this.lastFrame = frame;
    this.lastPose = pose;
    return { frame, pose };
  }

  /** Show what just happened: effects, camera and messages. */
  private react(e: AnyEvent, rate = 1): void {
    const { hud, match: m, names } = this;
    switch (e.type) {
      case 'reset':
        this.world.clearEffects();
        this.chase.snap();
        this.sound.cut();
        hud.hideCall();
        this.prev = this.next;
        this.slow.stop();
        return;
      case 'ball': this.world.clearBallTrail(); this.prev = this.next; return;
      case 'made': case 'missed': this.showTry(e); return;
      case 'finished': this.finishPack(); return;
    }
    // In free play the player means to score at both ends, though one of them counts as an own goal.
    const { shake, soil } = this.world.event(e, this.next, this.practice instanceof FreePlay ? this.player : undefined);
    if (e.type === 'kickoff') { this.world.clearEffects(); this.chase.snap(); this.prev = this.next; }
    if (this.mode === 'menu') return;
    this.sound.event(e, this.scene(this.next, this.lastPose ?? NOWHERE, rate, 0), soil);

    const me = this.next.cars[this.player].pos;
    const near = (p: { x: number; y: number; z: number }, reach: number) =>
      Math.max(0, 1 - Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) / reach);
    if (shake > 0 && 'pos' in e) this.chase.shake(shake * (e.type === 'goal' ? 0.35 + 0.65 * near(e.pos, 60) : near(e.pos, 16)));

    switch (e.type) {
      case 'count': hud.count(String(e.n)); break;
      case 'go': hud.count('GO'); break;
      case 'respawn': if (e.car === this.player) this.chase.snap(); break;
      case 'save': if (!this.practice) hud.note(`${names[e.car]}: save`, m.cars[e.car].team); break;
      case 'demo': {
        const by = m.cars[e.by].team;
        hud.note(`${names[e.by]} demolished ${e.car === this.player ? 'you' : names[e.car]}`, by);
        if (e.by === this.player) hud.call('Demolition', '', TEAM_CSS[by], 1.2);
        break;
      }
      case 'goal': {
        const { team, scorer, ownGoal, speed } = e.info;
        this.slow.start();
        if (this.practice) {
          // In training the result of the try says it all.
          if (this.practice instanceof FreePlay) hud.call('Goal', `${Math.round(speed * 3.6)} km/h`, TEAM_CSS[team], 1.6);
          break;
        }
        const who = ownGoal ? `Own goal by the ${other(team) === 0 ? 'blue' : 'orange'} team`
          : scorer === null ? '' : scorer === this.player ? 'You scored' : `${names[scorer]} scored`;
        hud.call('Goal', `${who}${who ? ', ' : ''}${Math.round(speed * 3.6)} km/h`, TEAM_CSS[team], 2.6);
        break;
      }
      case 'overtime': hud.call('Overtime', 'Next goal wins', '#ffd76a', 2.2); break;
      case 'replay': this.beginReplay(); break;
      case 'over':
        this.showResults();
        break;
    }
  }

  private showTry(e: { type: 'made'; first: boolean } | { type: 'missed' }): void {
    const { kind } = (this.practice as Training).pack;
    this.sound.result(e.type === 'made');
    if (e.type === 'missed') this.hud.call('Missed', 'Try again', '#8fa3cc', 1.2);
    else this.hud.call(kind === 'save' ? 'Saved' : 'Goal', e.first ? 'On the first try' : '', TEAM_CSS[0], 1.2);
  }

  private finishPack(): void {
    const t = this.practice as Training;
    this.hud.show(false);
    this.menu.showPack(t, recordBest(this.bests, t.pack.id, t.score));
  }

  private beginReplay(): void {
    const clip = this.recorder.clip();
    if (clip.frames.length < 10) { this.finishReplay(); return; }
    const goal = this.match.lastGoal!;
    this.playback = new Playback(clip);
    this.replayCamera = new ReplayCamera(clip, goal.scorer, this.replays++);
    this.world.clearEffects();
    this.hud.hideCall();
    this.hud.replay(goal.ownGoal || goal.scorer === null ? 'Own goal' : goal.scorer === this.player ? 'Your goal' : `${this.names[goal.scorer]}'s goal`);
  }

  private showReplay(elapsed: number): void {
    const { frame, events, step } = this.playback!.advance(elapsed);
    this.hud.skipHint();
    const pose = this.replayCamera!.update(frame, elapsed);
    const scene = this.scene(frame, pose, this.playback!.speed, elapsed);
    for (const e of events) {
      if (e.type === 'kickoff') continue;
      const { soil } = this.world.event(e, frame);
      this.sound.event(e, scene, soil);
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
