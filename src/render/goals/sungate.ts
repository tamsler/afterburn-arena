import * as THREE from 'three';
import { ARENA } from '../../sim/constants';
import { both, dice, mirror, Parts, type Look, type P2, type P3 } from './parts';

const { goalHalfWidth: GW, goalHeight: GH } = ARENA;

// The stone is pale and hardly yellow, so that it belongs to neither team.
const STONE: Look = { color: 0xb6a58d, rough: 0.95 };
const PALE: Look = { color: 0xcfc1a9, rough: 0.92 };
const DEEP: Look = { color: 0x574a40, rough: 1 };
const BRASS: Look = { color: 0x94805f, rough: 0.34, metal: 0.85 };
const SAND: Look = { color: 0xc0a57c, rough: 1 };
/** The show climbs the stone at this speed, in meters per second. */
const CLIMB = 13;
const carved = (glow: number, phase = 0, turn = 0): Look => ({ color: 0x1c1510, rough: 0.9, kind: 'carved', glow, phase, turn, wait: ({ y }) => y / CLIMB });

/** Height of one course of stone, and how far the pylons reach out at the ground. */
const COURSE = 1.12;
const COURSES = 9;
const REACH = 14.4;
const TOP = COURSE * COURSES;
/** Middle of the sun disc. */
export const DISC_Y = GH + 2.95;
const BOWL_Z = 1.25;
/** Where the two fires burn, in goal space. */
export const FIRES: readonly P3[] = [[11.2, TOP + 1.18, BOWL_Z], [-11.2, TOP + 1.18, BOWL_Z]];
/** Seconds until the show reaches them. */
export const FIRE_WAIT = FIRES[0][1] / CLIMB;

/** Dunes: two pylons of stone with lit carvings, fire on top, and a sun disc over the bar. */
export function sunGate(): THREE.BufferGeometry {
  const p = new Parts();
  const inner = GW + 0.17;
  const rnd = dice(11);
  const tinted = (look: Look): Look => ({ ...look, color: new THREE.Color(look.color).multiplyScalar(rnd(0.84, 1.06)).getHex() });

  both((s) => {
    // The pylons lean in. Joints of neighboring courses do not meet.
    for (let i = 0; i < COURSES; i++) {
      const y = i * COURSE;
      const [low, high] = [REACH - i * 0.2, REACH - (i + 1) * 0.2];
      const joints = i % 2 ? [0.36, 0.72] : [0.52];
      const cuts = [0, ...joints, 1];
      for (let k = 1; k < cuts.length; k++) {
        const at = (t: number, outer: number) => inner + (outer - inner) * t;
        const gap = 0.02;
        const [a, b] = [cuts[k - 1], cuts[k]];
        p.slab([
          [s * (at(a, low) + (a ? gap : 0)), y + gap], [s * (at(b, low) - (b < 1 ? gap : 0)), y + gap],
          [s * (at(b, high) - (b < 1 ? gap : 0)), y + COURSE - gap], [s * (at(a, high) + (a ? gap : 0)), y + COURSE - gap],
        ], 0.12 + rnd(0, 0.035), 1.3, tinted(STONE), 0.05);
      }
    }
    // Dark stone behind the joints.
    p.slab([[s * (inner + 0.05), 0], [s * (REACH - 0.25), 0], [s * (REACH - 2), TOP - 0.05], [s * (inner + 0.05), TOP - 0.05]], 0.3, 1, DEEP);
    p.box(4.9, 0.4, 1.55, [s * 11.05, TOP + 0.2, 0.85], PALE);
    p.box(4.2, 0.34, 1.4, [s * 11.05, TOP + 0.56, 0.86], STONE);

    // Steps that climb toward the top, each around a lit square.
    for (let i = 0; i < 4; i++) {
      const x = s * 11.3;
      const y = 1.75 + i * COURSE * 2;
      const w = 1.12 - i * 0.07;
      const steps: P2[] = [[-w, -0.45], [-w, 0], [-w / 2, 0], [-w / 2, 0.42], [w / 2, 0.42], [w / 2, 0], [w, 0], [w, -0.45]];
      p.strip(steps.map(([dx, dy]): P2 => [x + dx, y + dy]), 0.085, 0.12, carved(1.5, i * 0.2));
      p.box(0.34, 0.34, 0.12, [x, y - 0.12, 0.14], carved(2, i * 0.2), Math.PI / 4);
    }

    // A brass bowl for the fire, with coals.
    p.add(new THREE.CylinderGeometry(1.02, 0.42, 0.6, 18, 1).translate(s * 11.2, TOP + 1.0, BOWL_Z), BRASS);
    p.add(new THREE.TorusGeometry(1.02, 0.07, 6, 24).rotateX(Math.PI / 2).translate(s * 11.2, TOP + 1.3, BOWL_Z), BRASS);
    p.add(new THREE.CylinderGeometry(0.92, 0.92, 0.04, 18).translate(s * 11.2, TOP + 1.29, BOWL_Z), carved(1.3, 0.5));

    // Sand has blown against the foot, behind the glass.
    p.add(new THREE.SphereGeometry(1, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.7, 0.75, 0.42).translate(s * 13.2, -0.04, 0.42), SAND);
  });

  // Lintel and cornice.
  p.slab(mirror([[GW + 1.05, GH + 0.17], [GW + 1.05, GH + 1.5], [0, GH + 1.5]]), 0.07, 1.4, PALE, 0.07);
  p.slab(mirror([[GW + 0.8, GH + 1.52], [GW + 0.8, GH + 2.15], [0, GH + 2.15]]), 0.03, 1.5, STONE);
  for (let i = 2; i <= 8; i++) both((s) => p.strip([[s * i - 0.35, GH + 0.52], [s * i, GH + 1.08], [s * i + 0.35, GH + 0.52]], 0.035, 0.1, carved(1.4, i * 0.1)));
  p.strip([[-1.1, GH + 0.8], [-0.35, GH + 1.12], [0.35, GH + 1.12], [1.1, GH + 0.8], [0.35, GH + 0.48], [-0.35, GH + 0.48], [-1.1, GH + 0.8]], 0.035, 0.1, carved(1.7));

  // The sun: a stone disc with rings of brass and light. The inner ring turns, and the rays stand still.
  const disc = (r: number, deep: number, z: number, look: Look) => p.add(new THREE.CylinderGeometry(r, r, deep, 48).rotateX(Math.PI / 2).translate(0, DISC_Y, z + deep / 2), look);
  const ring = (r: number, thick: number, z: number, look: Look) => p.add(new THREE.TorusGeometry(r, thick, 8, 48).translate(0, DISC_Y, z), look);
  disc(2.35, 0.5, 0.36, STONE);
  ring(2.3, 0.2, 0.42, PALE);
  ring(1.78, 0.08, 0.36, carved(2));
  ring(1.02, 0.11, 0.36, BRASS);
  disc(0.78, 0.12, 0.26, carved(2.2));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    p.box(i % 3 ? 0.11 : 0.2, i % 3 ? 0.34 : 0.46, 0.12, [Math.sin(a) * 1.4, DISC_Y + Math.cos(a) * 1.4, 0.34], carved(1.8, i / 12, 1), -a);
  }
  for (let i = -9; i <= 9; i++) {
    const a = i * 0.185;
    const long = i % 2 ? 1.6 : 1.05;
    const ray: P2[] = [[-0.2, 0], [0.2, 0], [0.05, long], [-0.05, long]];
    p.slab(ray.map(([x, y]): P2 => [x * Math.cos(a) + (y + 2.6) * Math.sin(a), DISC_Y - x * Math.sin(a) + (y + 2.6) * Math.cos(a)]), 0.46, 0.2, BRASS, 0.03);
  }
  return p.done();
}
