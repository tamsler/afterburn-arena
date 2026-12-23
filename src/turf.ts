import type { Vec3 } from './sim/math';

/** Which ground is turf and what reaches it. What is seen and what is heard both go by this. */

/** How upright the direction away from the ground must be. Steeper than this it is the glass of a wall. */
export const FLOOR = 0.97;

/** Whether something that touches the ground here, with this direction away from it, touches turf. */
export const onTurf = (pos: Vec3, normal: Vec3): boolean => normal.y > FLOOR && pos.y < 1.5;

/** What a car does to the turf at the moment, each from 0 to 1. */
export interface Soil {
  /** How hard its tires tear it. */
  tear: number;
  /** How strongly its boost flame blows on it. */
  flame: number;
}
