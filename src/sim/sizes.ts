/**
 * The sizes an arena can have, in meters. Everything not listed here, such as goals, height and curves,
 * is the same in all of them and stands in `constants.ts`. Places are [x, z].
 */
export interface Size {
  halfWidth: number;
  halfLength: number;
  /** One quarter of the boost pads. Mirroring it across both axes keeps it fair. */
  largePads: [number, number][];
  smallPads: [number, number][];
  /** Respawn spots for blue. Orange uses the same spots turned by 180 degrees. */
  respawns: [number, number][];
}

const sizes = <T extends string>(list: Record<T, Size>) => list;

export const SIZES = sizes({
  standard: {
    halfWidth: 40,
    halfLength: 51,
    largePads: [[34.5, 15], [20, 42]],
    smallPads: [
      [0, 11], [0, 24], [0, 38], [11, 0], [24, 0],
      [9, 17], [18, 9], [17, 25], [8, 31], [28, 30], [35.5, 0], [10, 45],
    ],
    respawns: [[-24, -40], [24, -40], [-28, -34], [28, -34]],
  },
  /** More pads, so that the way from one to the next is about as long as in the standard size. */
  large: {
    halfWidth: 48,
    halfLength: 61,
    largePads: [[42.5, 14], [35, 47], [20, 52]],
    smallPads: [
      [0, 11], [0, 24], [0, 37], [0, 49], [11, 0], [23, 0], [35, 0],
      [9, 17], [18, 9], [30, 10], [17, 25], [29, 22], [8, 31], [26, 36], [14, 41], [10, 55], [41, 31],
    ],
    respawns: [[-24, -50], [24, -50], [-28, -44], [28, -44]],
  },
});

export type SizeId = keyof typeof SIZES;
