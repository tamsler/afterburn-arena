import * as THREE from 'three';
import { ARENA } from '../../sim/constants';
import { around, both, mirror, Parts, type Look, type P2 } from './parts';

const { goalHalfWidth: GW } = ARENA;
const DARK: Look = { color: 0x0d1220, metal: 0.85, rough: 0.32 };
const MID: Look = { color: 0x1c2439, metal: 0.8, rough: 0.4 };
/** Pulses run outward from the mouth, from one layer to the next. */
const light = (glow: number, layer: number): Look => ({ kind: 'race', glow, phase: layer * 0.2, wait: layer * 0.11 });

/** Three plates, each standing farther back and reaching farther out than the one before. */
const PLATES: P2[][] = [
  [[9.95, 0], [9.95, 5.4], [10.6, 6.2], [10.6, 7.2], [9.9, 7.75], [5.2, 7.75], [4.4, 8.5], [0, 8.5]],
  [[11.1, 0], [11.1, 4.6], [12, 5.6], [12, 7.9], [10.9, 8.9], [6.4, 8.9], [5.2, 10], [0, 10]],
  [[12.4, 0], [12.4, 3.8], [13.5, 5], [13.5, 8.6], [11.9, 10.2], [7.6, 10.2], [6, 11.7], [0, 11.7]],
];
const BACK = 0.42;

/** Neon: a gate of dark metal whose edges are lit. */
export function neonGate(): THREE.BufferGeometry {
  const p = new Parts();
  PLATES.forEach((plate, i) => {
    const z = 0.1 + i * BACK;
    p.slab(around(plate), z, 0.4, i % 2 ? MID : DARK, 0.04);
    p.strip(mirror(plate.map(([x, y]): P2 => [x ? x - 0.14 : 0, y ? y - 0.14 : 0])), z - 0.035, 0.075, light(1.9 - i * 0.3, i + 1));
  });
  // Seams and vents, seen when driving past.
  both((s) => {
    for (let i = 0; i < 6; i++) p.box(0.46, 0.09, 0.08, [s * 9.52, 0.7 + i * 0.75, 0.1], { ...light(1.4, 0.4), phase: i * 0.16 });
    for (let i = 0; i < 4; i++) p.box(0.06, 0.9, 0.05, [s * 10.55, 0.8 + i * 1.05, 0.1 + BACK], MID);
    for (let i = 0; i < 3; i++) p.box(0.62, 0.05, 0.05, [s * 11.75, 1.1 + i * 0.42, 0.1 + BACK * 2], MID);
    p.box(1.9, 0.12, 0.07, [s * (GW - 1.6), 7.15, 0.09], MID);
  });
  // Arrows over the bar point down into the mouth. Each stands clear of the plate in front.
  for (const [i, y] of [7.05, 8.8, 10.35].entries()) {
    const w = 0.9 + i * 0.3;
    p.strip([[-w, y + 0.9], [0, y], [w, y + 0.9]], 0.02 + i * BACK, 0.16, light(2.5, 0.5 + i));
  }
  return p.done();
}
