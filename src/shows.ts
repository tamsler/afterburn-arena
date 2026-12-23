/** When the parts of the show after a goal happen, in seconds of game time. What is seen and what is heard both go by this. */

/** Dunes: light climbs the stone at this speed in meters per second, until it reaches the fires at this height. */
export const CLIMB = 13;
export const FIRE_HEIGHT = 11.26;
export const FIRE_WAIT = FIRE_HEIGHT / CLIMB;
/** Seconds after the first burst of fire until the second. */
export const FIRE_AGAIN = 0.8;
