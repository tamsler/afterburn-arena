import * as THREE from 'three';
import { ARENA } from '../../sim/constants';
import { around, both, dice, Parts, type Look, type P3 } from './parts';

const { goalHeight: GH } = ARENA;
const ROCK_Z = 0.3;
const ROCK: Look = { color: 0x333e4d, rough: 0.92, metal: 0.05 };

/** Seconds from one end of the crown to its middle, while the crystals flash one after the other. */
const SWEEP = 1.1;
/** How far along the crown something is: 0 at the feet on both sides, and 1 at the top of the middle. */
const along = (x: number, y: number) => {
  const foot = Math.min(y / 7, 1) * 0.45;
  return y < 6.5 ? foot : 0.45 + 0.55 * (1 - Math.min(Math.abs(x) / 10.5, 1));
};
/** Places from which snow falls once the crystals there have flashed, in goal space. */
export const SNOW: readonly { at: P3; wait: number }[] = [-10.5, -7.5, -4.5, -1.5, 1.5, 4.5, 7.5, 10.5].map((x) => ({
  at: [x, 8.2 + 2.2 * (1 - Math.abs(x) / 12), 0.1], wait: 0.1 + SWEEP * along(x, 8),
}));

/** Aurora: a crown of ice crystals that glow from within, growing out of dark rock. */
export function iceCrown(): THREE.BufferGeometry {
  const p = new Parts();
  const rnd = dice(5);
  /** A six-sided crystal with a slanted point. Its root is lit. */
  const crystal = (x: number, y: number, lean: number, h: number, r: number) => {
    // Far enough back that the root stays inside the rock.
    const z = ROCK_Z + 0.04 + r * 1.02 + rnd(0, 0.12);
    const [spin, tilt] = [rnd(0, 1), rnd(0, 0.04)];
    const body = new THREE.CylinderGeometry(r, r * 0.76, h, 6, 3).translate(0, h / 2, 0);
    const tip = new THREE.CylinderGeometry(r * 0.02, r, r * 2.3, 6, 1).translate(0, h + r * 1.15, 0);
    // The point sits off center, as in real crystals.
    const [dx, dz] = [rnd(-0.35, 0.35) * r, rnd(-0.2, 0.2) * r];
    const pos = tip.getAttribute('position');
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > h + r) pos.setXYZ(i, pos.getX(i) + dx, pos.getY(i), pos.getZ(i) + dz);
    const long = h + r * 2.3;
    const look: Look = {
      color: 0x2c3742, rough: 0.12, metal: 0.08, kind: 'ice', phase: rnd(0, 1), wait: SWEEP * along(x, y),
      glow: (v) => { const up = Math.hypot(v.x - x, v.y - y) / long; return 1.7 * Math.max(0, 1 - up) ** 2.4 + 0.03; },
    };
    for (const part of [body, tip]) {
      const flat = part.rotateY(spin).rotateX(tilt).rotateZ(-lean).translate(x, y, z).toNonIndexed();
      flat.computeVertexNormals();
      p.add(flat, look);
    }
  };

  p.slab(around([[10.3, 0], [10, 3], [10.4, 6], [9.8, 7.4], [6, 7.1], [3, 7.5], [0, 7.2]]), ROCK_Z, 1.1, ROCK, 0.05);
  both((s) => {
    for (const [x, y, lean, h, r] of [
      [10.2, 0, 0.42, 3, 0.5], [11.2, 0, 0.62, 2, 0.42], [9.9, 0.4, 0.2, 5, 0.55], [10.9, 0.2, 0.3, 4.4, 0.62], [12.1, 0, 0.5, 3, 0.5],
      [10.1, 3.6, 0.34, 4.4, 0.5], [10.4, 5.2, 0.5, 4.6, 0.62], [9.8, 6.7, 0.3, 4.7, 0.62], [9, 6.9, 0.16, 3.4, 0.5], [10.4, 6.4, 0.85, 3, 0.42],
    ]) crystal(s * x, y, s * lean, h, r);
    for (const [x, lean, h, r] of [[7.6, 0.2, 2.2, 0.42], [6.5, 0.1, 1.3, 0.34], [5.4, 0.16, 1.7, 0.4], [4.2, 0.12, 1.1, 0.34], [3.2, 0.14, 2.3, 0.44], [2.1, 0.1, 3, 0.5], [1, 0.04, 4.1, 0.58]]) crystal(s * x, GH + 0.4, s * lean, h, r);
    for (let i = 0; i < 9; i++) crystal(s * rnd(0.4, 8.8), GH + 0.5, s * rnd(-0.5, 0.6), rnd(0.4, 0.9), rnd(0.12, 0.22));
  });
  crystal(0, GH + 0.5, 0, 5.3, 0.74);
  // Icicles hang from the rock in front of it, above the lit edge.
  for (let i = 0; i < 26; i++) {
    const long = rnd(0.2, 0.55);
    p.add(new THREE.ConeGeometry(rnd(0.05, 0.1), long, 6).rotateX(Math.PI).translate(rnd(-8.8, 8.8), GH + 0.78 - long / 2, 0.24), { color: 0x9fc0dc, rough: 0.1, kind: 'ice', glow: 0.25, phase: rnd(0, 1), wait: 0.2 });
  }
  return p.done();
}
