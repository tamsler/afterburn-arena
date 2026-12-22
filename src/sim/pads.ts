import type { PadState } from './types';

/** One quarter of the layout as [x, z]. Mirroring it across both axes keeps it fair. */
const LARGE: [number, number][] = [[34.5, 15], [20, 42]];
const SMALL: [number, number][] = [
  [0, 11], [0, 24], [0, 38], [11, 0], [24, 0],
  [9, 17], [18, 9], [17, 25], [8, 31], [28, 30], [35.5, 0], [10, 45],
];

function mirror(points: [number, number][], large: boolean): PadState[] {
  const pads: PadState[] = [];
  for (const [x, z] of points) {
    for (const sx of x === 0 ? [1] : [1, -1]) for (const sz of z === 0 ? [1] : [1, -1]) {
      pads.push({ x: x * sx, z: z * sz, large, cooldown: 0 });
    }
  }
  return pads;
}

export const createPads = (): PadState[] => [...mirror(LARGE, true), ...mirror(SMALL, false)];
