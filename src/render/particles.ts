import * as THREE from 'three';
import { GLOW, GLOWING, theme } from './theme';

export interface ParticleOptions {
  color: THREE.Color;
  /** Start size in meters. */
  size: number;
  life: number;
  drag?: number;
  gravity?: number;
  /** Stretch along the direction of travel, for sparks. */
  streak?: number;
}

/**
 * A ring buffer of particles that move on the GPU: each is written once and its path is a formula
 * of its age, so thousands cost almost nothing per frame. The material decides what the options mean.
 */
export class ParticleBuffer {
  readonly mesh: THREE.Mesh;
  private readonly start: THREE.InstancedBufferAttribute;
  private readonly velocity: THREE.InstancedBufferAttribute;
  private readonly color: THREE.InstancedBufferAttribute;
  private readonly params: THREE.InstancedBufferAttribute;
  private readonly time = { value: 0 };
  private next = 0;
  private dirtyFrom = -1;
  private dirtyCount = 0;

  constructor(readonly capacity: number, shape: THREE.BufferGeometry, material: (time: THREE.IUniform<number>) => THREE.ShaderMaterial) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', shape.getAttribute('position'));
    g.setAttribute('normal', shape.getAttribute('normal'));
    g.setIndex(shape.index);
    const attribute = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(capacity * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    // start: position and birth time. velocity: velocity and drag. params: life, size, gravity, streak.
    this.start = attribute(4);
    this.velocity = attribute(4);
    this.color = attribute(3);
    this.params = attribute(4);
    for (let i = 0; i < capacity; i++) this.start.setW(i, -1000);
    g.setAttribute('aStart', this.start);
    g.setAttribute('aVelocity', this.velocity);
    g.setAttribute('aColor', this.color);
    g.setAttribute('aParams', this.params);
    g.instanceCount = capacity;
    this.mesh = new THREE.Mesh(g, material(this.time));
    this.mesh.frustumCulled = false;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, o: ParticleOptions): void {
    const i = this.next;
    this.start.setXYZW(i, x, y, z, this.time.value);
    this.velocity.setXYZW(i, vx, vy, vz, o.drag ?? 1.5);
    this.color.setXYZ(i, o.color.r, o.color.g, o.color.b);
    this.params.setXYZW(i, o.life, o.size, o.gravity ?? 0, o.streak ?? 0);
    if (this.dirtyFrom < 0) this.dirtyFrom = i;
    this.dirtyCount++;
    this.next = (i + 1) % this.capacity;
  }

  /** Remove every particle. */
  clear(): void {
    for (let i = 0; i < this.capacity; i++) this.start.setW(i, -1000);
    this.dirtyFrom = 0;
    this.dirtyCount = this.capacity;
  }

  /** Send new particles to the GPU. Call once per frame after emitting. */
  update(time: number): void {
    this.time.value = time;
    if (this.dirtyFrom < 0) return;
    const count = Math.min(this.dirtyCount, this.capacity);
    const first = Math.min(count, this.capacity - this.dirtyFrom);
    for (const a of [this.start, this.velocity, this.color, this.params]) {
      a.clearUpdateRanges();
      a.addUpdateRange(this.dirtyFrom * a.itemSize, first * a.itemSize);
      if (count > first) a.addUpdateRange(0, (count - first) * a.itemSize);
      a.needsUpdate = true;
    }
    this.dirtyFrom = -1;
    this.dirtyCount = 0;
  }
}

/** Specks of light: sparks, embers and glowing haze. */
export class Particles extends ParticleBuffer {
  constructor(capacity: number) {
    super(capacity, new THREE.PlaneGeometry(2, 2), (time) => new THREE.ShaderMaterial({
      uniforms: { uTime: time, uCover: theme.uCover }, ...GLOWING,
      vertexShader: /* glsl */ `
        uniform float uTime;
        attribute vec4 aStart; attribute vec4 aVelocity; attribute vec3 aColor; attribute vec4 aParams;
        varying vec2 vUv; varying vec3 vColor; varying float vStreak;
        void main() {
          float age = uTime - aStart.w;
          float t = age / aParams.x;
          if (t < 0.0 || t >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float k = max(aVelocity.w, 0.001);
          float decay = exp(-k * age);
          vec3 p = aStart.xyz + aVelocity.xyz * (1.0 - decay) / k + vec3(0.0, -0.5 * aParams.z * age * age, 0.0);
          vec3 vel = aVelocity.xyz * decay + vec3(0.0, -aParams.z * age, 0.0);
          p.y = max(p.y, 0.02);
          vec4 view = viewMatrix * vec4(p, 1.0);
          vec2 along = (viewMatrix * vec4(vel, 0.0)).xy;
          float fast = length(along);
          along = fast > 0.001 ? along / fast : vec2(1.0, 0.0);
          float size = aParams.y * (1.0 - t * 0.65);
          float reach = size + aParams.w * fast * 0.03;
          view.xy += along * position.x * reach + vec2(-along.y, along.x) * position.y * size;
          vUv = position.xy; vStreak = aParams.w;
          vColor = aColor * pow(1.0 - t, 1.4);
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `${GLOW}
        varying vec2 vUv; varying vec3 vColor; varying float vStreak;
        void main() {
          float d = 1.0 - length(vUv);
          if (d <= 0.0) discard;
          gl_FragColor = glowing(vColor * (d * d + pow(d, 6.0) * 1.5));
        }`,
    }));
    this.mesh.renderOrder = 6;
  }
}

/** A glowing ribbon that follows a moving point and fades along its length. */
export class Ribbon {
  readonly mesh: THREE.Mesh;
  private readonly points: { p: THREE.Vector3; w: number; born: number; gap: boolean }[] = [];
  private readonly position: THREE.BufferAttribute;
  private readonly fade: THREE.BufferAttribute;
  private broken = true;

  constructor(color: THREE.Color, private readonly life: number, private readonly max = 72) {
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(max * 6), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    this.fade = new THREE.BufferAttribute(new Float32Array(max * 4), 2).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
    g.setAttribute('position', this.position);
    g.setAttribute('aFade', this.fade);
    const index: number[] = [];
    for (let i = 0; i < max - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color }, uCover: theme.uCover, uTrail: theme.uTrail }, ...GLOWING, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 aFade; varying vec2 vFade; void main() { vFade = aFade; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${GLOW} uniform vec3 uColor; uniform float uTrail; varying vec2 vFade;
        void main() {
          float edge = clamp(1.0 - abs(vFade.y), 0.0, 1.0);
          float glow = edge * edge + 1.4 * pow(edge, 8.0);
          vec3 c = mix(uColor, vec3(1.0), 0.35 * pow(edge, 6.0)) * glow * max(vFade.x, 0.0) * 0.55;
          gl_FragColor = vec4(c, min(0.92 * uCover, covering(c) * uTrail));
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  clear(): void { this.points.length = 0; this.broken = true; }

  /** Lengthen the ribbon to a new point once it is `spacing` meters on, or end it with null. */
  grow(time: number, head: THREE.Vector3 | null, width: number, spacing = 0.22): void {
    while (this.points.length && (time - this.points[0].born > this.life || time < this.points[0].born)) this.points.shift();
    if (head) {
      const last = this.points[this.points.length - 1];
      if (!last || this.broken || last.p.distanceTo(head) > spacing) {
        this.points.push({ p: head.clone(), w: width, born: time, gap: this.broken });
        if (this.points.length > this.max) this.points.shift();
      }
      this.broken = false;
    } else {
      this.broken = true;
    }
  }

  update(time: number, camera: THREE.Vector3, head: THREE.Vector3 | null, width: number, spacing?: number): void {
    this.grow(time, head, width, spacing);
    const n = this.points.length;
    const dir = new THREE.Vector3();
    const side = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = this.points[Math.max(0, i - 1)];
      const b = this.points[Math.min(n - 1, i + 1)];
      const c = this.points[i];
      dir.subVectors(b.p, a.p);
      side.subVectors(camera, c.p).cross(dir).normalize();
      const age = 1 - (time - c.born) / this.life;
      const w = c.w * (0.35 + 0.65 * age);
      // A gap is drawn as an invisible segment.
      const joined = c.gap || this.points[i + 1]?.gap ? 0 : 1;
      const f = age * age * joined;
      this.position.setXYZ(i * 2, c.p.x + side.x * w, c.p.y + side.y * w, c.p.z + side.z * w);
      this.position.setXYZ(i * 2 + 1, c.p.x - side.x * w, c.p.y - side.y * w, c.p.z - side.z * w);
      this.fade.setXY(i * 2, f, 1);
      this.fade.setXY(i * 2 + 1, f, -1);
    }
    this.mesh.geometry.setDrawRange(0, Math.max(0, (n - 1) * 6));
    this.position.needsUpdate = this.fade.needsUpdate = true;
  }
}
