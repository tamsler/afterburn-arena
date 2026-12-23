import { CAR } from '../../sim/constants';
import type { Model } from './model';
import { canopy, diffuser, exhaust, floor, mirror, pane, plate, roundLamp, scoop, seam, skirt, slat, splitter, wing } from './parts';
import { Shapes, steps, vec } from './shapes';
import { curve, ribbon, Skin } from './surface';
import { WHEEL } from './wheel';

const F = CAR.wheelZ;

/** A blunt muscle car: a long, level hood, a tall grille and wide hips. */
export const BRUIN = new Skin({
  from: -0.64, to: 0.655,
  centerY: curve([-0.64, 0.155], [-F, 0.168], [-0.1, 0.15], [0.2, 0.146], [F, 0.142], [0.58, 0.122], [0.655, 0.09]),
  crestX: curve([-0.64, 0.315], [-F, 0.36], [-0.15, 0.335], [0.15, 0.33], [F, 0.362], [0.6, 0.345], [0.655, 0.31]),
  crestY: curve([-0.64, 0.158], [-0.52, 0.185], [-F, 0.192], [-0.15, 0.156], [0.15, 0.15], [F, 0.162], [0.58, 0.132], [0.655, 0.094]),
  waistX: curve([-0.64, 0.385], [-0.58, 0.438], [-F, 0.447], [-0.24, 0.438], [0, 0.402], [0.23, 0.437], [F, 0.447], [0.6, 0.437], [0.655, 0.385]),
  waistY: curve([-0.64, 0.1], [-F, 0.124], [-0.2, 0.08], [0, 0.066], [0.2, 0.08], [F, 0.12], [0.58, 0.085], [0.655, 0.055]),
  sillX: curve([-0.64, 0.375], [-0.59, 0.432], [-F, 0.443], [-0.23, 0.432], [0, 0.402], [0.23, 0.432], [F, 0.443], [0.6, 0.433], [0.655, 0.375]),
  sillY: curve([-0.64, -0.05], [-0.6, -0.08], [-0.52, -0.145], [0.655, -0.142]),
  tuck: curve([-0.24, 0], [-0.08, 0.03], [0.1, 0.03], [0.24, 0]),
  sweep: curve([-0.64, 0.08], [-0.54, 0], [0.54, 0], [0.655, -0.16]),
  arches: [{ z: F, y: -0.15, r: 0.195 }, { z: -F, y: -0.15, r: 0.195 }],
});

/** A roof that falls in one line to the tail. */
const CANOPY = canopy(BRUIN, {
  from: -0.61, to: 0.34,
  roof: curve([-0.61, 0.15], [-0.5, 0.195], [-0.3, 0.262], [-0.12, 0.288], [0.02, 0.282], [0.14, 0.222], [0.25, 0.15], [0.34, 0.1]),
  topX: curve([-0.61, 0.15], [-0.3, 0.2], [-0.1, 0.212], [0.05, 0.208], [0.34, 0.17]),
  baseX: curve([-0.61, 0.22], [-0.3, 0.292], [-0.08, 0.3], [0.1, 0.292], [0.34, 0.23]),
  edge: 0.1,
});

function details(s: Shapes): void {
  const { top, side } = BRUIN;
  pane(s, CANOPY, (t) => 0.045 - 0.1 * t * t, (t) => 0.205 - 0.08 * t * t, [0, 0.45]);
  pane(s, CANOPY, (t) => -0.31 + 0.12 * (1 - t), (t) => -0.03 + 0.24 * (t - 0.5), [0.58, 0.9]);
  pane(s, CANOPY, (t) => -0.505 + 0.02 * t, (t) => -0.265 - 0.03 * t, [0, 0.4]);
  for (let i = 0; i < 5; i++) { const z = -0.48 + i * 0.043; s.slab('dark', CANOPY, () => z, () => z + 0.02, [0, 0.37], 0.009, 5); }
  // A pair of stripes from nose to tail, in the darker shade.
  const stripe = (on: typeof top, from: number, to: number, x: (z: number) => [number, number], lift = 0.0012) => s.grid('shade', (z, k) => {
    const [a, b] = x(z);
    const { p, n } = on(z, a + (b - a) * k);
    return { p: p.clone().addScaledVector(n, lift), n };
  }, steps(from, to, 8), [0, 0.5, 1]);
  const between = (z: number): [number, number] => [BRUIN.across(z, 0.03), BRUIN.across(z, 0.085)];
  stripe(top, 0.45, 0.65, between);
  stripe(top, 0.25, 0.45, (z) => [Math.max(BRUIN.across(z, 0.03), 0), BRUIN.across(z, 0.085)]);
  stripe(top, -0.638, -0.58, between);
  stripe(CANOPY, -0.245, 0.03, () => [0.075, 0.215]);
  scoop(s, top, 0.235, 0.43, BRUIN.across(0.33, 0.1), 0.034);

  seam(s, top, steps(0.27, 0.645, 20).map((z) => [z, BRUIN.across(z, 0.285)]));
  seam(s, top, steps(0.6, 0.97, 10).map((t) => [0.19 - 0.02 * t, t]));
  seam(s, top, steps(0.6, 0.97, 10).map((t) => [-0.18 - 0.02 * t, t]));
  seam(s, side, steps(0.058, -0.135, 12).map((y) => [0.17 + 0.05 * (y - 0.05), y]));
  seam(s, side, steps(0.058, -0.135, 12).map((y) => [-0.2 + 0.05 * (y - 0.05), y]));
  // Three gills behind the front wheel, and a line of light along the door.
  for (let i = 0; i < 3; i++) s.panel('dark', side, (y) => 0.105 + i * 0.022 + 0.3 * y, (y) => 0.117 + i * 0.022 + 0.3 * y, [-0.03, 0.035], 0.0015, 1, 4);
  ribbon(s, 'neon', side, steps(-0.17, 0.08, 10).map((z) => [z, 0.002]), 0.0045, 0.0018);
  mirror(s, CANOPY(0.1, 0.8).p, vec(0.345, 0.198, 0.1));
}

function nose(s: Shapes): void {
  // Round lamps at both ends of a tall grille, over a bumper that crosses it.
  roundLamp(s, 0.292, 0.03, 0.652, 0.038);
  roundLamp(s, 0.208, 0.03, 0.655, 0.03);
  const z = (x: number) => 0.647 - 0.16 * x * x;
  for (let i = 0; i < 3; i++) slat(s, 0.01 + i * 0.018, 0.189, z, 0.004);
  for (let i = 0; i < 2; i++) slat(s, -0.115 + i * 0.022, 0.359 + i * 0.006, z, 0.004);
  const bumper = (y: number, out: number) => (x: number) => vec(x, y, 0.655 - 0.16 * x * x + out);
  const rows = [bumper(-0.032, -0.02), bumper(-0.034, 0.012), bumper(-0.05, 0.018), bumper(-0.066, 0.012), bumper(-0.068, -0.02)];
  const xs = steps(0, 0.37, 8);
  for (let i = 0; i < xs.length - 1; i++) for (let k = 0; k < rows.length - 1; k++) {
    s.quad('paint', rows[k](xs[i]), rows[k](xs[i + 1]), rows[k + 1](xs[i + 1]), rows[k + 1](xs[i]), vec(xs[i], -0.05, 0.6));
  }
  const end = rows.map((row) => row(0.37));
  for (let k = 1; k < end.length - 1; k++) s.flat('paint', end[0], end[k], end[k + 1], vec(0, -0.05, 0.6));
  splitter(s, 0.684, 0.16, 0.4);
}

function rear(s: Shapes): void {
  // Three upright lights on each side, outside the exhausts.
  for (let i = 0; i < 3; i++) s.box('tail', 0.026, 0.085, 0.05, 0.226 + i * 0.041, 0.05, -0.62);
  exhaust(s);
  diffuser(s);
  // A low spoiler across the tail.
  wing(s, { y: 0.222, z: -0.596, half: 0.37, chord: 0.12, rise: 0.3 });
  plate(s, 'paint', [[-0.535, 0.2], [-0.53, 0.225], [-0.65, 0.272], [-0.665, 0.262], [-0.655, 0.195]], 0.374, 0.01);
  plate(s, 'dark', [[-0.555, 0.13], [-0.555, 0.222], [-0.635, 0.228], [-0.63, 0.13]], 0.26, 0.012);
}

export function buildBruin(): Model {
  const s = new Shapes();
  s.both(() => {
    BRUIN.build(s, curve([-0.64, 0.0], [-0.2, -0.045], [0.24, -0.07], [0.655, -0.075]));
    BRUIN.buildArches(s, 0.22, 0.015);
    BRUIN.buildEnd(s, true, 0.016, 0.035);
    BRUIN.buildEnd(s, false, 0.016, 0.035);
    s.grid('paint', CANOPY, steps(-0.61, 0.34, 26), steps(0, 1, 12));
    details(s);
    nose(s);
    rear(s);
    skirt(s, BRUIN, -0.225, 0.225);
    floor(s, BRUIN);
  });
  return { body: s.meshes(), ...WHEEL, wheelX: CAR.wheelX, fender: 0.115, belly: 0.166 };
}
