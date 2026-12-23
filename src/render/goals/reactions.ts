import * as THREE from 'three';
import type { Frame } from '../../replay/frame';
import type { Field } from '../../sim/arena';
import { ARENA } from '../../sim/constants';
import { SHOW } from '../../shows';
import { clamp, smoothstep } from '../../sim/math';
import type { Vec3 } from '../../sim/math';
import { TEAM_COLOR } from '../palette';

const { goalHalfWidth: GW, goalHeight: GH } = ARENA;
const NONE = 99;

/** How much danger a goal is in, from 0 to 1: the ball flies at it and will soon be there. `end` is 1 for Orange's goal. */
export function danger({ active, pos, vel }: Frame['ball'], end: 1 | -1, { halfLength }: Field): number {
  const left = halfLength - pos.z * end;
  const speed = vel.z * end;
  if (!active || speed < 2) return 0;
  const time = Math.max(left, 0) / speed;
  const wide = Math.max(0, Math.abs(pos.x + vel.x * time) - GW);
  // Gravity and bounces are left out. Only shots that go far over the bar have to be told apart.
  const high = Math.max(0, pos.y + Math.min(vel.y, 0) * time - GH);
  return (1 - smoothstep(0.35, 2, time)) * (1 - smoothstep(0, 5, wide)) * (1 - smoothstep(0, 6, high));
}

export const uniforms = () => ({
  /** For each goal, Blue's first. Danger, and a clock that runs faster with it. */
  uNear: { value: [0, 0] }, uRun: { value: [0, 0] },
  /** Seconds since a goal was scored there, in which color, and where the ball exploded, in goal space. */
  uAge: { value: [NONE, NONE] }, uShow: { value: [new THREE.Color(), new THREE.Color()] }, uBlast: { value: [new THREE.Vector3(), new THREE.Vector3()] },
  /** Angle of whatever turns. */
  uTurn: { value: [0, 0] },
});
export type Reactions = ReturnType<typeof uniforms>;

/** What the two goals do about the ball. Everything counts game time, so it stops in a pause and slows in a replay. */
export class GoalReactions {
  readonly uniforms = uniforms();

  constructor(public field: Field) {}

  update(dt: number, ball: Frame['ball']): void {
    const u = this.uniforms;
    for (const i of [0, 1]) {
      const want = danger(ball, i ? 1 : -1, this.field);
      const near = u.uNear.value[i] += (want - u.uNear.value[i]) * (1 - Math.exp(-dt * (want > u.uNear.value[i] ? 9 : 2.5)));
      const age = u.uAge.value[i] = Math.min(u.uAge.value[i] + dt, NONE);
      const show = clamp(1 - age / SHOW, 0, 1);
      u.uRun.value[i] += dt * (0.45 + 1.6 * near + 1.2 * show);
      u.uTurn.value[i] = (u.uTurn.value[i] + dt * (0.12 + 0.5 * near + 5 * show * show)) % (Math.PI * 2);
    }
  }

  /** A goal was scored, by a team with this color. */
  score(pos: Vec3, color: THREE.Color): void {
    if (Math.abs(pos.z) < this.field.halfLength - 2) return;
    const u = this.uniforms;
    const i = pos.z > 0 ? 1 : 0;
    const end = i ? 1 : -1;
    u.uAge.value[i] = 0;
    u.uShow.value[i].copy(color);
    // Goal space at the other end is turned round, so x changes sign with z.
    u.uBlast.value[i].set(pos.x * end, pos.y, pos.z * end - this.field.halfLength);
  }

  /** End a show at once. */
  calm(): void {
    this.uniforms.uAge.value.fill(NONE);
    this.uniforms.uNear.value.fill(0);
  }
}

const rgb = (c: THREE.Color) => `vec3(${c.toArray().map((v) => v.toFixed(4)).join()})`;

/** GLSL for everything that reacts. `end` is 0 for Blue's goal and 1 for Orange's. */
export const REACT = /* glsl */ `
  uniform float uNear[2]; uniform float uRun[2]; uniform float uAge[2]; uniform vec3 uShow[2];
  int goalEnd(mat4 m) { return m[3].z < 0.0 ? 0 : 1; }
  /** Strength of the show, from 1 right after a goal to 0. */
  float showing(int end) { return clamp(1.0 - uAge[end] / ${SHOW.toFixed(1)}, 0.0, 1.0); }
  /** Goes from 0 to 1 and back once per turn. Rounding can put the sine just below -1, and a power of that is no number. */
  float pulse(float turn, float sharp) { return pow(max(0.5 + 0.5 * sin(turn * 6.2832), 0.0), sharp); }
  /** Whose color the goal wears: its own, or the scorer's once the show has reached it after \`wait\` seconds. */
  vec3 goalColor(int end, float wait) {
    // Dark orange looks red, so it gets a little more yellow.
    vec3 own = end == 0 ? ${rgb(TEAM_COLOR[0])} : ${rgb(TEAM_COLOR[1])} + vec3(0.0, 0.05, 0.0);
    // It dims in between, because blue and orange mix to pink.
    float left = ${SHOW.toFixed(1)} - uAge[end];
    if (wait > uAge[end] || left < 0.0) return own;
    return left > 0.4 ? uShow[end] * (0.15 + 0.85 * smoothstep(0.4, 1.0, left)) : own * (1.0 - 0.85 * smoothstep(0.0, 0.4, left));
  }
`;
