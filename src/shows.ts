/** When the parts of the show after a goal happen, in seconds of game time. What is seen and what is heard both go by this. */

/** Dunes: light climbs the stone at this speed in meters per second, until it reaches the fires at this height. */
export const CLIMB = 13;
export const FIRE_HEIGHT = 11.26;
export const FIRE_WAIT = FIRE_HEIGHT / CLIMB;
/** Seconds after the first burst of fire until the second. */
export const FIRE_AGAIN = 0.8;

/** Seconds until nothing is left of the show after a goal. */
export const SHOW = 3.2;

/** Neon: the light runs from the mouth to the edge of the gate this many times a second. The first run starts with the goal. */
export const LAPS = 1.9;

/** Daylight: the blast reaches the banners after this many seconds. */
export const WHIP = 0.25;
/** The word on the display flashes this many times a second, from the goal until WORD_END. */
export const FLASHES = 2.5;
export const WORD_END = SHOW - 0.6;

/** Aurora: seconds the light needs from both feet of the crown to its middle, and the share of them it spends in the feet. */
export const SWEEP = 1.1;
export const FEET = 0.45;
