import * as THREE from 'three';
import type { Look } from '../looks';
import type { Field } from '../sim/arena';
import type { Vec3 } from '../sim/math';
import type { ParticleOptions } from './particles';
import { WHITE } from './palette';

export interface BurstOptions extends ParticleOptions { lead?: number }

/** What an explosion is made of. All of it exists already, so no style has to prepare anything when a goal goes in. */
export interface BlastKit {
  /** The arena it happens in. */
  field(): Field;
  burst(pos: Vec3, count: number, speed: number, o: BurstOptions, along?: Vec3, spread?: number): void;
  wave(kind: 'ring' | 'sphere', pos: Vec3, normal: Vec3, color: THREE.Color, size: number, life: number, power: number): void;
  flash(pos: Vec3, color: THREE.Color, life: number, radius: number): void;
  emit(pos: Vec3, vel: Vec3, o: ParticleOptions): void;
  /** Scorch the floor and throw up soil, if the floor is within the radius. */
  scorch(pos: Vec3, radius: number): void;
  /** Run a later stage, in seconds of game time from now. */
  later(delay: number, stage: () => void): void;
}

const UP = { x: 0, y: 1, z: 0 };
const PALE = new THREE.Color(1.2, 1.12, 1.05);
const rand = (lo = 0, hi = 1) => lo + Math.random() * (hi - lo);
/** The ball is behind the goal line by then, so the field in front of it gets the patch, where it can be seen. */
const mouthOf = (kit: BlastKit, pos: Vec3, inside: number): Vec3 => ({ x: pos.x, y: pos.y, z: Math.sign(pos.z) * Math.min(Math.abs(pos.z), kit.field().halfLength - inside) });

/**
 * Goal explosions, always in the color of the scoring team. Each has to be recognizable within its first
 * second, because replays and training clear the screen soon after that. Each uses about 600 particles,
 * since low graphics quality has only 3,000 for everything.
 */
export const EXPLODE: Record<Look['blast'], (kit: BlastKit, pos: Vec3, color: THREE.Color) => void> = {
  /** Spheres and rings that sweep across the floor. */
  shockwave(kit, pos, color) {
    const inward = { x: 0, y: 0.25, z: -Math.sign(pos.z) };
    kit.burst(pos, 420, 36, { color: color.clone().multiplyScalar(1.1), size: 0.15, life: 1.5, drag: 1.7, gravity: 3, streak: 1.1, lead: 0.16 }, inward, 1);
    kit.burst(pos, 160, 20, { color: PALE, size: 0.1, life: 1.1, drag: 1.8, gravity: 4, streak: 1.4, lead: 0.2 }, inward, 1);
    kit.burst(pos, 40, 9, { color: color.clone().multiplyScalar(0.1), size: 1.1, life: 0.9, drag: 2.2, lead: 0.2 }, inward, 0.9);
    kit.wave('sphere', pos, UP, color, 13, 0.85, 1.8);
    kit.wave('sphere', pos, UP, WHITE, 6, 0.4, 0.5);
    for (const [size, life] of [[14, 0.7], [23, 1.05], [34, 1.5]]) {
      kit.wave('ring', { x: pos.x, y: 0.06, z: pos.z }, UP, color, size, life, 2.1);
    }
    kit.wave('ring', pos, inward, color.clone().lerp(WHITE, 0.4), 15, 0.8, 2.2);
    kit.flash(pos, color.clone().lerp(WHITE, 0.2).multiplyScalar(0.9), 1, 34);
    kit.scorch(mouthOf(kit, pos, 2.5), 5);
  },

  /** A small burst, then shells that open above the field. */
  fireworks(kit, pos, color) {
    const inward = -Math.sign(pos.z);
    kit.burst(pos, 110, 22, { color: color.clone().multiplyScalar(1.1), size: 0.12, life: 0.8, drag: 2, gravity: 4, streak: 1.2, lead: 0.12 }, { x: 0, y: 0.5, z: inward }, 1);
    kit.wave('sphere', pos, UP, color, 6, 0.5, 1.6);
    kit.flash(pos, color, 0.4, 18);
    kit.scorch(mouthOf(kit, pos, 1.5), 3.2);
    const shells = [[0.1, 1, 10, 5], [0.22, -8, 12, 7], [0.34, 8, 9, 8], [0.48, -2, 14, 10], [0.64, 10, 13, 9], [0.82, -10, 9, 12], [1.02, 3, 11, 14]];
    shells.forEach(([delay, x, y, z], i) => kit.later(delay, () => {
      const at = { x: x + rand(-1.5, 1.5), y: y + rand(-1, 1), z: -inward * (kit.field().halfLength - z) };
      const tint = i % 2 ? color.clone().lerp(WHITE, 0.55) : color;
      kit.burst(at, 75, 17, { color: tint.clone().multiplyScalar(1.7), size: 0.21, life: 1.5, drag: 2.4, gravity: 3.5, streak: 1.3, lead: 0.05 });
      kit.wave('sphere', at, UP, tint, 3.5, 0.35, 0.8);
      kit.flash(at, tint, 0.35, 16);
    }));
  },

  /** Three arms of light that wind upward through a column of rings. */
  vortex(kit, pos, color) {
    const base = { x: pos.x * 0.5, y: 0.2, z: Math.sign(pos.z) * (kit.field().halfLength - 7) };
    kit.burst(pos, 80, 18, { color: color.clone().multiplyScalar(1.1), size: 0.12, life: 0.7, drag: 2, streak: 1, lead: 0.12 }, { x: 0, y: 0.2, z: -Math.sign(pos.z) }, 1);
    kit.wave('ring', { ...base, y: 0.06 }, UP, color, 16, 0.9, 2);
    kit.flash(base, color, 1.1, 26);
    kit.scorch(base, 4);
    for (let i = 0; i < 5; i++) {
      kit.later(i * 0.13, () => kit.wave('ring', { ...base, y: 1 + i * 2.7 }, UP, i % 2 ? color.clone().lerp(WHITE, 0.4) : color, 3.6 + i * 1.3, 0.75, 2));
    }
    for (let i = 0; i < 36; i++) kit.later(i * 0.03, () => {
      for (let arm = 0; arm < 3; arm++) for (let k = 0; k < 5; k++) {
        const a = i * 0.3 + (arm * Math.PI * 2) / 3 + k * 0.05;
        const r = 2.2 + rand(-0.25, 0.25);
        const [x, z] = [Math.cos(a), Math.sin(a)];
        const tint = k ? color.clone().multiplyScalar(0.9) : color.clone().lerp(WHITE, 0.6);
        kit.emit({ x: base.x + x * r, y: base.y + k * 0.1, z: base.z + z * r },
          { x: x * 4.2 - z * 5, y: 19 + rand(-0.6, 0.6), z: z * 4.2 + x * 5 }, { color: tint, size: 0.19, life: 1.15, drag: 1.1, streak: 0.5 });
      }
    });
  },

  /** A tall jet from the goal mouth that rains back down. */
  geyser(kit, pos, color) {
    const inward = -Math.sign(pos.z);
    const mouth = { x: pos.x * 0.6, y: 0.2, z: -inward * (kit.field().halfLength - 3) };
    kit.wave('sphere', mouth, UP, color, 6, 0.6, 1.7);
    kit.flash(mouth, color.clone().lerp(WHITE, 0.2), 1.1, 24);
    kit.scorch(mouth, 3.6);
    for (const [size, life] of [[8, 0.6], [15, 1]]) kit.wave('ring', { ...mouth, y: 0.06 }, UP, color, size, life, 2);
    for (let i = 0; i < 20; i++) kit.later(i * 0.035, () => {
      for (let k = 0; k < 30; k++) {
        const a = rand(0, Math.PI * 2);
        const s = rand(0, 1) ** 0.6 * 6.5;
        const pale = k % 6 === 0;
        kit.emit({ x: mouth.x + Math.cos(a) * 1.1, y: mouth.y + rand(0, 0.8), z: mouth.z + Math.sin(a) * 1.1 },
          { x: Math.cos(a) * s, y: rand(19, 27), z: Math.sin(a) * s + inward * 3 },
          { color: pale ? PALE : color.clone().multiplyScalar(0.75), size: pale ? 0.09 : 0.19, life: rand(1.3, 2.1), drag: 0.35, gravity: 22, streak: 0.7 });
      }
    });
  },
};
