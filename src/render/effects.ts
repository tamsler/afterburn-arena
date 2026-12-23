import * as THREE from 'three';
import { SUPERSONIC } from '../sim/constants';
import type { Vec3 } from '../sim/math';
import type { SimEvent } from '../sim/types';
import type { CarFrame, Frame } from '../replay/frame';
import { ORIGINAL, type Look } from '../looks';
import type { ArenaView } from './arena';
import { MAX_GLOWS } from './arena';
import { EXPLODE, type BlastKit, type BurstOptions } from './blasts';
import type { CarView } from './car';
import { onTurf, FLOOR, type Soil } from '../turf';
import { flameOnFloor, Ground, type GroundLimits } from './ground';
import { GLOW, GLOWING, theme } from './theme';
import { TEAM_COLOR, WHITE } from './palette';
import { Particles, Ribbon } from './particles';

const rand = (lo = 0, hi = 1) => lo + Math.random() * (hi - lo);
const EMBER = new THREE.Color(1.8, 0.75, 0.2);

/** A ring or sphere that expands and fades. */
type WaveKind = 'ring' | 'sphere';
interface Wave { kind: WaveKind; mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; born: number; life: number; size: number; vel: Vec3 | null }
interface Chunk { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3; born: number; size: number; color: THREE.Color }
interface Flash { pos: THREE.Vector3; color: THREE.Color; born: number; life: number; radius: number }

/** `soil` is how much of it an explosion throws up, from 0 to 1. */
export interface EffectResult { shake: number; pulse: number; flash: THREE.Color | null; soil: number }

const MAX_CHUNKS = 90;

/**
 * Effects are born at the newest simulation step, while the picture is blended from the last two and so is
 * slightly older. Within this many seconds a birth in the future is normal. Beyond it, time was turned back.
 */
const AHEAD = 0.1;

/** Meters the car travels while the ribbons of the helix trail wind once around each other. */
const HELIX_PITCH = 3;
/** Seconds between the rings of the pulse trail. */
const PULSE = 0.085;

const SNOW = new THREE.Color(0.75, 0.85, 1);

/** Turns frames and events into particles, trails and explosions. It knows nothing about the match. */
export class Effects {
  readonly group = new THREE.Group();
  private readonly particles: Particles;
  private readonly ground: Ground;
  private readonly boostTrails: Ribbon[][];
  private readonly wheelTrails: Ribbon[][];
  private readonly ballTrail = new Ribbon(new THREE.Color(1, 1, 1), 0.45);
  private readonly ballColor = new THREE.Color();
  private readonly waves: Wave[] = [];
  private readonly spareWaves: Record<WaveKind, Wave['mesh'][]> = { ring: [], sphere: [] };
  private readonly chunks: Chunk[] = [];
  private readonly chunkMesh: THREE.InstancedMesh;
  private readonly flashes: Flash[] = [];
  private readonly light = new THREE.PointLight(0xffffff, 0, 45, 1.6);
  /** What an explosion or the show of a goal still has to come. Only the show belongs to the arena. */
  private readonly later: { at: number; stage: () => void; show?: boolean }[] = [];
  private now = 0;
  /** For each car, where its helix trail has got to and when its next pulse ring is due. */
  private readonly helix: { angle: number; last: THREE.Vector3 | null }[];
  private readonly nextRing: number[];
  /** How much soil the explosion being set off throws up. */
  private thrown = 0;
  private readonly kit: BlastKit = {
    field: () => this.arena.field,
    scorch: (pos, radius) => { this.thrown = Math.max(this.thrown, this.ground.explode(pos, radius, this.now)); },
    burst: (...a) => this.burst(...a),
    wave: (kind, pos, normal, color, size, life, power) => this.wave(kind, pos, normal, color, size, life, power, this.now),
    flash: (pos, color, life, radius) => this.flash(pos, color, life, radius, this.now),
    emit: (p, v, o) => this.particles.emit(p.x, p.y, p.z, v.x, v.y, v.z, o),
    later: (delay, stage) => { this.later.push({ at: this.now + delay, stage }); },
  };
  private warm = 0;
  private carry = 0;
  private wasSupersonic: boolean[];
  private confettiUntil = -1;
  private confettiColor = WHITE;

  constructor(private readonly cars: CarView[], teams: (0 | 1)[], private readonly looks: Look[], private readonly arena: ArenaView, capacity: number, ground: GroundLimits) {
    this.ground = new Ground(arena, ground);
    this.particles = new Particles(capacity);
    this.boostTrails = teams.map((t) => [0, 1].map(() => new Ribbon(TEAM_COLOR[t], 0.42)));
    this.wheelTrails = teams.map((t) => [0, 1].map(() => new Ribbon(TEAM_COLOR[t].clone().lerp(WHITE, 0.5), 0.75)));
    this.wasSupersonic = teams.map(() => false);
    this.helix = teams.map(() => ({ angle: 0, last: null }));
    this.nextRing = teams.map(() => 0);
    this.chunkMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.35, 0.7),
      new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.35, flatShading: true }),
      MAX_CHUNKS,
    );
    this.chunkMesh.frustumCulled = false;
    this.chunkMesh.count = 0;
    // Create the color buffer up front, so the shader is compiled with it.
    for (let i = 0; i < MAX_CHUNKS; i++) this.chunkMesh.setColorAt(i, WHITE);
    this.ballTrail = new Ribbon(this.ballColor, 0.5);
    for (const r of [...this.boostTrails.flat(), ...this.wheelTrails.flat(), this.ballTrail]) this.group.add(r.mesh);
    this.group.add(this.ground.group, this.particles.mesh, this.chunkMesh, this.light);
    // Draw one ring and one sphere without light, so that their shaders are ready before the first hit.
    for (const kind of ['ring', 'sphere'] as const) {
      const mesh = this.waveMesh(kind === 'ring');
      mesh.material.uniforms.uT.value = 1;
      this.spareWaves[kind].push(mesh);
    }
  }

  /** The ball was moved by hand, so its trail must not stretch to the new place. */
  /** What each car does to the turf at the moment shown. */
  get soil(): readonly Soil[] { return this.ground.soil; }

  clearBall(): void { this.ballTrail.clear(); }

  /** Remove the marks of tires, for a new match. */
  cleanFloor(): void { this.ground.marks.clear(); }

  /** The arena has changed, so loose dust would have the wrong color. */
  sweep(): void {
    this.ground.sweep();
    this.later.splice(0, Infinity, ...this.later.filter((l) => !l.show));
  }

  /** Take over the marks of the effects that these replace. */
  keepFloor(from: Effects): void { this.ground.marks.adopt(from.ground.marks); }

  /** Drop everything on screen but the marks on the floor, for a kickoff or the start of a replay. */
  clear(): void {
    this.particles.clear();
    this.ground.settle();
    for (const r of [...this.boostTrails.flat(), ...this.wheelTrails.flat(), this.ballTrail]) r.clear();
    for (const w of this.waves) this.removeWave(w);
    this.waves.length = this.chunks.length = this.flashes.length = this.later.length = 0;
    for (const h of this.helix) h.last = null;
    this.nextRing.fill(0);
    this.confettiUntil = -1;
  }

  dispose(): void {
    this.clear();
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
      if (o instanceof THREE.InstancedMesh) o.dispose();
    });
  }

  private removeWave(w: Wave): void {
    w.mesh.visible = false;
    this.spareWaves[w.kind].push(w.mesh);
  }

  private wave(kind: WaveKind, pos: Vec3, normal: Vec3, color: THREE.Color, size: number, life: number, power: number, time: number, vel: Vec3 | null = null): void {
    const ring = kind === 'ring';
    // Reuse finished waves, so that a hit or goal does not have to build a shader mid-match.
    const mesh = this.spareWaves[kind].pop() ?? this.waveMesh(ring);
    mesh.material.uniforms.uColor.value.copy(color).multiplyScalar(power);
    mesh.material.uniforms.uT.value = 0;
    mesh.position.set(pos.x + normal.x * 0.04, pos.y + normal.y * 0.04, pos.z + normal.z * 0.04);
    if (ring) mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(normal.x, normal.y, normal.z).normalize());
    mesh.scale.setScalar(0.01);
    mesh.visible = true;
    this.waves.push({ kind, mesh, born: time, life, size, vel });
  }

  private waveMesh(ring: boolean): Wave['mesh'] {
    const mesh = new THREE.Mesh(
      ring ? new THREE.PlaneGeometry(2, 2) : new THREE.IcosahedronGeometry(1, 5),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color() }, uT: { value: 0 }, uCover: theme.uCover }, ...GLOWING, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
          void main() { vUv = uv * 2.0 - 1.0; vec4 v = modelViewMatrix * vec4(position, 1.0); vV = -v.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * v; }`,
        fragmentShader: ring
          ? `${GLOW} uniform vec3 uColor; uniform float uT; varying vec2 vUv;
             void main() { float r = length(vUv); float w = 0.10 + 0.25 * (1.0 - uT);
               float a = smoothstep(1.0 - w, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
               gl_FragColor = sheer(uColor * a * pow(1.0 - uT, 1.6)); }`
          : `${GLOW} uniform vec3 uColor; uniform float uT; varying vec3 vN; varying vec3 vV;
             void main() { float f = clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
               gl_FragColor = sheer(uColor * (pow(f, 3.0) + 0.06 * (1.0 - uT)) * pow(1.0 - uT, 2.0)); }`,
      }),
    );
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  private flash(pos: Vec3, color: THREE.Color, life: number, radius: number, time: number): void {
    this.flashes.push({ pos: new THREE.Vector3(pos.x, pos.y, pos.z), color: color.clone(), born: time, life, radius });
    if (this.flashes.length > 4) this.flashes.shift();
  }

  private burst(pos: Vec3, count: number, speed: number, o: BurstOptions, along?: Vec3, spread = 1): void {
    for (let i = 0; i < count; i++) {
      const z = rand(-1, 1);
      const a = rand(0, Math.PI * 2);
      const r = Math.sqrt(1 - z * z);
      const s = speed * rand(0.25, 1);
      const [ax, ay, az] = along ? [along.x, along.y, along.z] : [0, 0, 0];
      const vx = (r * Math.cos(a) * spread + ax) * s;
      const vy = (z * spread + ay) * s;
      const vz = (r * Math.sin(a) * spread + az) * s;
      // Start slightly spread out, or hundreds of overlapping particles add up to a white blob.
      const lead = rand(0, o.lead ?? 0.05);
      this.particles.emit(
        pos.x + vx * lead, pos.y + vy * lead, pos.z + vz * lead, vx, vy, vz,
        { ...o, life: o.life * rand(0.5, 1), size: o.size * rand(0.5, 1.2) },
      );
    }
  }

  /** `celebrant` is the car whose explosion a goal sets off, where that is not simply the scorer. */
  event(e: SimEvent, frame: Frame, celebrant?: number): EffectResult {
    const out: EffectResult = { shake: 0, pulse: 0, flash: null, soil: 0 };
    const { time } = frame;
    this.now = time;
    const up = { x: 0, y: 1, z: 0 };
    switch (e.type) {
      case 'hit': {
        const color = TEAM_COLOR[frame.cars[e.car].team];
        const k = Math.min(1, e.strength / 35);
        if (e.strength < 2) break;
        this.burst(e.pos, Math.round(8 + k * 90), 5 + k * 17, { color: color.clone().multiplyScalar(1.6), size: 0.05 + k * 0.05, life: 0.35 + k * 0.4, drag: 3, gravity: 5, streak: 1.2 }, e.normal, 0.8);
        if (k > 0.2) {
          this.wave('ring', e.pos, e.normal, color, 0.8 + k * 4.2, 0.28 + k * 0.25, 0.8 + k * 2.2, time);
          this.flash(e.pos, color.clone().lerp(WHITE, 0.4), 0.18 + k * 0.2, 4 + k * 9, time);
        }
        if (k > 0.6) this.wave('sphere', e.pos, up, color.clone().lerp(WHITE, 0.3), 1.2 + k * 1.8, 0.35, 1.8, time);
        // Only a hard shot is felt. Dribbling and soft touches leave the view alone.
        out.shake = Math.max(0, k - 0.4) * 0.8;
        break;
      }
      case 'bounce':
        if (e.normal.y < 0.8) this.arena.hit(e.pos.x, e.pos.y, e.pos.z, e.strength / 26);
        if (e.strength > 5) {
          const k = Math.min(1, e.strength / 35);
          this.burst(e.pos, Math.round(4 + k * 26), 2 + k * 9, { color: this.ballColor.clone().multiplyScalar(1.2), size: 0.05, life: 0.4, drag: 3, gravity: 6, streak: 0.8 }, e.normal, 1);
          this.wave('ring', e.pos, e.normal, this.ballColor, 0.8 + k * 2.4, 0.4, 0.4 + k * 0.9, time);
          if (onTurf(e.pos, e.normal)) this.ground.strike(e.pos.x, e.pos.z, THREE.MathUtils.smoothstep(e.strength, 6, 28), { dust: 18, clods: 24, speed: 5, from: 0.3 });
        }
        break;
      case 'bump':
        this.burst(e.pos, 18, 9, { color: EMBER, size: 0.045, life: 0.45, drag: 2, gravity: 9, streak: 1.3 });
        this.flash(e.pos, EMBER, 0.15, 4, time);
        out.shake = Math.min(0.5, Math.max(0, e.strength - 8) / 30);
        break;
      case 'jump':
        this.wave('ring', { x: e.pos.x - e.normal.x * 0.24, y: e.pos.y - e.normal.y * 0.24, z: e.pos.z - e.normal.z * 0.24 }, e.normal,
          TEAM_COLOR[frame.cars[e.car].team].clone().lerp(WHITE, 0.4), e.second ? 1.3 : 1, 0.3, e.second ? 1.5 : 0.9, time);
        if (e.normal.y > FLOOR && e.pos.y < 2) this.ground.leap(e.pos, e.second ? 0.6 : 0.45);
        else this.burst(e.pos, 10, 3.5, { color: new THREE.Color(0.35, 0.4, 0.5), size: 0.09, life: 0.35, drag: 4 }, { x: -e.normal.x, y: -e.normal.y * 0.4, z: -e.normal.z });
        break;
      case 'dodge': {
        const c = frame.cars[e.car];
        this.ground.leap(e.pos, 0.9);
        this.wave('sphere', e.pos, up, TEAM_COLOR[c.team].clone().lerp(WHITE, 0.35), 1.15, 0.32, 1.1, time);
        this.burst(e.pos, 22, 5, { color: TEAM_COLOR[c.team].clone().multiplyScalar(1.3), size: 0.06, life: 0.4, drag: 4, streak: 0.8 });
        break;
      }
      case 'land': {
        const k = Math.min(1, e.strength / 12);
        if (k < 0.12) break;
        this.wave('ring', { x: e.pos.x - e.normal.x * 0.26, y: e.pos.y - e.normal.y * 0.26, z: e.pos.z - e.normal.z * 0.26 }, e.normal, new THREE.Color(0.6, 0.7, 0.9), 0.9 + k * 1.3, 0.35, 0.35 + k * 0.6, time);
        if (onTurf(e.pos, e.normal)) this.ground.land(e.car, frame.cars[e.car], e.strength, time);
        else this.burst(e.pos, Math.round(6 + k * 18), 2 + k * 3, { color: new THREE.Color(0.3, 0.34, 0.42), size: 0.12, life: 0.5, drag: 4 }, e.normal, 1);
        break;
      }
      case 'pad': {
        const c = frame.cars[e.car];
        const gold = new THREE.Color(2.2, 1.2, 0.25);
        this.burst(c.pos, e.large ? 60 : 14, e.large ? 7 : 3.5, { color: gold, size: e.large ? 0.09 : 0.06, life: 0.6, drag: 3, gravity: -2, streak: 0.4 }, up, 0.8);
        if (e.large) this.wave('ring', { x: c.pos.x, y: 0.1, z: c.pos.z }, up, gold, 3.2, 0.5, 0.9, time);
        break;
      }
      case 'demo': {
        const c = frame.cars[e.car];
        const color = TEAM_COLOR[c.team];
        this.burst(e.pos, 170, 17, { color: EMBER.clone().multiplyScalar(1.5), size: 0.13, life: 0.9, drag: 2.6, gravity: 5, streak: 0.8 });
        this.burst(e.pos, 110, 10, { color: color.clone().multiplyScalar(2), size: 0.2, life: 0.75, drag: 3 });
        this.wave('sphere', e.pos, up, EMBER, 4.2, 0.5, 2.2, time);
        this.wave('ring', { x: e.pos.x, y: 0.05, z: e.pos.z }, up, color, 7.5, 0.6, 2, time);
        this.flash(e.pos, EMBER.clone().multiplyScalar(1.6), 0.55, 16, time);
        this.shatter(e.pos, e.vel, color, time);
        out.soil = this.ground.explode(e.pos, 2.8, time);
        out.shake = 0.75;
        out.pulse = 0.6;
        break;
      }
      case 'respawn': {
        const color = TEAM_COLOR[frame.cars[e.car].team];
        this.wave('ring', { x: e.pos.x, y: 0.05, z: e.pos.z }, up, color, 2.6, 0.6, 1.6, time);
        this.burst(e.pos, 40, 4, { color: color.clone().multiplyScalar(1.5), size: 0.07, life: 0.7, drag: 2, gravity: -5, streak: 0.8 }, up, 0.5);
        break;
      }
      case 'goal': {
        const color = TEAM_COLOR[e.info.team];
        const by = celebrant ?? e.info.scorer;
        this.thrown = 0;
        EXPLODE[by === null ? ORIGINAL.blast : this.looks[by].blast](this.kit, e.pos, color);
        out.soil = this.thrown;
        this.arena.celebrate(color);
        this.arena.goals.score(e.pos, color);
        for (const { what, at, wait } of this.arena.goals.loose(e.pos)) {
          this.later.push({ at: time + wait, show: true, stage: () => {
            if (what === 'sparks') this.burst(at, 36, 15, { color: color.clone().multiplyScalar(1.8), size: 0.17, life: 1.3, drag: 1, gravity: 4, streak: 0.7 }, up, 0.5);
            else this.burst(at, 26, 2.4, { color: SNOW, size: 0.24, life: 2.8, drag: 1.5, gravity: 1.6, streak: 0.04, lead: 0.7 });
          } });
        }
        this.confettiUntil = time + 2.2;
        this.confettiColor = color;
        out.shake = 1;
        out.pulse = 1;
        out.flash = color;
        break;
      }
    }
    return out;
  }

  private shatter(pos: Vec3, vel: Vec3, color: THREE.Color, time: number): void {
    for (let i = 0; i < 26; i++) {
      this.chunks.push({
        pos: new THREE.Vector3(pos.x, pos.y + 0.1, pos.z),
        vel: new THREE.Vector3(vel.x * 0.35 + rand(-9, 9), rand(2, 10), vel.z * 0.35 + rand(-9, 9)),
        rot: new THREE.Euler(rand(0, 6), rand(0, 6), 0),
        spin: new THREE.Vector3(rand(-14, 14), rand(-14, 14), rand(-14, 14)),
        born: time, size: rand(0.08, 0.3), color: i % 3 ? color.clone().multiplyScalar(0.8) : new THREE.Color(0.06, 0.07, 0.09),
      });
    }
    if (this.chunks.length > MAX_CHUNKS) this.chunks.splice(0, this.chunks.length - MAX_CHUNKS);
  }

  /** `dt` is game time, so effects slow down with replays and stop with the pause menu. */
  update(frame: Frame, dt: number, camera: THREE.Vector3, ballColor: THREE.Color): void {
    const { time } = frame;
    this.ballColor.copy(ballColor);
    this.particles.update(time);
    this.now = time;
    if (this.warm < 2 && ++this.warm === 2) for (const m of [...this.spareWaves.ring, ...this.spareWaves.sphere]) m.visible = false;
    for (const l of this.later.filter((x) => x.at <= time)) l.stage();
    for (let i = this.later.length - 1; i >= 0; i--) if (this.later[i].at <= time) this.later.splice(i, 1);
    this.carry += dt * 60;
    const ticks = Math.min(4, Math.floor(this.carry));
    this.carry -= Math.floor(this.carry);

    this.ground.begin(time, frame.ball.pos);
    frame.cars.forEach((c, i) => {
      const view = this.cars[i];
      this.ground.drive(i, c, ...view.wheelSpeeds, ticks);
      for (let t = 0; t < ticks && !c.demolished; t++) this.streams(c, view);
      const m = view.body.matrixWorld;
      const boosting = c.boosting && !c.demolished;
      if (boosting) {
        const back = new THREE.Vector3(0, 0, -1).transformDirection(m);
        this.ground.soil[i].flame = Math.max(...view.nozzles.map((n) => flameOnFloor(n.clone().applyMatrix4(m), back, this.arena.field)?.power ?? 0));
      }
      if (this.looks[i].trail === 'helix') this.wind(i, boosting ? m : null, time, camera);
      else {
        this.helix[i].last = null;
        // Sparks and pulse bring their own light, so their ribbons are thin.
        const width = this.looks[i].trail === 'jet' ? (c.supersonic ? 0.13 : 0.09) : 0.035;
        this.boostTrails[i].forEach((r, k) => r.update(time, camera, boosting ? view.nozzles[k].clone().applyMatrix4(m) : null, width));
      }
      if (this.looks[i].trail === 'pulse' && boosting && time >= this.nextRing[i]) {
        this.nextRing[i] = time + PULSE;
        const back = new THREE.Vector3(0, 0, -1).transformDirection(m);
        const at = new THREE.Vector3(0, 0.03, -0.75).applyMatrix4(m);
        // The rings follow the car for a while. Left standing, they would sweep through the camera behind it.
        this.wave('ring', at, back, TEAM_COLOR[c.team], 0.5, 0.26, 2.2, time, { x: c.vel.x * 0.6, y: c.vel.y * 0.6, z: c.vel.z * 0.6 });
      }
      this.wheelTrails[i].forEach((r, k) => {
        const p = c.supersonic && !c.demolished ? new THREE.Vector3(k ? 0.4 : -0.4, -0.12, -0.5).applyMatrix4(m) : null;
        r.update(time, camera, p, 0.05);
      });
      if (c.supersonic && !this.wasSupersonic[i] && !c.demolished) {
        const speed = Math.hypot(c.vel.x, c.vel.y, c.vel.z) || SUPERSONIC.enter;
        const n = { x: c.vel.x / speed, y: c.vel.y / speed, z: c.vel.z / speed };
        this.wave('ring', c.pos, n, TEAM_COLOR[c.team].clone().lerp(WHITE, 0.5), 2.2, 0.35, 1.5, time);
      }
      this.wasSupersonic[i] = c.supersonic;
    });

    const { ball } = frame;
    const ballSpeed = Math.hypot(ball.vel.x, ball.vel.y, ball.vel.z);
    this.ballTrail.update(time, camera, ball.active && ballSpeed > 14 ? new THREE.Vector3(ball.pos.x, ball.pos.y, ball.pos.z) : null, Math.min(0.75, ballSpeed / 55));

    if (time < this.confettiUntil) {
      const { halfWidth, halfLength } = this.arena.field;
      for (let k = 0; k < ticks * 7; k++) {
        const color = Math.random() < 0.6 ? this.confettiColor.clone().multiplyScalar(1.4) : new THREE.Color(1.3, 1.3, 1.3);
        this.particles.emit(rand(6 - halfWidth, halfWidth - 6), rand(14, 19), rand(7 - halfLength, halfLength - 7), rand(-2, 2), rand(-3, -1), rand(-2, 2), { color, size: 0.09, life: 3.4, drag: 0.6, gravity: 0.9 });
      }
    }

    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      const t = Math.max(0, time - w.born) / w.life;
      if (t >= 1 || w.born - time > AHEAD) { this.removeWave(w); this.waves.splice(i, 1); continue; }
      w.mesh.material.uniforms.uT.value = t;
      if (w.vel) w.mesh.position.set(w.mesh.position.x + w.vel.x * dt, w.mesh.position.y + w.vel.y * dt, w.mesh.position.z + w.vel.z * dt);
      w.mesh.scale.setScalar(w.size * (1 - Math.pow(1 - t, 3)) + 0.02);
    }
    this.moveChunks(time, dt);
    this.lights(frame);
  }

  /** The helix trail: two ribbons that wind around the car's path. */
  private wind(i: number, m: THREE.Matrix4 | null, time: number, camera: THREE.Vector3): void {
    const h = this.helix[i];
    const ribbons = this.boostTrails[i];
    if (!m) { h.last = null; for (const r of ribbons) r.update(time, camera, null, 0); return; }
    const center = new THREE.Vector3(0, 0.05, -0.72).applyMatrix4(m);
    const x = new THREE.Vector3(1, 0, 0).transformDirection(m);
    const y = new THREE.Vector3(0, 1, 0).transformDirection(m);
    // At speed the car covers a good part of a turn between two frames, so fill in the points it skipped.
    const from = h.last ?? center;
    const length = from.distanceTo(center);
    const steps = Math.min(12, Math.max(1, Math.round(length / 0.16)));
    for (let s = 1; s <= steps; s++) {
      h.angle += ((length / steps) * Math.PI * 2) / HELIX_PITCH;
      ribbons.forEach((r, k) => {
        const a = h.angle + k * Math.PI;
        const p = from.clone().lerp(center, s / steps).addScaledVector(x, Math.cos(a) * 0.24).addScaledVector(y, Math.sin(a) * 0.24);
        if (s < steps) r.grow(time, p, 0.09, 0.12); else r.update(time, camera, p, 0.09, 0.12);
      });
    }
    h.last = center;
  }

  /** Continuous effects from one car: boost flame sparks, slide sparks and supersonic wisps. */
  private streams(c: CarFrame, view: CarView): void {
    const m = view.body.matrixWorld;
    const color = TEAM_COLOR[c.team];
    const back = new THREE.Vector3(0, 0, -1).transformDirection(m);
    if (c.boosting) {
      for (const n of view.nozzles) this.ground.blow(n.clone().applyMatrix4(m), back);
      for (const n of view.nozzles) for (let k = 0; k < 2; k++) {
        const p = n.clone().applyMatrix4(m);
        const s = rand(3, 8);
        const hot = Math.random() < 0.35;
        this.particles.emit(p.x, p.y, p.z,
          c.vel.x * 0.55 + back.x * s + rand(-1, 1), c.vel.y * 0.55 + back.y * s + rand(-1, 1), c.vel.z * 0.55 + back.z * s + rand(-1, 1),
          { color: hot ? EMBER : color.clone().multiplyScalar(0.5), size: hot ? 0.05 : rand(0.07, 0.15), life: rand(0.18, 0.5), drag: 2.5, streak: hot ? 1 : 0 });
      }
    }
    if (c.boosting && this.looks[c.id].trail === 'sparks') {
      for (const n of view.nozzles) for (let k = 0; k < 5; k++) {
        const p = n.clone().applyMatrix4(m);
        const s = rand(2, 7);
        this.particles.emit(p.x, p.y, p.z,
          c.vel.x * 0.6 + back.x * s + rand(-3, 3), c.vel.y * 0.6 + back.y * s + rand(-1.5, 3.5), c.vel.z * 0.6 + back.z * s + rand(-3, 3),
          { color: color.clone().lerp(WHITE, k % 2 ? 0.45 : 0.1).multiplyScalar(1.7), size: 0.035, life: rand(0.2, 0.55), drag: 1.5, gravity: 9, streak: 1.6 });
      }
    }
    const speed = Math.hypot(c.vel.x, c.vel.y, c.vel.z);
    // On the glass walls there is no turf to tear, so a slide there only smokes.
    if (c.sliding && speed > 4 && c.up.y < FLOOR) {
      for (const x of [-0.36, 0.36]) {
        // Smoke comes from the wheels, which do not lean with the body.
        const p = new THREE.Vector3(x, -0.24, -0.42).applyMatrix4(view.group.matrixWorld);
        this.particles.emit(p.x, p.y, p.z, c.vel.x * 0.3 + rand(-1.5, 1.5), rand(0.4, 2.4), c.vel.z * 0.3 + rand(-1.5, 1.5), { color: new THREE.Color(0.16, 0.18, 0.24), size: rand(0.16, 0.34), life: rand(0.35, 0.8), drag: 2 });
        if (Math.random() < 0.6) this.particles.emit(p.x, p.y, p.z, c.vel.x * 0.6 + rand(-3, 3), rand(1, 4), c.vel.z * 0.6 + rand(-3, 3), { color: EMBER, size: 0.035, life: 0.4, drag: 1, gravity: 9, streak: 1.4 });
      }
    }
    if (c.supersonic && Math.random() < 0.7) {
      this.particles.emit(c.pos.x + rand(-0.6, 0.6), c.pos.y + rand(0, 0.6), c.pos.z + rand(-0.6, 0.6), c.vel.x * 0.25, c.vel.y * 0.25, c.vel.z * 0.25, { color: color.clone().lerp(WHITE, 0.5), size: 0.03, life: 0.4, drag: 0.5, streak: 3 });
    }
  }

  private moveChunks(time: number, dt: number): void {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let n = 0;
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const c = this.chunks[i];
      const age = time - c.born;
      if (age > 2.6 || age < -AHEAD) { this.chunks.splice(i, 1); continue; }
      c.vel.y -= 15 * dt;
      c.pos.addScaledVector(c.vel, dt);
      if (c.pos.y < 0.06) { c.pos.y = 0.06; c.vel.y *= -0.42; c.vel.x *= 0.7; c.vel.z *= 0.7; c.spin.multiplyScalar(0.6); }
      c.rot.x += c.spin.x * dt; c.rot.y += c.spin.y * dt; c.rot.z += c.spin.z * dt;
      const s = c.size * Math.min(1, (2.6 - age) * 2);
      this.chunkMesh.setMatrixAt(n, m.compose(c.pos, q.setFromEuler(c.rot), new THREE.Vector3(s, s, s)));
      this.chunkMesh.setColorAt(n, c.color);
      n++;
    }
    this.chunkMesh.count = n;
    this.chunkMesh.instanceMatrix.needsUpdate = true;
    if (this.chunkMesh.instanceColor) this.chunkMesh.instanceColor.needsUpdate = true;
  }

  /** Light pools and shadows on the floor, and one moving light for explosions. */
  private lights(frame: Frame): void {
    const { uGlowPos, uGlowColor, uShade } = this.arena.glows;
    let g = 0;
    const glow = (x: number, y: number, z: number, radius: number, color: THREE.Color, k: number) => {
      if (g >= MAX_GLOWS) return;
      uGlowPos.value[g].set(x, y, z, radius);
      uGlowColor.value[g].copy(color).multiplyScalar(k);
      g++;
    };
    this.light.intensity = 0;
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      const t = Math.max(0, frame.time - f.born) / f.life;
      if (t >= 1 || f.born - frame.time > AHEAD) { this.flashes.splice(i, 1); continue; }
      const k = (1 - t) ** 2;
      glow(f.pos.x, f.pos.y, f.pos.z, f.radius, f.color, k * 0.55);
      const intensity = k * Math.min(f.radius * 9, 110);
      if (intensity > this.light.intensity) {
        this.light.position.copy(f.pos);
        this.light.color.copy(f.color);
        this.light.intensity = intensity;
      }
    }
    if (frame.ball.active) glow(frame.ball.pos.x, frame.ball.pos.y, frame.ball.pos.z, 5, this.ballColor, 0.14);
    for (const c of frame.cars) {
      if (c.demolished) continue;
      glow(c.pos.x, c.pos.y, c.pos.z, c.boosting ? 5 : 3, TEAM_COLOR[c.team], c.boosting ? 0.34 : 0.13);
    }
    for (; g < MAX_GLOWS; g++) { uGlowPos.value[g].set(0, -99, 0, 1); uGlowColor.value[g].setRGB(0, 0, 0); }
    for (let i = 0; i < 5; i++) {
      const c = frame.cars[i - 1];
      if (i === 0) uShade.value[0].set(frame.ball.pos.x, frame.ball.active ? frame.ball.pos.y - 0.9 : 99, frame.ball.pos.z, frame.ball.active ? 1.5 : 0.001);
      else if (c && !c.demolished) uShade.value[i].set(c.pos.x, c.pos.y - 0.28, c.pos.z, 1.0);
      else uShade.value[i].set(0, 99, 999, 0.001);
    }
  }
}
