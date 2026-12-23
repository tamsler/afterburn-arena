import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { Vec3 } from '../sim/math';
import type { SizeId } from '../sim/sizes';
import type { SimEvent, Team } from '../sim/types';
import type { Frame } from '../replay/frame';
import type { Quality } from '../settings';
import { sameLook, type Look } from '../looks';
import type { Soil } from '../turf';
import { ArenaView } from './arena';
import { BallView } from './ball';
import type { CameraPose } from './camera';
import { CarView } from './car';
import { Effects, type EffectResult } from './effects';
import { TEAM_COLOR } from './palette';
import { applyTheme, THEMES, type Theme } from './theme';
import type { ArenaId } from '../arenas';

const QUALITY = {
  low: { pixels: 1, samples: 0, crowd: 1400, particles: 3000, bloom: 0.5, ground: { marks: 1500, dust: 200, clods: 250, rate: 0.35 } },
  medium: { pixels: 1.25, samples: 2, crowd: 4000, particles: 7000, bloom: 0.75, ground: { marks: 4000, dust: 500, clods: 800, rate: 0.7 } },
  high: { pixels: 1.75, samples: 4, crowd: 8000, particles: 12000, bloom: 1, ground: { marks: 8000, dust: 900, clods: 1600, rate: 1 } },
} as const;

/** Color fringing, speed blur, vignette and the flash after a goal. Runs before tone mapping. */
const LENS = {
  uniforms: {
    tDiffuse: { value: null },
    uPulse: { value: 0 },
    uSpeed: { value: 0 },
    uFlash: { value: new THREE.Color(0, 0, 0) },
    uGrey: { value: 0 },
    uVignette: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uPulse; uniform float uSpeed; uniform vec3 uFlash; uniform float uGrey; uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec2 d = vUv - 0.5;
      float r2 = dot(d, d);
      float fringe = (0.0025 + uPulse * 0.022) * r2 * 4.0;
      float blur = (uSpeed * 0.030 + uPulse * 0.05) * r2 * 4.0;
      vec3 c = vec3(0.0);
      const int N = 5;
      for (int i = 0; i < N; i++) {
        float t = float(i) / float(N - 1);
        vec2 p = vUv - d * blur * t;
        c.r += texture2D(tDiffuse, p + d * fringe).r;
        c.g += texture2D(tDiffuse, p).g;
        c.b += texture2D(tDiffuse, p - d * fringe).b;
      }
      c /= float(N);
      c *= 1.0 - smoothstep(0.18, 0.62, r2) * uVignette;
      c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))), uGrey * 0.55);
      c += uFlash * (0.35 + r2);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** A place in the match: its team and what its car looks like. */
export interface Seat { team: Team; look: Look }

export class World {
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.08, 900);
  private readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private readonly arena: ArenaView;
  private readonly ball = new BallView();
  cars: CarView[] = [];
  private effects: Effects | null = null;
  private composer!: EffectComposer;
  private bloom!: UnrealBloomPass;
  private lens!: ShaderPass;
  private seats: Seat[] = [];
  /** Shared with the effects, which read it whenever a car boosts or scores. */
  private looks: Look[] = [];
  private pulse = 0;
  private readonly flash = new THREE.Color(0, 0, 0);
  private theme: Theme;
  /** What paint reflects in each arena. All are made at the start, because making one takes a moment. */
  private readonly rooms: Record<ArenaId, THREE.Texture>;
  private readonly hemisphere = new THREE.HemisphereLight();
  private readonly lamps = [[-30, -40], [30, 40]].map(([x, z]) => {
    const l = new THREE.DirectionalLight();
    l.position.set(x, 40, z);
    return l;
  });

  constructor(canvas: HTMLCanvasElement, private quality: Quality, arena: ArenaId, size: SizeId) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene.background = new THREE.Color(0x02030a);
    this.rooms = this.reflections();
    this.scene.add(this.hemisphere, ...this.lamps);
    this.theme = this.light(arena);
    this.arena = new ArenaView({ crowd: QUALITY[quality].crowd, size });
    this.arena.goals.show(arena);
    this.scene.add(this.arena.group, this.ball.group);
    this.buildComposer();
    window.addEventListener('resize', () => this.resize());
    this.watchDisplay();
  }

  /** A display with other pixels does not have to change the size of the window. */
  private watchDisplay(): void {
    window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`)
      .addEventListener('change', () => { this.resize(); this.watchDisplay(); }, { once: true });
  }

  /** Give shaders, lights and reflections the look of an arena. */
  private light(id: ArenaId): Theme {
    const t = applyTheme(id);
    this.renderer.toneMappingExposure = t.exposure;
    this.scene.environment = this.rooms[id];
    this.scene.environmentIntensity = t.reflect;
    this.hemisphere.color.set(t.hemisphere.sky);
    this.hemisphere.groundColor.set(t.hemisphere.ground);
    this.hemisphere.intensity = t.hemisphere.power;
    this.lamps.forEach((l, i) => { l.color.set(t.lights[i]); l.intensity = t.lightPower; });
    return t;
  }

  /** Show another arena. Only numbers change, so this can be done at any time, also in a paused match. */
  setArena(id: ArenaId): void {
    if (THEMES[id] === this.theme) return;
    this.theme = this.light(id);
    this.bloom.threshold = this.theme.bloomFrom;
    this.lens.uniforms.uVignette.value = this.theme.vignette;
    // A show that is under way ends, since the other goal has another one.
    this.arena.goals.calm();
    this.arena.goals.show(id);
    this.effects?.sweep();
  }

  /** Show an arena of another size, before a match in it starts. */
  setSize(size: SizeId): void { this.arena.setSize(size); }

  /** A small lit room, blurred into an environment map, gives paint and glass something to reflect. */
  private reflections(): Record<ArenaId, THREE.Texture> {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const maps = Object.fromEntries(Object.entries(THEMES).map(([id, t]) => [id, pmrem.fromScene(this.room(t), 0.03).texture]));
    pmrem.dispose();
    return maps as unknown as Record<ArenaId, THREE.Texture>;
  }

  private room({ room: { walls, floor, lamps } }: Theme): THREE.Scene {
    const room = new THREE.Scene();
    room.background = new THREE.Color(...walls);
    const panel = (color: THREE.Color, w: number, h: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      room.add(m);
    };
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const team = TEAM_COLOR[Math.cos(a) < 0 ? 0 : 1];
      panel(new THREE.Color(4, 4.4, 5).multiplyScalar(lamps), 2.2, 0.5, Math.sin(a) * 9, 6.5, Math.cos(a) * 9);
      panel(team.clone().multiplyScalar(2.6), 3.2, 0.35, Math.sin(a) * 10, 1.6, Math.cos(a) * 10);
    }
    panel(new THREE.Color(1.6, 1.8, 2.4), 7, 7, 0, 10, 0);
    if (floor) panel(new THREE.Color(...floor), 60, 60, 0, -3, 0);
    return room;
  }

  private buildComposer(): void {
    const q = QUALITY[this.quality];
    for (const p of this.composer?.passes ?? []) p.dispose();
    this.composer?.dispose();
    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.samples });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), this.theme.bloom, 0.55, this.theme.bloomFrom);
    this.composer.addPass(this.bloom);
    this.lens = new ShaderPass(LENS);
    this.lens.uniforms.uVignette.value = this.theme.vignette;
    this.composer.addPass(this.lens);
    this.composer.addPass(new OutputPass());
    this.resize();
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    // Zooming the page or moving it to another display changes this.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY[this.quality].pixels));
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    const k = QUALITY[this.quality].bloom * this.renderer.getPixelRatio();
    this.bloom.setSize(w * k, h * k);
    this.camera.aspect = w / h;
  }

  setQuality(quality: Quality): void {
    if (quality === this.quality) return;
    this.quality = quality;
    this.arena.setCrowd(QUALITY[quality].crowd);
    this.buildComposer();
    const before = this.effects;
    if (this.seats.length) this.buildCars(this.seats);
    if (before) this.effects?.keepFloor(before);
  }

  /** Show a car for each seat. A rematch keeps the cars it has, so that nothing is rebuilt at kickoff. */
  setCars(seats: Seat[]): void {
    const teams = (list: Seat[]) => list.map((s) => s.team).join();
    if (!this.effects || teams(seats) !== teams(this.seats)) { this.buildCars(seats); return; }
    this.clearEffects();
    this.effects.cleanFloor();
    seats.forEach((s, i) => this.setLook(i, s.look));
  }

  /** Change the look of one car. The others are left alone, so that this is instant. */
  setLook(i: number, look: Look): void {
    const { team, look: old } = this.seats[i];
    if (sameLook(look, old)) return;
    this.seats[i] = { team, look };
    this.looks[i] = look;
    if (look.body === old.body && look.paint === old.paint && look.accent === old.accent) return;
    const car = new CarView(team, look);
    const before = this.cars[i];
    this.cars[i] = car;
    this.scene.add(car.group);
    this.scene.remove(before.group);
    before.dispose();
  }

  private buildCars(seats: Seat[]): void {
    for (const c of this.cars) { this.scene.remove(c.group); c.dispose(); }
    if (this.effects) { this.scene.remove(this.effects.group); this.effects.dispose(); }
    this.seats = [...seats];
    this.looks = seats.map((s) => s.look);
    this.cars = seats.map((s) => new CarView(s.team, s.look));
    for (const c of this.cars) this.scene.add(c.group);
    this.effects = new Effects(this.cars, seats.map((s) => s.team), this.looks, this.arena, QUALITY[this.quality].particles, QUALITY[this.quality].ground);
    this.scene.add(this.effects.group);
  }

  /** `celebrant` is the car whose explosion a goal sets off, where that is not simply the scorer. */
  event(e: SimEvent, frame: Frame, celebrant?: number): EffectResult {
    const r = this.effects!.event(e, frame, celebrant);
    this.pulse = Math.max(this.pulse, r.pulse);
    if (r.flash) this.flash.copy(r.flash).multiplyScalar(0.09);
    return r;
  }

  /** What each car did to the turf in the last frame drawn. */
  get soil(): readonly Soil[] { return this.effects?.soil ?? []; }

  clearBallTrail(): void { this.effects?.clearBall(); }

  /** Take back a goal that was only a preview: the celebration, and what it did to the floor. */
  calm(): void { this.arena.calm(); this.effects?.cleanFloor(); }

  clearEffects(): void { this.effects?.clear(); this.arena.goals.calm(); this.pulse = 0; this.flash.setRGB(0, 0, 0); }

  /**
   * Draw one frame. `dt` is game time, which stops when paused and slows in replays.
   * `speed` from 0 to 1 blurs the edges of the view, and `grey` drains its color.
   */
  render(frame: Frame, dt: number, pose: CameraPose, speed = 0, grey = 0): void {
    this.camera.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
    this.camera.up.set(pose.up.x, pose.up.y, pose.up.z);
    this.camera.lookAt(pose.look.x, pose.look.y, pose.look.z);
    const half = Math.tan((pose.fov * Math.PI) / 360);
    this.camera.fov = THREE.MathUtils.clamp((Math.atan(half / Math.max(this.camera.aspect, 1)) * 360) / Math.PI, 20, 110);
    const { innerWidth: w, innerHeight: h } = window;
    if (pose.shift) this.camera.setViewOffset(w, h, (-pose.shift * w) / 2, 0, w, h);
    else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();

    frame.cars.forEach((c, i) => { this.cars[i].update(c, dt, frame.time); this.cars[i].group.updateMatrixWorld(true); });
    this.ball.update(frame, dt);
    this.effects!.update(frame, dt, this.camera.position, this.ball.color);
    this.arena.update(frame, dt);

    this.pulse *= Math.exp(-dt * 3.2);
    this.flash.multiplyScalar(Math.exp(-dt * 5));
    const u = this.lens.uniforms;
    u.uPulse.value = this.pulse;
    // An explosion is bright enough by itself. With full bloom, one close to the camera whites out the view.
    this.bloom.strength = this.theme.bloom * (1 - 0.8 * Math.min(1, this.pulse));
    u.uSpeed.value += (speed - u.uSpeed.value) * (1 - Math.exp(-dt * 6));
    u.uGrey.value += (grey - u.uGrey.value) * (1 - Math.exp(-dt * 6));
    u.uFlash.value.copy(this.flash);
    this.composer.render(dt);
  }

  /** Where a point appears on screen, in CSS pixels. `front` is false if it is behind the camera. */
  project(p: Vec3): { x: number; y: number; front: boolean; distance: number } {
    const v = new THREE.Vector3(p.x, p.y, p.z);
    const distance = v.distanceTo(this.camera.position);
    const front = v.clone().applyMatrix4(this.camera.matrixWorldInverse).z < 0;
    v.project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (0.5 - v.y * 0.5) * window.innerHeight, front, distance };
  }
}
