import { CAR } from '../../sim/constants';
import type { Model } from './model';
import { canopy, diffuser, exhaust, floor, mirror, pane, plate, seam, skirt, slat, splitter, tailBar, wing } from './parts';
import { Shapes, steps, vec } from './shapes';
import { curve, ribbon, Skin } from './surface';
import { WHEEL } from './wheel';

const F = CAR.wheelZ;

/** A low wedge between tall fenders. */
export const VESPER = new Skin({
  from: -0.645, to: 0.665,
  centerY: curve([-0.645, 0.135], [-0.42, 0.15], [-0.2, 0.15], [0, 0.125], [0.2, 0.085], [F, 0.04], [0.6, -0.012], [0.665, -0.045]),
  crestX: curve([-0.645, 0.29], [-F, 0.345], [-0.2, 0.32], [0, 0.29], [0.2, 0.305], [F, 0.345], [0.56, 0.32], [0.665, 0.22]),
  crestY: curve([-0.645, 0.14], [-0.52, 0.185], [-F, 0.195], [-0.2, 0.16], [0, 0.112], [0.18, 0.108], [0.36, 0.155], [F, 0.158], [0.54, 0.1], [0.62, 0.02], [0.665, -0.04]),
  waistX: curve([-0.645, 0.375], [-0.58, 0.437], [-F, 0.446], [-0.24, 0.437], [0, 0.39], [0.23, 0.436], [F, 0.446], [0.59, 0.432], [0.665, 0.315]),
  waistY: curve([-0.645, 0.08], [-F, 0.118], [-0.2, 0.062], [0, 0.03], [0.2, 0.045], [F, 0.115], [0.55, 0.04], [0.665, -0.062]),
  sillX: curve([-0.645, 0.36], [-0.59, 0.43], [-F, 0.442], [-0.23, 0.43], [0, 0.395], [0.23, 0.43], [F, 0.442], [0.6, 0.43], [0.665, 0.305]),
  sillY: curve([-0.645, -0.05], [-0.6, -0.08], [-0.52, -0.145], [0.5, -0.145], [0.665, -0.14]),
  tuck: curve([-0.24, 0], [-0.06, 0.036], [0.1, 0.032], [0.24, 0]),
  sweep: curve([-0.645, 0.22], [-0.54, 0], [0.575, 0], [0.665, -0.34]),
  arches: [{ z: F, y: -0.15, r: 0.195 }, { z: -F, y: -0.15, r: 0.195 }],
});

const CANOPY = canopy(VESPER, {
  from: -0.56, to: 0.4,
  roof: curve([-0.56, 0.13], [-0.42, 0.195], [-0.24, 0.262], [-0.08, 0.285], [0.04, 0.268], [0.2, 0.178], [0.34, 0.075], [0.4, 0.03]),
  topX: curve([-0.56, 0.08], [-0.3, 0.15], [-0.08, 0.172], [0.1, 0.17], [0.4, 0.11]),
  baseX: curve([-0.56, 0.12], [-0.3, 0.245], [-0.08, 0.275], [0.1, 0.26], [0.4, 0.14]),
});

function glasshouse(s: Shapes): void {
  s.grid('paint', CANOPY, steps(-0.56, 0.4, 30), steps(0, 1, 12));
  // Windshield, side window, and the glass over the engine.
  pane(s, CANOPY, (t) => 0.035 - 0.12 * t * t, (t) => 0.3 - 0.1 * t * t, [0, 0.44], 0.01);
  pane(s, CANOPY, (t) => -0.3 + 0.1 * (1 - t), (t) => -0.045 + 0.29 * (t - 0.5), [0.57, 0.9], 0.009);
  pane(s, CANOPY, (t) => -0.44 + 0.05 * t, (t) => -0.21 - 0.06 * t, [0, 0.4], 0.009);
  for (let i = 0; i < 4; i++) {
    const z = -0.405 + i * 0.045;
    s.slab('paint', CANOPY, () => z, () => z + 0.016, [0, 0.37], 0.009, 8);
  }
}

function lights(s: Shapes): void {
  // Headlight: a dark housing on the front of the fender, with two thin lamps inside.
  const { top } = VESPER;
  s.panel('dark', top, (t) => 0.545 - 0.13 * (t - 0.5), (t) => 0.635 - 0.13 * (t - 0.5), [0.44, 0.9], 0.0018, 10, 14);
  s.panel('lamp', top, (t) => 0.613 - 0.13 * (t - 0.5), (t) => 0.6165 - 0.13 * (t - 0.5), [0.47, 0.87], 0.0045, 1, 14);
  for (const t of [0.52, 0.64, 0.76]) {
    s.panel('beam', top, (b) => 0.568 - 0.13 * (b - 0.5), (b) => 0.594 - 0.13 * (b - 0.5), [t, t + 0.07], 0.004, 2, 3);
  }
}

function details(s: Shapes): void {
  const { top, side } = VESPER;
  // Lines between the panels: hood, door, and engine cover.
  seam(s, top, steps(0.36, 0.63, 24).map((z) => [z, 0.27 - 0.18 * (0.63 - z)]));
  seam(s, top, steps(0, 0.222, 10).map((t) => [0.36 - 0.02 * t, t]));
  seam(s, top, steps(0.56, 0.97, 12).map((t) => [0.2 - 0.03 * t, t]));
  seam(s, top, steps(0.62, 0.97, 12).map((t) => [-0.17 - 0.03 * t, t]));
  seam(s, side, steps(0.028, -0.135, 12).map((y) => [0.168 + 0.12 * (y - 0.03), y]));
  seam(s, top, steps(0, 0.5, 14).map((t) => [-0.575 + 0.03 * t, t]));

  // Vents in the hood and behind the front wheels, each a dark opening with blades.
  s.panel('dark', top, (t) => 0.4 + 0.12 * t, (t) => 0.475 + 0.12 * t, [0.08, 0.19], 0.0014, 6, 4);
  for (let i = 0; i < 3; i++) s.slab('paint', top, (t) => 0.407 + i * 0.024 + 0.12 * t, (t) => 0.419 + i * 0.024 + 0.12 * t, [0.085, 0.185], 0.007, 3);
  for (let i = 0; i < 3; i++) s.panel('dark', top, (t) => 0.315 + i * 0.022 + 0.05 * t, (t) => 0.327 + i * 0.022 + 0.05 * t, [0.5, 0.66], 0.0016, 1, 6);

  // Air intake in the side, ahead of the rear wheel, with a blade across it.
  const slant = (y: number) => 0.45 * (y + 0.03);
  s.panel('dark', side, (y) => -0.205 + slant(y) * 0.6, (y) => -0.09 + slant(y), [-0.075, 0.03], 0.0015, 8, 6);
  s.slab('paint', side, (y) => -0.2 + slant(y) * 0.6, (y) => -0.105 + slant(y), [-0.03, -0.018], 0.014, 1);
  s.panel('neon', side, (y) => -0.088 + slant(y), (y) => -0.083 + slant(y), [-0.07, 0.026], 0.003, 1, 5);

  mirror(s, CANOPY(0.13, 0.72).p, vec(0.322, 0.187, 0.122));
}

function nose(s: Shapes): void {
  // Slats across the grille, and a thin line of light above them.
  ribbon(s, 'neon', VESPER.top, steps(0, 0.86, 24).map((t) => [0.652, t]), 0.0042, 0.0016);
  for (let i = 0; i < 3; i++) slat(s, -0.118 + i * 0.02, 0.293 + i * 0.005, (x) => 0.655 - 0.34 * x * x);
  splitter(s, 0.694, 0.42, 0.375);
  plate(s, 'dark', [[0.624, -0.15], [0.655, -0.15], [0.648, -0.105], [0.628, -0.09]], 0.375, 0.008);
}

function rear(s: Shapes): void {
  tailBar(s, 0.3, (x) => 0.095 - 0.22 * x * x, (x) => -0.647 + 0.22 * x * x);
  exhaust(s);
  diffuser(s);
  // The wing hangs from two curved supports that rise from the deck, between end plates.
  wing(s, { y: 0.318, z: -0.575, half: 0.405, chord: 0.15 });
  plate(s, 'paint', [[-0.49, 0.29], [-0.485, 0.335], [-0.5, 0.352], [-0.655, 0.378], [-0.672, 0.365], [-0.665, 0.275], [-0.65, 0.262], [-0.505, 0.275]], 0.409, 0.009);
  plate(s, 'dark', [[-0.42, 0.13], [-0.5, 0.13], [-0.53, 0.25], [-0.535, 0.305], [-0.545, 0.33], [-0.6, 0.342], [-0.598, 0.352], [-0.535, 0.348], [-0.515, 0.33], [-0.495, 0.26]], 0.17, 0.01);
}

export function buildVesper(): Model {
  const s = new Shapes();
  s.both(() => {
    VESPER.build(s, curve([-0.645, 0.03], [-0.2, 0.0], [0.24, -0.085], [0.665, -0.1]));
    VESPER.buildArches(s, 0.22);
    VESPER.buildEnd(s, true, 0.012, 0.035);
    VESPER.buildEnd(s, false, 0.014, 0.035);
    glasshouse(s);
    lights(s);
    details(s);
    nose(s);
    rear(s);
    skirt(s, VESPER, -0.225, 0.225);
    floor(s, VESPER);
  });
  return { body: s.meshes(), ...WHEEL, wheelX: CAR.wheelX, fender: 0.115, belly: 0.166 };
}
