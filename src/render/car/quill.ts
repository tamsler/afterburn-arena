import { CAR } from '../../sim/constants';
import type { Model } from './model';
import { canopy, diffuser, exhaust, floor, mirror, pane, plate, rod, seam, skirt, tailBar, wing } from './parts';
import { Shapes, steps, vec } from './shapes';
import { curve, ribbon, Skin } from './surface';
import { WHEEL } from './wheel';

const F = CAR.wheelZ;

/** A slim racer: a needle nose between open front wheels, widening to cover the rear ones. */
export const QUILL = new Skin({
  from: -0.645, to: 0.672,
  centerY: curve([-0.645, 0.125], [-F, 0.165], [-0.2, 0.135], [0, 0.115], [0.2, 0.105], [F, 0.056], [0.6, -0.002], [0.672, -0.045]),
  crestX: curve([-0.645, 0.27], [-F, 0.352], [-0.24, 0.338], [-0.08, 0.3], [0.06, 0.225], [0.2, 0.125], [0.4, 0.085], [0.6, 0.05], [0.672, 0.03]),
  crestY: curve([-0.645, 0.13], [-0.52, 0.18], [-F, 0.194], [-0.24, 0.17], [-0.08, 0.142], [0.06, 0.108], [0.2, 0.09], [F, 0.048], [0.6, -0.008], [0.672, -0.049]),
  waistX: curve([-0.645, 0.365], [-0.58, 0.437], [-F, 0.446], [-0.24, 0.437], [-0.06, 0.4], [0.06, 0.33], [0.17, 0.215], [0.26, 0.165], [F, 0.125], [0.6, 0.075], [0.672, 0.048]),
  waistY: curve([-0.645, 0.07], [-F, 0.118], [-0.2, 0.062], [0, 0.03], [0.2, 0.018], [F, -0.012], [0.6, -0.052], [0.672, -0.072]),
  sillX: curve([-0.645, 0.35], [-0.59, 0.43], [-F, 0.442], [-0.23, 0.43], [-0.06, 0.39], [0.06, 0.315], [0.17, 0.2], [0.26, 0.145], [F, 0.1], [0.6, 0.058], [0.672, 0.038]),
  sillY: curve([-0.645, -0.05], [-0.6, -0.08], [-0.52, -0.145], [0.2, -0.145], [F, -0.125], [0.672, -0.1]),
  tuck: curve([-0.24, 0], [-0.12, 0.02], [0.1, 0.02], [0.3, 0]),
  sweep: curve([-0.645, 0.22], [-0.54, 0], [0.672, 0]),
  arches: [{ z: -F, y: -0.15, r: 0.195 }],
});

/** A bubble like that of a jet, far forward and narrow. */
const CANOPY = canopy(QUILL, {
  from: -0.5, to: 0.32,
  roof: curve([-0.5, 0.145], [-0.38, 0.22], [-0.22, 0.282], [-0.08, 0.282], [0.05, 0.235], [0.18, 0.15], [0.32, 0.07]),
  topX: curve([-0.5, 0.04], [-0.3, 0.085], [-0.1, 0.1], [0.06, 0.09], [0.32, 0.045]),
  baseX: curve([-0.5, 0.07], [-0.3, 0.15], [-0.1, 0.172], [0.06, 0.15], [0.32, 0.06]),
  edge: 0.16, bulge: 0.012,
});

function details(s: Shapes): void {
  const { top, side } = QUILL;
  // One long pane over the driver, and a painted hoop behind it.
  pane(s, CANOPY, (t) => -0.155 + 0.05 * t, (t) => 0.205 - 0.09 * t * t, [0, 0.86]);
  pane(s, CANOPY, (t) => -0.34 + 0.06 * (1 - t), (t) => -0.2 + 0.04 * t, [0.55, 0.88]);
  // Openings in the front of the side pods, with a blade.
  s.panel('dark', side, (y) => 0.035 + 0.2 * (y + 0.05), (y) => 0.148 + 0.2 * (y + 0.05), [-0.105, 0.008], 0.0015, 8, 6);
  s.slab('paint', side, () => 0.045, () => 0.145, [-0.055, -0.045], 0.012, 1);
  for (let i = 0; i < 4; i++) s.panel('dark', top, (t) => -0.13 - i * 0.026 + 0.08 * t, (t) => -0.117 - i * 0.026 + 0.08 * t, [0.62, 0.84], 0.0016, 1, 5);
  ribbon(s, 'neon', side, steps(-0.2, 0.0, 10).map((z) => [z, 0.012 + 0.1 * (z + 0.2) * -1]), 0.0045, 0.0018);
  seam(s, top, steps(0, 0.97, 16).map((t) => [0.33 - 0.03 * t, t]));
  seam(s, top, steps(0, 0.97, 16).map((t) => [0.56 - 0.02 * t, t]));
  seam(s, top, steps(0.4, 0.97, 12).map((t) => [-0.24, t]));
  // Light along both edges of the nose.
  ribbon(s, 'neon', top, steps(0.34, 0.55, 12).map((z) => [z, 0.72]), 0.0045, 0.0016);
  s.panel('dark', top, () => 0.572, () => 0.654, [0.5, 0.98], 0.0016, 6, 6);
  s.panel('lamp', top, () => 0.582, () => 0.646, [0.62, 0.8], 0.0036, 6, 3);
  mirror(s, CANOPY(0.07, 0.8).p, vec(0.222, 0.17, 0.075), 0.8);
}

function front(s: Shapes): void {
  // Arms that carry the open wheels, each a triangle above and one below, and the upright they end in.
  const [high, low] = [vec(0.297, -0.122, F), vec(0.297, -0.185, F)];
  rod(s, 'dark', vec(0.1, 0.0, 0.31), high, 0.011, 0.018);
  rod(s, 'dark', vec(0.08, -0.015, 0.5), high, 0.011, 0.018);
  rod(s, 'dark', vec(0.09, -0.105, 0.31), low, 0.011, 0.018);
  rod(s, 'dark', vec(0.07, -0.095, 0.5), low, 0.011, 0.018);
  rod(s, 'steel', vec(0.09, -0.02, F), low, 0.008);
  s.box('dark', 0.014, 0.075, 0.026, 0.297, -0.155, F);
  // A wing under the nose, with end plates.
  wing(s, { y: -0.13, z: 0.655, half: 0.405, chord: 0.07, rise: 0.3, light: false });
  plate(s, 'paint', [[0.62, -0.148], [0.622, -0.075], [0.666, -0.085], [0.692, -0.13], [0.688, -0.148]], 0.408, 0.009);
  plate(s, 'dark', [[0.61, -0.13], [0.6, -0.075], [0.65, -0.075], [0.665, -0.13]], 0.03, 0.008);
}

function rear(s: Shapes): void {
  tailBar(s, 0.2, (x) => 0.099 - 0.3 * x * x, (x) => -0.647 + 0.22 * x * x);
  exhaust(s);
  diffuser(s);
  wing(s, { y: 0.312, z: -0.57, half: 0.385, chord: 0.17 });
  plate(s, 'paint', [[-0.47, 0.325], [-0.655, 0.375], [-0.675, 0.365], [-0.675, 0.235], [-0.64, 0.215], [-0.49, 0.285]], 0.389, 0.009);
  plate(s, 'dark', [[-0.5, 0.12], [-0.53, 0.31], [-0.6, 0.325], [-0.6, 0.12]], 0.1, 0.01);
}

export function buildQuill(): Model {
  const s = new Shapes();
  s.both(() => {
    QUILL.build(s, curve([-0.645, 0.02], [-0.2, -0.01], [0.1, -0.07], [0.672, -0.085]));
    QUILL.buildArches(s, 0.22);
    QUILL.buildEnd(s, true, 0.008, 0.02);
    QUILL.buildEnd(s, false, 0.014, 0.035);
    s.grid('paint', CANOPY, steps(-0.5, 0.32, 34), steps(0, 1, 12));
    details(s);
    front(s);
    rear(s);
    skirt(s, QUILL, -0.225, 0.04);
    floor(s, QUILL);
  });
  // A fin from the canopy to the wing, on the center line.
  plate(s, 'paint', [[-0.2, 0.26], [-0.3, 0.325], [-0.52, 0.335], [-0.56, 0.3], [-0.6, 0.13], [-0.4, 0.13]], 0, 0.012);
  return { body: s.meshes(), ...WHEEL, wheelX: CAR.wheelX, fender: 0.115, belly: 0.2 };
}
