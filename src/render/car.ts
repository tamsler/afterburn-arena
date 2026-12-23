import * as THREE from 'three';
import { GLOW, GLOWING, theme } from './theme';
import { CAR } from '../sim/constants';
import type { CarFrame } from '../replay/frame';
import type { Team } from '../sim/types';
import type { Look } from '../looks';
import { flameMaterial } from './car/flame';
import { finishes } from './car/materials';
import { modelOf, type Model } from './car/model';
import { CarMotion } from './car/motion';
import type { Meshes } from './car/shapes';
import { TEAM_COLOR } from './palette';

/** Open cone from the nozzle backward; v runs from 0 at the nozzle to 1 at the tip. */
const CONE = new THREE.CylinderGeometry(0.012, 0.068, 1, 14, 6, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
/** The glow under the car. */
const PLANE = new THREE.PlaneGeometry(1.7, 2.1).rotateX(-Math.PI / 2);

/** Heights of a wheel in the body at which it can no longer steer, and at which it can steer fully. */
const ROOM = { none: -0.075, full: -0.15 };

export class CarView {
  readonly group = new THREE.Group();
  /** Leans inside `group`, while the wheels stay on the ground. */
  readonly body = new THREE.Group();
  private readonly wheels: { pivot: THREE.Group; spin: THREE.Group }[] = [];
  private readonly flames: THREE.Mesh[] = [];
  private readonly flame: THREE.ShaderMaterial;
  private readonly tail: THREE.MeshBasicMaterial;
  private readonly glow: THREE.ShaderMaterial;
  private readonly light: THREE.PointLight;
  /** The glow on the ground below. */
  private readonly under: THREE.Mesh;
  private readonly motion = new CarMotion();
  private readonly model: Model;
  /** True until the first frame, and again after the car was away. */
  private fresh = true;
  private power = 0;
  private warm = false;
  /** Flame outlets in the body, for trails and particles. */
  readonly nozzles = [new THREE.Vector3(0.13, 0.03, -0.66), new THREE.Vector3(-0.13, 0.03, -0.66)];

  constructor(team: Team, look: Look) {
    const color = TEAM_COLOR[team];
    const model = this.model = modelOf(look.body);
    const finish = finishes(team, look);
    this.tail = finish.tail as THREE.MeshBasicMaterial;
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D) => {
      const o = new THREE.Mesh(g, m);
      parent.add(o);
      return o;
    };
    const fill = (parent: THREE.Object3D, meshes: Meshes) => { for (const [f, g] of meshes) mesh(g, finish[f], parent); };

    fill(this.body, model.body);
    for (const [x, z] of [[1, CAR.wheelZ], [-1, CAR.wheelZ], [1, -CAR.wheelZ], [-1, -CAR.wheelZ]]) {
      const pivot = new THREE.Group();
      const spin = new THREE.Group();
      pivot.position.set(x * model.wheelX, 0, z);
      pivot.add(spin);
      fill(spin, model.wheels[x > 0 ? 0 : 1]);
      fill(pivot, model.calipers[x > 0 ? 0 : 1]);
      this.group.add(pivot);
      this.wheels.push({ pivot, spin });
    }

    this.flame = flameMaterial(color);
    for (const n of this.nozzles) {
      const f = mesh(CONE, this.flame, this.body);
      f.position.copy(n);
      this.flames.push(f);
    }

    this.glow = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color }, uPower: { value: 1 }, uCover: theme.uCover }, ...GLOWING, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${GLOW} uniform vec3 uColor; uniform float uPower; varying vec2 vUv; void main() { float d = length(vUv); gl_FragColor = glowing(uColor * pow(max(0.0, 1.0 - d), 2.0) * uPower); }`,
    });
    this.under = mesh(PLANE, this.glow, this.group);

    this.light = new THREE.PointLight(color, 0, 9, 2);
    this.light.position.set(0, 0.3, -1.1);
    this.group.add(this.body, this.light);
  }

  update(c: CarFrame, dt: number, time: number): void {
    // Hide the parts but keep the light. Changing the number of lights in the scene makes
    // Three.js rebuild every lit material, which freezes the game for up to a second.
    this.body.visible = this.under.visible = !c.demolished;
    for (const w of this.wheels) w.pivot.visible = !c.demolished;
    if (c.demolished) {
      this.power = 0;
      this.light.intensity = 0;
      this.motion.reset();
      this.fresh = true;
      return;
    }
    this.group.position.set(c.pos.x, c.pos.y, c.pos.z);
    this.group.quaternion.set(c.rot.x, c.rot.y, c.rot.z, c.rot.w);

    const forward = new THREE.Vector3(c.vel.x, c.vel.y, c.vel.z).applyQuaternion(this.group.quaternion.clone().invert()).z;
    this.under.position.y = 0.012 - Math.min(...c.wheels, CAR.rayLength);
    this.wheels.forEach(({ pivot }, i) => {
      const drop = CAR.wheelRadius - Math.min(c.wheels[i], CAR.rayLength);
      // A wheel gives way at once, or it would sink into the ground. It comes back down more slowly.
      pivot.position.y = this.fresh || drop > pivot.position.y ? drop : pivot.position.y + (drop - pivot.position.y) * (1 - Math.exp(-dt * 40));
    });
    this.fresh = false;
    this.motion.update(c, dt, this.wheels.map((w) => w.pivot.position.y), this.model);
    this.body.position.y = this.motion.heave;
    this.body.rotation.set(this.motion.pitch, 0, this.motion.roll);
    this.wheels.forEach(({ pivot, spin }, i) => {
      spin.rotation.x = i < 2 ? this.motion.front : this.motion.rear;
      if (i > 1) return;
      // The deeper a wheel sits in its fender, the less room it has to turn.
      const depth = pivot.position.y - this.body.position.y + Math.sin(this.motion.pitch) * pivot.position.z - Math.sin(this.motion.roll) * pivot.position.x;
      const room = THREE.MathUtils.clamp((ROOM.none - depth) / (ROOM.none - ROOM.full), 0, 1);
      pivot.rotation.y = -c.steer * room * (0.5 - Math.min(0.3, Math.abs(forward) * 0.014));
    });

    this.power += ((c.boosting ? 1 : 0) - this.power) * (1 - Math.exp(-dt * 22));
    const length = this.power * (c.supersonic ? 1.5 : 1.05);
    this.flame.uniforms.uTime.value = time;
    this.flame.uniforms.uPower.value = length;
    // Draw the flame once at no length, so that its shader is ready before the first boost.
    for (const f of this.flames) f.visible = length > 0.03 || !this.warm;
    this.warm = true;
    this.light.intensity = this.power * 3.5;
    this.glow.uniforms.uPower.value = (c.grounded ? 0.75 : 0.35) + this.power * 0.7 + (c.supersonic ? 0.5 : 0);
    const braking = c.throttle < -0.1 && forward > 1;
    this.tail.color.setRGB(braking ? 6 : 1.7, 0.06, 0.1);
  }

  /** How fast the surfaces of the front and the rear tires move, in meters per second. */
  get wheelSpeeds(): [number, number] { return [this.motion.frontSpeed, this.motion.rearSpeed]; }

  /** The shapes stay, because other cars use them too. */
  dispose(): void {
    this.light.dispose();
    this.group.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).dispose(); });
  }
}
