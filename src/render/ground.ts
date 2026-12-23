import * as THREE from 'three';
import type { CarFrame } from '../replay/frame';
import { surface, type Field } from '../sim/arena';
import { CAR } from '../sim/constants';
import { add, cross, qRotate, type Vec3 } from '../sim/math';
import { MAX_GLOWS, type ArenaView } from './arena';
import { FLOOR, type Soil } from '../turf';
import { TIRE } from './car/wheel';
import { GLSL } from './palette';
import { ParticleBuffer } from './particles';
import { soil } from './theme';

/** What tires do to the floor: marks of torn turf, dust, and flying clods and grass. Only for drawing. */

/** How many marks, puffs of dust and clods there can be, and how much of each a slipping tire makes. */
export interface GroundLimits { marks: number; dust: number; clods: number; rate: number }

/** Slip in meters per second at which a tire starts to tear the turf, and at which it does so fully. */
const SLIP = { from: 3, full: 11 };
/** Seconds until a mark is gone. */
const MARK_LIFE = 80;
/** The length over which a tire touches the ground. */
const PATCH = 0.15;
/** Seconds for which a hard landing presses the tires into the turf. */
const PRESS = 0.16;
/** From how far away a boost flame still blows soil off the floor. */
const FLAME = 3.2;

/** Where a wheel touches the floor, and how the tire scrapes over it there. */
export interface Contact {
  pos: Vec3;
  /** How fast the surface of the tire moves over the ground. Soil is thrown this way. */
  slip: Vec3;
  /** How hard the turf is torn, from 0 to 1. */
  tear: number;
}

const WHEELS = [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const;

/** One entry for each wheel, or null if it does not touch the floor. Speeds are those of the tires' surfaces. */
export function contacts(c: CarFrame, frontSpeed: number, rearSpeed: number): (Contact | null)[] {
  if (c.demolished || !c.grounded || c.up.y < FLOOR) return WHEELS.map(() => null);
  const fwd = qRotate(c.rot, { x: 0, y: 0, z: 1 });
  const side = qRotate(c.rot, { x: 1, y: 0, z: 0 });
  return WHEELS.map(([sx, sz], i) => {
    if (c.wheels[i] >= CAR.rayLength) return null;
    const arm = qRotate(c.rot, { x: sx * CAR.wheelX, y: -c.wheels[i], z: sz * CAR.wheelZ });
    const pos = add(c.pos, arm);
    if (pos.y > 0.08) return null;
    // Steering lets the front wheels follow the car's own turning, so that is no slip for them.
    const turn = sz > 0 ? { x: 0, y: 0, z: 0 } : cross(c.spin, { x: fwd.x * sz * CAR.wheelZ, y: 0, z: fwd.z * sz * CAR.wheelZ });
    const v = add(c.vel, turn);
    const along = v.x * fwd.x + v.y * fwd.y + v.z * fwd.z - (sz > 0 ? frontSpeed : rearSpeed);
    const across = v.x * side.x + v.y * side.y + v.z * side.z;
    const slip = { x: fwd.x * along + side.x * across, y: 0, z: fwd.z * along + side.z * across };
    return { pos, slip, tear: THREE.MathUtils.smoothstep(Math.hypot(slip.x, slip.z), SLIP.from, SLIP.full) };
  });
}

/** Light on soil: the stadium, and the colored pools that the floor shows as well. */
const LIT = /* glsl */ `
  uniform vec4 uGlowPos[${MAX_GLOWS}];
  uniform vec3 uGlowColor[${MAX_GLOWS}];
  uniform float uPool;
  vec3 glowAt(vec3 p) {
    vec3 sum = vec3(0.0);
    for (int i = 0; i < ${MAX_GLOWS}; i++) {
      float d = distance(p, uGlowPos[i].xyz) / uGlowPos[i].w;
      sum += uGlowColor[i] / (1.0 + 7.0 * d * d) * (1.0 - smoothstep(0.2, 1.6, d));
    }
    return sum * uPool;
  }`;

const probe = surface();
/** Whether the floor is flat here, and not curving up into a wall. */
const flat = (x: number, z: number, field: Field): boolean => { field.sample(x, 0.01, z, probe); return probe.ny > 0.999 && probe.d < 0.02; };

/** Where a flame from here in this direction meets the floor, and how strongly, from 0 to 1. */
export function flameOnFloor(from: Vec3, dir: Vec3, field: Field): { x: number; z: number; power: number } | null {
  if (dir.y > -0.15) return null;
  const far = Math.max(0, (from.y - 0.03) / -dir.y);
  if (far > FLAME) return null;
  const [x, z] = [from.x + dir.x * far, from.z + dir.z * far];
  return flat(x, z, field) ? { x, z, power: 1 - far / FLAME } : null;
}

/** How large a round patch of at most this radius can be here without running into a wall. */
export function fitPatch(x: number, z: number, radius: number, field: Field): number {
  if (!flat(x, z, field)) return 0;
  for (let r = radius; r > 0.5; r *= 0.88) {
    let fits = true;
    for (let i = 0; i < 16 && fits; i++) fits = flat(x + Math.cos((i * Math.PI) / 8) * r, z + Math.sin((i * Math.PI) / 8) * r, field);
    if (fits) return r;
  }
  return 0;
}

interface Edge { x: number; z: number; nx: number; nz: number; u: number; tear: number; smear: number }

/**
 * Marks on the floor: short pieces in a ring buffer, drawn in one call. Each piece knows when it was made.
 * When a replay turns the time back, later pieces are not drawn, and the replay adds none of its own.
 */
export class Marks {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data: THREE.InstancedInterleavedBuffer;
  private readonly uniforms = { uNow: { value: 0 }, uNext: { value: 0 } };
  private next = 0;
  private filled = 0;
  /** For each wheel of each car, the end of its mark. */
  private readonly ends = new Map<number, Edge>();
  /** The latest moment that has been drawn. Only later ones add marks. */
  private until = -Infinity;
  private live = false;

  constructor(readonly capacity: number, private readonly arena: ArenaView) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    // Two edges with place and half width as a vector, then distance along, tear and smear of both, birth and kind.
    // Kind 1 is a tire mark. Kind 2 is a scorched patch, whose edges are two sides of a square.
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * 16), 16);
    this.data.setUsage(THREE.DynamicDrawUsage);
    ['aFrom', 'aTo', 'aAlong', 'aMade'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.data, 4, i * 4)));
    g.instanceCount = 1;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...arena.shared, ...arena.glows, ...this.uniforms },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        uniform float uNow; uniform float uNext;
        attribute vec4 aFrom; attribute vec4 aTo; attribute vec4 aAlong; attribute vec4 aMade;
        varying vec3 vPos; varying vec2 vAt; varying float vTear; varying float vSmear; varying vec3 vView; varying float vKind; varying float vAge;
        void main() {
          float age = uNow - aMade.x;
          // The oldest pieces fade as well, before they are replaced.
          float rank = mod(uNext - 1.0 - float(gl_InstanceID) + ${capacity.toFixed(1)}, ${capacity.toFixed(1)}) / ${capacity.toFixed(1)};
          float left = (1.0 - smoothstep(${(MARK_LIFE * 0.4).toFixed(1)}, ${MARK_LIFE.toFixed(1)}, age)) * (1.0 - smoothstep(0.8, 1.0, rank));
          if (age < -0.002 || left <= 0.0 || aMade.w < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec2 p = mix(aFrom.xy, aTo.xy, position.y) + mix(aFrom.zw, aTo.zw, position.y) * position.x;
          vPos = vec3(p.x, 0.012, p.y);
          vAt = vec2(mix(aAlong.x, aAlong.y, position.y), position.x);
          vTear = mix(aAlong.z, aAlong.w, position.y) * left;
          vSmear = mix(aMade.y, aMade.z, position.y);
          vView = cameraPosition - vPos;
          vKind = aMade.w; vAge = age;
          gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
        }`,
      fragmentShader: `${GLSL}${LIT}
        uniform vec4 uShade[5]; uniform vec3 uMark;
        varying vec3 vPos; varying vec2 vAt; varying float vTear; varying float vSmear; varying vec3 vView; varying float vKind; varying float vAge;
        void main() {
          // Details smaller than a pixel would flicker, so they give way to their average with distance.
          float close = 1.0 - smoothstep(7.0, 26.0, length(vView));
          float n = mix(0.5, noise(vPos.xz * 42.0) * 0.6 + noise(vPos.xz * 105.0) * 0.4, close);
          float patchy = noise(vPos.xz * 5.0);
          float edge = 1.0 - smoothstep(0.6, 1.0, abs(vAt.y) + (n - 0.5) * 0.7);
          // Blocks of the tread, pointing forward in the middle. Sideways slides wipe them away.
          float block = smoothstep(0.25, 0.5, abs(fract(vAt.x * 9.0 + abs(vAt.y) * 0.7) - 0.5) * 2.0);
          float tread = mix(1.0, mix(0.68, block, close), 1.0 - vSmear);
          float a = edge * vTear * (0.6 + 0.4 * patchy) * (0.6 + 0.4 * tread);
          a *= smoothstep(0.1, 0.45, n + vTear * 0.5);
          vec3 soil = uMark * (0.45 + 1.1 * n) * (0.7 + 0.45 * tread);
          vec3 embers = vec3(0.0);
          if (vKind > 1.5) {
            // Burnt black in the middle, with torn soil around it that was thrown out in rays.
            float r = length(vAt);
            float ray = noise(vAt / max(r, 0.001) * 4.5 + vSmear * 40.0);
            float reach = 0.5 + 0.5 * ray;
            float blot = noise(vPos.xz * 1.7) * 0.6 + patchy * 0.4;
            a = (1.0 - smoothstep(reach * 0.45, reach, r + (n - 0.5) * 0.22 + (blot - 0.5) * 0.25)) * vTear * (0.75 + 0.25 * n);
            float burnt = 1.0 - smoothstep(0.18, 0.52, r / reach + (blot - 0.5) * 0.5);
            soil = mix(uMark * (0.45 + 1.1 * n), vec3(0.007, 0.006, 0.006) * (0.4 + 1.2 * n), burnt);
            embers = vec3(1.6, 0.34, 0.05) * exp(-vAge * 0.9) * burnt * smoothstep(0.5, 0.75, noise(vPos.xz * 31.0)) * smoothstep(0.35, 0.7, noise(vPos.xz * 5.0));
          }
          for (int i = 0; i < 5; i++) {
            float h = max(uShade[i].y, 0.0);
            float rad = uShade[i].w * (1.0 + h * 0.09);
            soil *= 1.0 - (1.0 - smoothstep(rad * 0.35, rad, distance(vPos.xz, uShade[i].xz))) * 0.7 / (1.0 + h * 0.16);
          }
          soil += glowAt(vPos) * vec3(0.75, 0.6, 0.48) * (0.3 + 0.7 * n);
          a = min(a, 0.86);
          gl_FragColor = vec4((soil + embers) * a, a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    // Before everything else that is see-through.
    this.mesh.renderOrder = -1;
  }

  /** Call once for each frame, before its marks. */
  begin(time: number): void {
    this.uniforms.uNow.value = time;
    this.live = time > this.until;
    if (this.live) this.until = time;
  }

  /** Lengthen the mark of a wheel to where it touches the floor now, or end it with null. */
  roll(wheel: number, c: Contact | null, forward: Vec3): void {
    if (!this.live) return;
    const last = this.ends.get(wheel);
    if (!c || c.tear <= 0.02) {
      if (last && c && last.tear > 0.05) this.piece(last, this.edge(last, c, forward, 0));
      if (last) this.ends.delete(wheel);
      return;
    }
    if (!last) {
      this.ends.set(wheel, { x: c.pos.x, z: c.pos.z, nx: 0, nz: 0, u: 0, tear: 0, smear: 0 });
      return;
    }
    const moved = Math.hypot(c.pos.x - last.x, c.pos.z - last.z);
    if (moved > 4) { this.ends.delete(wheel); return; }
    // Pieces have a shortest length, so that marks do not use up the buffer faster on a fast screen.
    if (moved < 0.2) return;
    const next = this.edge(last, c, forward, c.tear);
    if (!last.nx && !last.nz) Object.assign(last, { nx: next.nx, nz: next.nz, smear: next.smear });
    this.piece(last, next);
    this.ends.set(wheel, next);
  }

  private edge(last: Edge, c: Contact, forward: Vec3, tear: number): Edge {
    const [dx, dz] = [c.pos.x - last.x, c.pos.z - last.z];
    const moved = Math.hypot(dx, dz) || 1;
    // A tire that moves sideways leaves a mark as wide as it is long.
    const sideways = Math.min(1, Math.abs(dx * forward.z - dz * forward.x) / moved);
    const half = (TIRE * Math.sqrt(1 - sideways ** 2) + (PATCH / 2) * sideways) * (0.9 + 0.25 * tear);
    return { x: c.pos.x, z: c.pos.z, nx: (-dz / moved) * half, nz: (dx / moved) * half, u: last.u + moved, tear, smear: Math.min(1, sideways * 1.6) };
  }

  /** Burn a round patch into the floor. A replay shows the one that is there already. */
  scorch(x: number, z: number, radius: number, power: number, time: number): void {
    if (time <= this.until) return;
    const r = fitPatch(x, z, radius, this.arena.field);
    if (!r) return;
    const side = (dz: number): Edge => ({ x, z: z + dz * r, nx: r, nz: 0, u: dz, tear: power, smear: (time * 0.37) % 1 });
    this.piece(side(-1), side(1), 2, time);
  }

  private piece(a: Edge, b: Edge, kind = 1, made = this.uniforms.uNow.value): void {
    const i = this.next;
    this.data.array.set([a.x, a.z, a.nx, a.nz, b.x, b.z, b.nx, b.nz, a.u, b.u, a.tear, b.tear, made, a.smear, b.smear, kind], i * 16);
    this.data.addUpdateRange(i * 16, 16);
    this.data.needsUpdate = true;
    this.next = (i + 1) % this.capacity;
    this.filled = Math.min(this.capacity, this.filled + 1);
    this.uniforms.uNext.value = this.next;
    this.mesh.geometry.instanceCount = this.filled;
  }

  /** How many pieces are on the floor at the moment shown. */
  get count(): number {
    let n = 0;
    // The buffer rounds times a little, so allow for that as the shader does.
    for (let i = 0; i < this.filled; i++) if (this.data.array[i * 16 + 12] <= this.uniforms.uNow.value + 0.002) n++;
    return n;
  }

  /** Copy as many of the newest marks as fit, for example after a change of quality. */
  adopt(from: Marks): void {
    const n = Math.min(from.filled, this.capacity);
    for (let i = 0; i < n; i++) {
      const at = (from.next - n + i + from.capacity) % from.capacity;
      this.data.array.set(from.data.array.subarray(at * 16, at * 16 + 16), i * 16);
    }
    this.data.clearUpdateRanges();
    this.data.needsUpdate = true;
    this.filled = n;
    this.next = this.uniforms.uNext.value = n % this.capacity;
    this.mesh.geometry.instanceCount = Math.max(1, n);
    this.uniforms.uNow.value = from.uniforms.uNow.value;
    this.until = from.until;
  }

  /** Wheels start new marks, for example after they were moved by hand. */
  cut(): void { this.ends.clear(); }

  /** Clean the floor for a new match, whose time starts again from zero. */
  clear(): void {
    this.cut();
    this.until = -Infinity;
    this.next = this.filled = 0;
    this.uniforms.uNext.value = 0;
    this.mesh.geometry.instanceCount = 1;
    this.data.array.fill(0);
    this.data.clearUpdateRanges();
    this.data.needsUpdate = true;
  }
}

/** Soft puffs that spread, rise and thin out. They cover what is behind them, but not the ball. */
function dustMaterial(arena: ArenaView, time: THREE.IUniform, ball: THREE.IUniform): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...arena.shared, ...arena.glows, uNow: time, uBall: ball }, transparent: true, depthWrite: false,
    vertexShader: `${LIT}
      uniform float uNow; uniform vec3 uBall;
      attribute vec4 aStart; attribute vec4 aVelocity; attribute vec3 aColor; attribute vec4 aParams;
      varying vec2 vUv; varying vec3 vColor; varying float vAlpha; varying float vSeed; varying float vHeight;
      void main() {
        float age = uNow - aStart.w;
        float t = age / aParams.x;
        if (t < 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float k = max(aVelocity.w, 0.001);
        vec3 p = aStart.xyz + aVelocity.xyz * (1.0 - exp(-k * age)) / k;
        float size = aParams.y * (1.0 + aParams.w * sqrt(t));
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 w = p + (right * position.x + up * position.y) * size;
        // Thin close to the camera, and wherever the line of sight to the ball passes.
        vec3 sight = uBall - cameraPosition;
        float s = clamp(dot(p - cameraPosition, sight) / dot(sight, sight), 0.0, 1.0);
        float ball = smoothstep(size * 0.6 + 0.5, size + 1.7, distance(p, cameraPosition + sight * s));
        vAlpha = aParams.z * smoothstep(0.0, 0.08, t) * pow(1.0 - t, 1.5) * smoothstep(0.7, 2.4, distance(p, cameraPosition)) * mix(0.15, 1.0, ball);
        vUv = position.xy; vSeed = fract(aStart.w * 7.13 + aStart.x * 3.7) * 60.0; vHeight = w.y;
        vColor = aColor * (1.0 + 7.0 * glowAt(p));
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `${GLSL}
      varying vec2 vUv; varying vec3 vColor; varying float vAlpha; varying float vSeed; varying float vHeight;
      void main() {
        float n = noise(vUv * 2.2 + vSeed) * 0.6 + noise(vUv * 5.0 + vSeed) * 0.4;
        float a = (1.0 - smoothstep(0.1, 1.0, length(vUv) + (n - 0.5) * 0.6)) * vAlpha * smoothstep(0.0, 0.14, vHeight);
        if (a < 0.003) discard;
        gl_FragColor = vec4(vColor * (0.65 + 0.6 * n), a);
      }`,
  });
}

/** Clods and blades of grass that fly, bounce twice, and lie still until they are gone. */
function clodMaterial(arena: ArenaView, time: THREE.IUniform): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...arena.shared, ...arena.glows, uNow: time },
    vertexShader: `${LIT}
      uniform float uNow;
      attribute vec4 aStart; attribute vec4 aVelocity; attribute vec3 aColor; attribute vec4 aParams;
      varying vec3 vColor;
      void main() {
        float age = uNow - aStart.w;
        float t = age / aParams.x;
        if (t < 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float size = aParams.y * (1.0 - smoothstep(0.85, 1.0, t));
        float g = aParams.z;
        float floorY = aParams.y * 0.5;
        vec3 p = aStart.xyz; vec3 v = aVelocity.xyz;
        p.y = max(p.y, floorY);
        float left = age; float moving = 0.0;
        for (int i = 0; i < 3; i++) {
          float hit = (v.y + sqrt(v.y * v.y + 2.0 * g * (p.y - floorY))) / g;
          float d = min(left, hit);
          p += v * d; p.y -= 0.5 * g * d * d;
          moving += d; left -= d;
          if (left <= 0.0) break;
          v = vec3(v.x * 0.45, (g * hit - v.y) * 0.32, v.z * 0.45);
        }
        p.y = max(p.y, floorY);
        // Tumbles while it moves. Blades of grass are long and thin.
        float seed = fract(aStart.w * 5.17 + aStart.z * 2.9 + aVelocity.x);
        float turn = seed * 6.28 + moving * aVelocity.w;
        vec3 axis = normalize(vec3(seed - 0.5, 0.35, fract(seed * 7.0) - 0.5));
        vec3 q = position * mix(vec3(1.0, 0.75, 0.9), vec3(0.22, 0.12, 2.0), aParams.w) * size;
        vec3 n = normal;
        float c = cos(turn), s = sin(turn);
        q = q * c + cross(axis, q) * s + axis * dot(axis, q) * (1.0 - c);
        n = n * c + cross(axis, n) * s + axis * dot(axis, n) * (1.0 - c);
        vec3 w = p + q;
        w.y = max(w.y, 0.004);
        vColor = aColor * (0.35 + 0.75 * max(0.0, dot(n, vec3(-0.45, 0.8, -0.4))) + 0.3 * max(0.0, dot(n, vec3(0.5, 0.6, 0.6))) + 6.0 * glowAt(p));
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: 'varying vec3 vColor; void main() { gl_FragColor = vec4(vColor, 1.0); }',
  });
}

const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const tint = new THREE.Color();

/** Everything that happens on the floor. */
export class Ground {
  readonly group = new THREE.Group();
  readonly marks: Marks;
  private readonly dust: ParticleBuffer;
  private readonly clods: ParticleBuffer;
  private readonly ball = { value: new THREE.Vector3(0, -99, 0) };
  /** For each car, how hard and when it last landed. */
  private readonly landed: { force: number; at: number }[] = [];
  private now = 0;

  constructor(private readonly arena: ArenaView, private readonly limits: GroundLimits) {
    this.marks = new Marks(limits.marks, arena);
    const quad = new THREE.PlaneGeometry(2, 2);
    this.dust = new ParticleBuffer(limits.dust, quad, (time) => dustMaterial(arena, time, this.ball));
    this.clods = new ParticleBuffer(limits.clods, new THREE.IcosahedronGeometry(1, 0), (time) => clodMaterial(arena, time));
    this.dust.mesh.renderOrder = 4;
    this.group.add(this.marks.mesh, this.dust.mesh, this.clods.mesh);
  }

  /** Call once for each frame, before the wheels. */
  begin(time: number, ball: Vec3): void {
    this.ball.value.set(ball.x, ball.y, ball.z);
    this.now = time;
    this.marks.begin(time);
    this.dust.update(time);
    this.clods.update(time);
  }

  /** What each car does to the floor right now, for the sound. */
  readonly soil: Soil[] = [];

  /** What the wheels of a car do to the floor. `ticks` is how many sixtieths of a second have passed. */
  drive(car: number, c: CarFrame, frontSpeed: number, rearSpeed: number, ticks: number): void {
    const forward = qRotate(c.rot, { x: 0, y: 0, z: 1 });
    const { force, at: since } = this.landed[car] ?? { force: 0, at: -9 };
    const press = force * Math.max(0, 1 - Math.abs(this.now - since) / PRESS);
    const wheels = contacts(c, frontSpeed, rearSpeed);
    for (const at of wheels) if (at) at.tear = Math.min(1, at.tear + press);
    // Two wheels are enough to be heard in full, as in a hard start.
    const [a, b] = wheels.map((at) => at?.tear ?? 0).sort((x, y) => y - x);
    this.soil[car] = { tear: (a + b) / 2, flame: 0 };
    wheels.forEach((at, i) => {
      this.marks.roll(car * 4 + i, at, forward);
      if (at && at.tear > 0) for (let t = 0; t < ticks; t++) this.throw(at, c.vel);
    });
  }

  private throw({ pos, slip, tear }: Contact, vel: Vec3): void {
    const { rate } = this.limits;
    if (Math.random() < 0.75 * tear * rate) {
      const k = rand(0.1, 0.35);
      this.puff(pos.x, pos.z, slip.x * k + vel.x * 0.12, rand(0.25, 0.9) * (0.5 + tear), slip.z * k + vel.z * 0.12, 0.4 + 0.6 * tear);
    }
    if (Math.random() < 0.6 * tear * rate) {
      const k = rand(0.15, 0.6);
      this.clod(pos.x, pos.z, slip.x * k, rand(0.8, 3.6) * (0.45 + 0.55 * tear), slip.z * k);
    }
  }

  private puff(x: number, z: number, vx: number, vy: number, vz: number, thick: number, size = 1): void {
    this.dust.emit(x + rand(-0.08, 0.08), 0.06, z + rand(-0.08, 0.08), vx + rand(-0.4, 0.4), vy, vz + rand(-0.4, 0.4),
      { color: tint.copy(soil.dust).multiplyScalar(rand(0.8, 1.15)), life: rand(0.9, 2.1), size: rand(0.16, 0.3) * size, drag: 2.2, gravity: rand(0.18, 0.4) * thick, streak: rand(1.8, 3.4) });
  }

  private clod(x: number, z: number, vx: number, vy: number, vz: number, size = 1): void {
    const grass = Math.random() < 0.3;
    this.clods.emit(x + rand(-0.06, 0.06), 0.03, z + rand(-0.06, 0.06), vx + rand(-0.9, 0.9), vy, vz + rand(-0.9, 0.9),
      { color: tint.copy(grass ? soil.blade : soil.clod).multiplyScalar(rand(0.6, 1.25)), life: rand(2, 4.5), size: (grass ? rand(0.018, 0.032) : rand(0.007, 0.023)) * size, drag: rand(-16, 16), gravity: 9.8, streak: grass ? 1 : 0 });
  }

  /** Something strikes the floor here, with a power from 0 to 1. Dust rolls outward, and clods fly up. */
  strike(x: number, z: number, power: number, { dust = 12, clods = 12, speed = 4, size = 1, from = 0.1 } = {}): void {
    // Where the floor curves up into a wall, soil would start behind the glass.
    if (!flat(x, z, this.arena.field)) return;
    const share = (n: number) => { const want = n * power * this.limits.rate; return Math.floor(want) + (Math.random() < want % 1 ? 1 : 0); };
    for (let i = share(dust); i > 0; i--) {
      const a = rand(0, Math.PI * 2);
      const [dx, dz, v] = [Math.cos(a), Math.sin(a), speed * (0.4 + 0.6 * power) * rand(0.4, 1)];
      this.puff(x + dx * from, z + dz * from, dx * v, rand(0.1, 0.7) * size, dz * v, 0.4 + 0.6 * power, size);
    }
    for (let i = share(clods); i > 0; i--) {
      const a = rand(0, Math.PI * 2);
      const [dx, dz, v] = [Math.cos(a), Math.sin(a), speed * 0.7 * rand(0.1, 1)];
      this.clod(x + dx * from, z + dz * from, dx * v, rand(0.8, 3.4) * (0.4 + 0.6 * power) * Math.sqrt(size), dz * v, Math.sqrt(size));
    }
  }

  /** A car comes down on its wheels, this fast in meters per second. */
  land(car: number, c: CarFrame, speed: number, time: number): void {
    const power = THREE.MathUtils.smoothstep(speed, 2.5, 13);
    if (power <= 0) return;
    this.landed[car] = { force: power * 0.9, at: time };
    for (const at of contacts(c, 0, 0)) if (at) this.strike(at.pos.x, at.pos.z, power, { dust: 9, clods: 11, speed: 3.6 });
  }

  /** A car pushes itself off from this height. */
  leap(pos: Vec3, power: number): void {
    const near = power * (1 - THREE.MathUtils.smoothstep(pos.y, 0.4, 2));
    if (near > 0) this.strike(pos.x, pos.z, near, { dust: 10, clods: 4, speed: 3.2, from: 0.45 });
  }

  /** A flame blows from here in this direction. Call once for each sixtieth of a second. */
  blow(from: Vec3, dir: Vec3): void {
    const at = flameOnFloor(from, dir, this.arena.field);
    if (!at) return;
    const { x, z, power } = at;
    if (Math.random() >= 1.1 * power * this.limits.rate) return;
    // The jet is turned aside by the floor, and spreads mostly the way it came.
    const a = rand(0, Math.PI * 2);
    const v = rand(1, 3.6) * (0.4 + power);
    this.puff(x, z, (Math.cos(a) * 0.8 + dir.x) * v, rand(0.1, 0.6), (Math.sin(a) * 0.8 + dir.z) * v, 0.6 + 0.5 * power, 1.25);
    if (Math.random() < 0.3 * power) this.clod(x, z, (Math.cos(a) * 0.6 + dir.x) * v, rand(0.6, 2), (Math.sin(a) * 0.6 + dir.z) * v);
  }

  /** Something explodes this far across. Above the floor by more than that, the floor does not notice. Returns how much it does. */
  explode(pos: Vec3, radius: number, time: number): number {
    const power = 1 - THREE.MathUtils.smoothstep(pos.y, radius * 0.35, radius);
    if (power <= 0.05 || !flat(pos.x, pos.z, this.arena.field)) return 0;
    this.marks.scorch(pos.x, pos.z, radius, 0.35 + 0.65 * power, time);
    this.strike(pos.x, pos.z, power, { dust: 34, clods: 70, speed: 3 + radius, size: 1 + radius * 0.2, from: radius * 0.2 });
    return power;
  }

  /** Drop what is in the air. Marks stay, because they belong to the floor. */
  settle(): void {
    this.marks.cut();
    this.landed.length = this.soil.length = 0;
    this.sweep();
  }

  /** Remove loose dust and clods, which keep the color of the ground they came from. */
  sweep(): void {
    this.dust.clear();
    this.clods.clear();
  }
}
