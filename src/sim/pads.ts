import { SIZES, type SizeId } from './sizes';
import type { PadState } from './types';

function mirror(points: [number, number][], large: boolean): PadState[] {
  const pads: PadState[] = [];
  for (const [x, z] of points) {
    for (const sx of x === 0 ? [1] : [1, -1]) for (const sz of z === 0 ? [1] : [1, -1]) {
      pads.push({ x: x * sx, z: z * sz, large, cooldown: 0 });
    }
  }
  return pads;
}

export const createPads = (size: SizeId): PadState[] => [...mirror(SIZES[size].largePads, true), ...mirror(SIZES[size].smallPads, false)];
