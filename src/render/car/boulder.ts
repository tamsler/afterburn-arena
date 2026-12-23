import * as THREE from 'three';
import { CAR } from '../../sim/constants';
import type { Model } from './model';
import { canopy, diffuser, exhaust, floor, mirror, pane, plate, rod, roundLamp, scoop, seam, skirt, splitter, wing } from './parts';
import { Shapes, steps, vec } from './shapes';
import { curve, ribbon, Skin } from './surface';
import { WHEEL } from './wheel';

const F = CAR.wheelZ;

/** An upright rally car: level lines, square shoulders and wide trims around the wheels. */
export const BOULDER = new Skin({
  from: -0.64, to: 0.64,
  centerY: curve([-0.64, 0.155], [-0.2, 0.158], [0.3, 0.158], [0.55, 0.146], [0.64, 0.126]),
  crestX: curve([-0.64, 0.355], [-F, 0.385], [0, 0.368], [F, 0.385], [0.58, 0.375], [0.64, 0.345]),
  crestY: curve([-0.64, 0.158], [-F, 0.176], [-0.15, 0.164], [0.2, 0.164], [F, 0.172], [0.57, 0.154], [0.64, 0.13]),
  waistX: curve([-0.64, 0.4], [-0.6, 0.438], [-F, 0.447], [-0.24, 0.44], [0, 0.424], [0.23, 0.44], [F, 0.447], [0.6, 0.438], [0.64, 0.4]),
  waistY: curve([-0.64, 0.112], [-F, 0.132], [-0.15, 0.115], [0.15, 0.115], [F, 0.13], [0.58, 0.112], [0.64, 0.095]),
  sillX: curve([-0.64, 0.392], [-0.6, 0.433], [-F, 0.443], [-0.23, 0.43], [0, 0.415], [0.23, 0.43], [F, 0.443], [0.6, 0.433], [0.64, 0.392]),
  sillY: curve([-0.64, -0.05], [-0.6, -0.08], [-0.52, -0.145], [0.52, -0.145], [0.64, -0.1]),
  tuck: curve([-0.24, 0], [-0.1, 0.012], [0.1, 0.012], [0.24, 0]),
  sweep: curve([-0.64, 0.05], [-0.56, 0], [0.56, 0], [0.64, -0.08]),
  arches: [{ z: F, y: -0.15, r: 0.195 }, { z: -F, y: -0.15, r: 0.195 }],
});

const CANOPY = canopy(BOULDER, {
  from: -0.632, to: 0.27,
  roof: curve([-0.632, 0.14], [-0.625, 0.17], [-0.6, 0.25], [-0.54, 0.283], [-0.4, 0.291], [-0.05, 0.291], [0.04, 0.279], [0.12, 0.225], [0.2, 0.16], [0.27, 0.11]),
  topX: curve([-0.625, 0.255], [-0.4, 0.272], [0, 0.272], [0.27, 0.25]),
  baseX: curve([-0.625, 0.315], [-0.4, 0.338], [0, 0.338], [0.27, 0.31]),
  edge: 0.07, bulge: 0.012,
});

function details(s: Shapes): void {
  const { top, side } = BOULDER;
  pane(s, CANOPY, (t) => 0.062 - 0.03 * t, (t) => 0.178 - 0.03 * t, [0, 0.46]);
  pane(s, CANOPY, () => -0.225, (t) => -0.01 + 0.2 * (t - 0.5), [0.58, 0.9]);
  pane(s, CANOPY, () => -0.52, () => -0.26, [0.58, 0.9]);
  pane(s, CANOPY, () => -0.614, () => -0.584, [0, 0.42], 0.004);
  // Rails and bars on the roof, and a row of lamps at its front.
  const roof = (z: number, x: number) => vec(x, CANOPY(z, 0.4).p.y, z);
  rod(s, 'dark', roof(-0.5, 0.235).add(vec(0, 0.024, 0)), roof(-0.08, 0.235).add(vec(0, 0.024, 0)), 0.01);
  for (const z of [-0.48, -0.29, -0.1]) {
    s.box('dark', 0.01, 0.034, 0.014, 0.235, roof(z, 0).y + 0.008, z);
    s.box('dark', 0.24, 0.008, 0.014, 0.12, roof(z, 0).y + 0.024, z);
  }
  s.box('dark', 0.24, 0.034, 0.03, 0.12, 0.3, 0.005);
  for (const x of [0.055, 0.165]) roundLamp(s, x, 0.308, 0.034, 0.026);

  scoop(s, top, 0.27, 0.44, BOULDER.across(0.35, 0.09), 0.024);
  seam(s, top, steps(0.25, 0.63, 16).map((z) => [z, BOULDER.across(z, 0.3)]));
  for (const z of [0.17, -0.235]) seam(s, side, steps(0.108, -0.135, 8).map((y) => [z, y]));
  seam(s, top, steps(0.75, 0.97, 4).map((t) => [0.17, t]));
  for (let i = 0; i < 4; i++) s.panel('dark', top, () => 0.5 - i * 0.022, () => 0.511 - i * 0.022, [0.36, 0.56], 0.0016, 1, 5);
  // Guards along the doors, with a line of light above.
  s.slab('dark', side, () => -0.215, () => 0.215, [-0.075, -0.035], 0.008, 1);
  ribbon(s, 'neon', side, steps(-0.2, 0.2, 10).map((z) => [z, -0.02]), 0.0045, 0.0018);
  s.box('dark', 0.012, 0.012, 0.06, 0.43, 0.075, 0.03);
  mirror(s, CANOPY(0.08, 0.82).p, vec(0.392, 0.2, 0.085), 1.15);
}

function nose(s: Shapes): void {
  // Square lamps beside upright slots, behind a guard of tubes.
  const x0 = 0.3;
  s.box('dark', 0.1, 0.08, 0.05, x0, 0.055, 0.607);
  for (const y of [0.021, 0.089]) s.box('lamp', 0.092, 0.0038, 0.004, x0, y, 0.6335);
  s.add('beam', new THREE.PlaneGeometry(0.03, 0.026), new THREE.Matrix4().makeTranslation(x0, 0.055, 0.634));
  for (const x of [x0 - 0.0425, x0 + 0.0425]) s.box('steel', 0.004, 0.064, 0.006, x, 0.055, 0.6335);
  for (let i = 0; i < 4; i++) s.box('steel', 0.016, 0.085, 0.012, 0.028 + i * 0.05, 0.052, 0.615);
  s.box('shade', 0.72, 0.052, 0.05, 0, -0.028, 0.632);
  rod(s, 'steel', vec(0, -0.065, 0.675), vec(0.2, -0.065, 0.672), 0.013);
  rod(s, 'steel', vec(0, 0.02, 0.675), vec(0.125, 0.02, 0.675), 0.013);
  rod(s, 'steel', vec(0.125, 0.022, 0.675), vec(0.165, -0.12, 0.66), 0.013);
  for (const inside of [vec(0, 0, 0.5), vec(0, -0.3, 0.7)]) {
    s.quad('steel', vec(0, -0.07, 0.655), vec(0.2, -0.07, 0.655), vec(0.2, -0.15, 0.56), vec(0, -0.15, 0.56), inside);
  }
  splitter(s, 0.625, 0.0, 0.4);
  // Hooks for towing, in the accent color.
  s.add('accent', new THREE.TorusGeometry(0.015, 0.0045, 5, 12), new THREE.Matrix4().makeTranslation(0.27, -0.055, 0.662));
}

function rear(s: Shapes): void {
  // Tall lights at the corners.
  s.box('tail', 0.034, 0.14, 0.05, 0.342, 0.045, -0.618);
  s.box('dark', 0.038, 0.006, 0.038, 0.342, 0.045, -0.6265);
  exhaust(s);
  diffuser(s);
  wing(s, { y: 0.318, z: -0.595, half: 0.3, chord: 0.13, rise: 0.12 });
  plate(s, 'paint', [[-0.52, 0.275], [-0.52, 0.318], [-0.66, 0.348], [-0.672, 0.335], [-0.665, 0.29], [-0.6, 0.262]], 0.304, 0.01);
  plate(s, 'dark', [[-0.53, 0.27], [-0.545, 0.316], [-0.6, 0.318], [-0.585, 0.255]], 0.15, 0.01);
}

export function buildBoulder(): Model {
  const s = new Shapes();
  s.both(() => {
    BOULDER.build(s, curve([-0.64, 0.0], [-0.2, -0.045], [0.24, -0.045], [0.64, 0.0]));
    BOULDER.buildArches(s, 0.22, 0.026);
    BOULDER.buildEnd(s, true, 0.016, 0.03);
    BOULDER.buildEnd(s, false, 0.016, 0.035);
    s.grid('paint', CANOPY, [...steps(-0.632, -0.52, 8), ...steps(-0.52, 0.27, 12).slice(1)], steps(0, 1, 12));
    details(s);
    nose(s);
    rear(s);
    skirt(s, BOULDER, -0.225, 0.225);
    floor(s, BOULDER);
  });
  return { body: s.meshes(), ...WHEEL, wheelX: CAR.wheelX, fender: 0.115, belly: 0.166 };
}
