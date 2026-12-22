import * as THREE from 'three';
import { CAR } from '../sim/constants';
import type { CarFrame } from '../replay/frame';
import type { Team } from '../sim/types';
import { TEAM_COLOR } from './palette';

/** One slice of the body: position along the car, half-widths and heights. */
interface Slice { z: number; sill: number; waist: number; deck: number; bottom: number; mid: number; top: number }

/** Skin a list of slices into a faceted hull. */
function hull(slices: Slice[]): THREE.BufferGeometry {
  const rings = slices.map((s) => [
    [-s.sill, s.bottom], [-s.waist, s.mid], [-s.deck, s.top], [0, s.top + (s.top - s.mid) * 0.12],
    [s.deck, s.top], [s.waist, s.mid], [s.sill, s.bottom],
  ].map(([x, y]) => new THREE.Vector3(x, y, s.z)));
  const pos: number[] = [];
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => pos.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  const n = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const k = (j + 1) % n;
    const [a, b, c, d] = [rings[i][j], rings[i][k], rings[i + 1][j], rings[i + 1][k]];
    tri(a, c, b);
    tri(b, c, d);
  }
  const cap = (r: THREE.Vector3[], flip: boolean) => {
    for (let j = 1; j < n - 1; j++) if (flip) tri(r[0], r[j + 1], r[j]); else tri(r[0], r[j], r[j + 1]);
  };
  cap(rings[0], false);
  cap(rings[rings.length - 1], true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const slice = (z: number, sill: number, waist: number, deck: number, bottom: number, mid: number, top: number): Slice =>
  ({ z, sill, waist, deck, bottom, mid, top });

/** Two original designs: "Vesper", a low wedge with a tall wing, and "Bruin", a blunt muscle car. */
const DESIGNS = [
  {
    body: hull([
      slice(-0.63, 0.24, 0.36, 0.3, -0.06, 0.03, 0.13), slice(-0.5, 0.31, 0.42, 0.34, -0.1, 0.03, 0.16),
      slice(-0.12, 0.33, 0.4, 0.31, -0.11, 0.0, 0.13), slice(0.2, 0.32, 0.39, 0.29, -0.11, -0.01, 0.09),
      slice(0.46, 0.3, 0.41, 0.24, -0.11, -0.03, 0.045), slice(0.65, 0.2, 0.3, 0.16, -0.1, -0.065, -0.035),
    ]),
    cabin: hull([
      slice(-0.44, 0.2, 0.2, 0.1, 0.13, 0.15, 0.17), slice(-0.2, 0.25, 0.25, 0.17, 0.12, 0.17, 0.26),
      slice(0.0, 0.25, 0.25, 0.16, 0.1, 0.15, 0.25), slice(0.32, 0.18, 0.18, 0.08, 0.05, 0.065, 0.08),
    ]),
    wing: { y: 0.33, z: -0.56, width: 0.84, chord: 0.15 },
    lamps: { x: 0.2, y: -0.045, z: 0.6, w: 0.15, h: 0.02 },
    hood: false,
  },
  {
    body: hull([
      slice(-0.62, 0.3, 0.4, 0.34, -0.07, 0.04, 0.15), slice(-0.42, 0.33, 0.43, 0.36, -0.11, 0.05, 0.17),
      slice(-0.05, 0.34, 0.4, 0.34, -0.12, 0.03, 0.14), slice(0.3, 0.34, 0.42, 0.33, -0.12, 0.03, 0.125),
      slice(0.55, 0.32, 0.41, 0.31, -0.11, 0.01, 0.1), slice(0.63, 0.28, 0.35, 0.27, -0.09, -0.01, 0.06),
    ]),
    cabin: hull([
      slice(-0.42, 0.22, 0.24, 0.17, 0.14, 0.17, 0.2), slice(-0.26, 0.27, 0.27, 0.21, 0.13, 0.19, 0.29),
      slice(-0.02, 0.27, 0.27, 0.21, 0.12, 0.18, 0.29), slice(0.16, 0.24, 0.24, 0.17, 0.11, 0.12, 0.135),
    ]),
    wing: { y: 0.22, z: -0.6, width: 0.76, chord: 0.1 },
    lamps: { x: 0.24, y: 0.02, z: 0.615, w: 0.13, h: 0.035 },
    hood: true,
  },
];

const wheelGeometry = (() => {
  const tire = new THREE.CylinderGeometry(CAR.wheelRadius, CAR.wheelRadius, 0.13, 22).rotateZ(Math.PI / 2);
  const rim = new THREE.CylinderGeometry(CAR.wheelRadius * 0.66, CAR.wheelRadius * 0.66, 0.136, 14).rotateZ(Math.PI / 2);
  const spoke = new THREE.BoxGeometry(0.142, CAR.wheelRadius * 1.2, 0.022);
  const ring = new THREE.TorusGeometry(CAR.wheelRadius * 0.72, 0.008, 6, 26).rotateY(Math.PI / 2);
  return { tire, rim, spoke, ring };
})();

const flameMaterial = (color: THREE.Color) => new THREE.ShaderMaterial({
  uniforms: { uColor: { value: color }, uTime: { value: 0 }, uPower: { value: 0 } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `
    uniform float uTime; uniform float uPower; varying float vT; varying vec3 vN; varying vec3 vV;
    void main() {
      vT = uv.y; vec3 p = position;
      float flick = 1.0 + 0.22 * sin(uTime * 95.0) + 0.14 * sin(uTime * 61.0 + 2.0);
      p.z *= uPower * flick; p.xy *= 1.0 + 0.18 * sin(uTime * 70.0 + p.z * 14.0) * vT;
      vec4 v = modelViewMatrix * vec4(p, 1.0); vV = -v.xyz; vN = normalMatrix * normal;
      gl_Position = projectionMatrix * v;
    }`,
  fragmentShader: `
    uniform vec3 uColor; uniform float uPower; varying float vT; varying vec3 vN; varying vec3 vV;
    void main() {
      float face = abs(dot(normalize(vN), normalize(vV)));
      float left = clamp(1.0 - vT, 0.0, 1.0);
      float core = pow(left, 2.2) * face;
      vec3 c = mix(uColor * 1.5, vec3(1.9, 1.8, 1.6), core) * pow(left, 1.3) * (0.3 + 0.7 * face);
      gl_FragColor = vec4(c * step(0.02, uPower), 1.0);
    }`,
});

export class CarView {
  readonly group = new THREE.Group();
  /** Leans inside `group`, while the wheels stay on the ground. */
  private readonly body = new THREE.Group();
  private readonly wheels: { pivot: THREE.Group; spin: THREE.Group }[] = [];
  private readonly flames: THREE.Mesh[] = [];
  private readonly flame: THREE.ShaderMaterial;
  private readonly tail: THREE.MeshBasicMaterial;
  private readonly glow: THREE.ShaderMaterial;
  private readonly light: THREE.PointLight;
  private roll = 0;
  private pitch = 0;
  private spin = 0;
  private power = 0;
  private lastVel = new THREE.Vector3();
  /** Flame outlets in car space, for trails and particles. */
  readonly nozzles = [new THREE.Vector3(0.13, 0.03, -0.66), new THREE.Vector3(-0.13, 0.03, -0.66)];

  constructor(team: Team, design: number) {
    const color = TEAM_COLOR[team];
    const d = DESIGNS[design % DESIGNS.length];
    const paint = new THREE.MeshPhysicalMaterial({
      color: color.clone().multiplyScalar(0.7), metalness: 0.6, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08,
      flatShading: true, envMapIntensity: 1.5,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0c0f16, metalness: 0.75, roughness: 0.38, flatShading: true });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x05070c, metalness: 0.2, roughness: 0.04, clearcoat: 1, flatShading: true, envMapIntensity: 2 });
    const neon = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.8) });
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.4, 3.8) });
    this.tail = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.05, 0.08) });

    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = this.body) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      parent.add(o);
      return o;
    };
    const box = (w: number, h: number, l: number, m: THREE.Material, x: number, y: number, z: number) =>
      mesh(new THREE.BoxGeometry(w, h, l), m, x, y, z);

    mesh(d.body, paint);
    mesh(d.cabin, glass);
    // Underbody, splitter and side skirts.
    box(0.66, 0.04, 1.12, dark, 0, -0.115, -0.01);
    box(0.62, 0.016, 0.12, dark, 0, -0.12, 0.62);
    for (const sx of [-1, 1]) {
      box(0.03, 0.05, 0.5, dark, sx * 0.37, -0.1, 0);
      box(0.012, 0.014, 0.44, neon, sx * 0.39, -0.075, 0);
      // Arches over the wheels.
      for (const z of [CAR.wheelZ, -CAR.wheelZ]) {
        const arch = mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.15, 14, 1, false, 0, Math.PI), paint, sx * CAR.wheelX, -0.115, z);
        arch.rotation.set(0, 0, Math.PI / 2);
      }
      box(d.lamps.w, d.lamps.h, 0.03, lamp, sx * d.lamps.x, d.lamps.y, d.lamps.z);
      const nozzle = mesh(new THREE.CylinderGeometry(0.062, 0.075, 0.1, 12, 1, true).rotateX(Math.PI / 2), dark, sx * 0.13, 0.03, -0.64);
      (nozzle.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
      mesh(new THREE.TorusGeometry(0.062, 0.008, 6, 18), neon, sx * 0.13, 0.03, -0.69);
      box(0.018, d.wing.y - 0.12, 0.08, dark, sx * d.wing.width * 0.32, (d.wing.y + 0.12) / 2, d.wing.z);
      box(0.014, 0.09, d.wing.chord + 0.04, paint, sx * d.wing.width * 0.5, d.wing.y, d.wing.z);
    }
    const wing = box(d.wing.width, 0.018, d.wing.chord, dark, 0, d.wing.y, d.wing.z);
    wing.rotation.x = 0.14;
    box(d.wing.width * 0.92, 0.01, 0.012, neon, 0, d.wing.y + 0.012, d.wing.z - d.wing.chord / 2);
    box(0.56, 0.022, 0.02, this.tail, 0, 0.105, -0.635);
    // Center stripe, or a hood scoop.
    if (d.hood) {
      box(0.18, 0.05, 0.22, dark, 0, 0.145, 0.34);
      box(0.14, 0.014, 0.012, neon, 0, 0.15, 0.455);
    } else {
      const strip = box(0.03, 0.008, 0.3, neon, 0, 0.076, 0.42);
      strip.rotation.x = 0.27;
    }
    const antenna = mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.2, 4), dark, 0.17, 0.3, -0.36);
    antenna.rotation.x = -0.35;

    const tireMaterial = new THREE.MeshStandardMaterial({ color: 0x090a0d, roughness: 0.85 });
    const rimMaterial = new THREE.MeshStandardMaterial({ color: 0x8a93a3, metalness: 1, roughness: 0.25 });
    for (const [x, z] of [[CAR.wheelX, CAR.wheelZ], [-CAR.wheelX, CAR.wheelZ], [CAR.wheelX, -CAR.wheelZ], [-CAR.wheelX, -CAR.wheelZ]]) {
      const pivot = new THREE.Group();
      const spin = new THREE.Group();
      pivot.position.set(x * 1.03, 0, z);
      pivot.add(spin);
      mesh(wheelGeometry.tire, tireMaterial, 0, 0, 0, spin);
      mesh(wheelGeometry.rim, dark, 0, 0, 0, spin);
      for (let i = 0; i < 3; i++) mesh(wheelGeometry.spoke, rimMaterial, 0, 0, 0, spin).rotation.x = (i * Math.PI) / 3;
      mesh(wheelGeometry.ring, neon, Math.sign(x) * 0.066, 0, 0, spin);
      this.group.add(pivot);
      this.wheels.push({ pivot, spin });
    }

    this.flame = flameMaterial(color);
    // Open cone from the nozzle backward; v runs from 0 at the nozzle to 1 at the tip.
    const cone = new THREE.CylinderGeometry(0.012, 0.068, 1, 14, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    for (const n of this.nozzles) this.flames.push(mesh(cone, this.flame, n.x, n.y, n.z));

    this.glow = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color }, uPower: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uColor; uniform float uPower; varying vec2 vUv; void main() { float d = length(vUv); gl_FragColor = vec4(uColor * pow(max(0.0, 1.0 - d), 2.0) * uPower, 1.0); }',
    });
    mesh(new THREE.PlaneGeometry(1.7, 2.1).rotateX(-Math.PI / 2), this.glow, 0, -0.2, 0);

    this.light = new THREE.PointLight(color, 0, 9, 2);
    this.light.position.set(0, 0.3, -1.1);
    this.group.add(this.body, this.light);
  }

  update(c: CarFrame, dt: number, time: number): void {
    // Hide the parts but keep the light. Changing the number of lights in the scene makes
    // Three.js rebuild every lit material, which freezes the game for up to a second.
    this.body.visible = !c.demolished;
    for (const w of this.wheels) w.pivot.visible = !c.demolished;
    if (c.demolished) { this.power = 0; this.light.intensity = 0; return; }
    this.group.position.set(c.pos.x, c.pos.y, c.pos.z);
    this.group.quaternion.set(c.rot.x, c.rot.y, c.rot.z, c.rot.w);

    // Lean from acceleration, measured in the car's own axes.
    const vel = new THREE.Vector3(c.vel.x, c.vel.y, c.vel.z);
    const inverse = this.group.quaternion.clone().invert();
    if (dt > 0) {
      const accel = vel.clone().sub(this.lastVel).divideScalar(dt).applyQuaternion(inverse);
      const k = 1 - Math.exp(-dt * 9);
      const rollTo = c.grounded ? THREE.MathUtils.clamp(accel.x * 0.0035, -0.13, 0.13) : 0;
      const pitchTo = c.grounded ? THREE.MathUtils.clamp(-accel.z * 0.0032, -0.07, 0.07) : 0;
      this.roll += (rollTo - this.roll) * k;
      this.pitch += (pitchTo - this.pitch) * k;
    }
    this.lastVel.copy(vel);
    this.body.rotation.set(this.pitch, 0, this.roll);

    const forward = vel.applyQuaternion(inverse).z;
    const rolling = c.grounded ? forward : c.throttle * 14;
    this.spin += (rolling / CAR.wheelRadius) * dt;
    this.wheels.forEach(({ pivot, spin }, i) => {
      const drop = -Math.min(c.wheels[i], CAR.rayLength) + CAR.wheelRadius;
      pivot.position.y += (drop - pivot.position.y) * (1 - Math.exp(-dt * 40) || 0);
      if (i < 2) pivot.rotation.y = -c.steer * (0.5 - Math.min(0.3, Math.abs(forward) * 0.014));
      spin.rotation.x = this.spin;
    });

    this.power += ((c.boosting ? 1 : 0) - this.power) * (1 - Math.exp(-dt * 22));
    const length = this.power * (c.supersonic ? 1.5 : 1.05);
    this.flame.uniforms.uTime.value = time;
    this.flame.uniforms.uPower.value = length;
    for (const f of this.flames) f.visible = length > 0.03;
    this.light.intensity = this.power * 3.5;
    this.glow.uniforms.uPower.value = (c.grounded ? 0.75 : 0.35) + this.power * 0.7 + (c.supersonic ? 0.5 : 0);
    const braking = c.throttle < -0.1 && forward > 1;
    this.tail.color.setRGB(braking ? 6 : 1.7, 0.06, 0.1);
  }

  dispose(): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    });
  }
}
