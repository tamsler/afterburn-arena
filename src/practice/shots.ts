/** The set shots of training. The player is blue: the opponent's goal is at +Z, their own at -Z. */

export interface Shot {
  name: string;
  /** Place of the car as x and z, and its heading in degrees: 0 looks along +Z, 90 along +X. */
  car: [number, number, number];
  ball: [number, number, number];
  velocity: [number, number, number];
  /** Seconds for one try. */
  limit: number;
}

export type PackId = 'shooting' | 'aerials' | 'saves';

export interface Pack { id: PackId; name: string; kind: 'shot' | 'aerial' | 'save'; shots: Shot[] }

const shot = (
  name: string, car: Shot['car'], ball: Shot['ball'], velocity: Shot['velocity'], limit: number,
): Shot => ({ name, car, ball, velocity, limit });

const R = 0.93;

export const PACKS: Record<PackId, Pack> = {
  shooting: {
    id: 'shooting', name: 'Shooting', kind: 'shot',
    shots: [
      shot('Standing ball', [0, 6, 0], [0, R, 24], [0, 0, 0], 8),
      shot('From an angle', [21, 8, -28], [12, R, 26], [0, 0, 0], 8),
      shot('Rolling away', [-6, -4, 10], [-4, R, 12], [2, 0, 5], 8),
      shot('Coming at you', [-1, -1, 0], [4, R, 40], [0, 0, -6.5], 8),
      shot('Rolling across', [0, 4, 0], [-24, R, 30], [9, 0, 0], 8),
      shot('Bouncing', [0, -9, 0], [-1, 6.5, 24], [0, 0, 3.5], 8),
      shot('Cross from the corner', [-3, 1, 0], [31, 1.7, 39], [-13, 5, -1], 8),
      shot('On the run', [-24, -10, 0], [-22, R, 8], [4, 0, 9], 8),
    ],
  },
  aerials: {
    id: 'aerials', name: 'Aerials', kind: 'aerial',
    shots: [
      shot('Pop-up', [1, 6, 0], [1, 4, 23], [0, 5.5, 0.5], 8),
      shot('Higher', [0, -2, 0], [3, 4, 25], [0, 7.5, 2.5], 8),
      shot('Drifting away', [0, -8, 0], [0, 5, 22], [0, 7, 3], 8),
      shot('Coming in', [2, -13, 0], [0, 4, 39], [0, 8.5, -4.5], 8),
      shot('From the left', [1, 3, 0], [17, 3, 26], [-4, 9, -1], 8),
      shot('From the right', [-1, 3, 0], [-17, 3, 26], [4, 9, -1], 8),
      shot('High ball', [0, 2, 0], [0, 6, 26], [0, 11, 0], 8),
      shot('Long cross', [-2, 1, 0], [25, 5.5, 35], [-8.5, 11.5, -4.5], 8),
    ],
  },
  saves: {
    id: 'saves', name: 'Saves', kind: 'save',
    shots: [
      shot('Slow roller', [-1, -48, 0], [1, R, -22], [0, 0, -12], 8),
      shot('To one side', [0, -46, 0], [-10, R, -14], [2, 0, -15], 8),
      shot('Waist high', [0, -48, 0], [0, 1.5, -10], [0, 5, -18], 7),
      shot('From the wing', [0, -47, 0], [28, 1.5, -20], [-15, 5, -16], 7),
      shot('Bouncing in', [5, -48, 0], [-4, 7, -12], [1.5, 2, -14], 7),
      shot('Hard and low', [3, -48, 0], [-8, R, 0], [3, 1, -26], 7),
      shot('Under the bar', [-1, -46, 0], [7, 2, -8], [-4, 6.5, -19.5], 7),
      shot('Racing back', [14, -12, 180], [-4, R, -8], [1, 0, -16], 8),
    ],
  },
};
