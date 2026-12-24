/**
 * Every tuning number for the simulation lives here.
 * Units are meters, seconds and radians. Accelerations are per unit mass.
 */

export const TICK_RATE = 120;
export const DT = 1 / TICK_RATE;
export const GRAVITY = 6.5;

/** What is the same in arenas of every size. Width and length are in `sizes.ts`. */
export const ARENA = {
  height: 20,
  /** How much the 45-degree corners cut off each end of the rectangle. */
  cornerCut: 13,
  /** Radius that rounds the vertical corner edges. */
  cornerRadius: 8,
  /** Radius of the curve joining walls to floor and ceiling. */
  curve: 4,
  goalHalfWidth: 9,
  goalHeight: 6.4,
  goalDepth: 8.5,
  goalCurve: 2,
  /** Distance from the post over which the floor curve grows to full size. */
  goalTaper: 5,
};

export const BALL = {
  radius: 0.93,
  mass: 30,
  maxSpeed: 60,
  restitution: 0.6,
  friction: 0.35,
  airDrag: 0.03,
  rollDrag: 0.14,
};

export const CAR = {
  mass: 180,
  half: { x: 0.43, y: 0.19, z: 0.62 },
  /** The body box sits a little above the center of mass. */
  boxOffsetY: 0.06,
  wheelX: 0.36,
  wheelZ: 0.42,
  wheelRadius: 0.17,
  /** Longest suspension reach, measured from the center of mass. */
  rayLength: 0.36,
  spring: 90,
  damper: 7,
  inertia: { x: 0.16, y: 0.2, z: 0.09 },

  maxSpeed: 23,
  /** Speed at which throttle alone stops accelerating the car. */
  cruiseSpeed: 14.2,
  throttleAccel: 16,
  throttleAccelAtCruise: 1.6,
  brakeAccel: 34,
  coastDecel: 5.2,
  boostAccel: 9.9,
  airThrottleAccel: 0.7,
  /** How fast boost swings the flight path left or right toward the nose, per second. */
  airSteer: 2.4,

  /** [speed, turning curvature] pairs. Higher speed turns wider. */
  turn: [[0, 0.68], [5, 0.41], [10, 0.24], [15, 0.145], [18, 0.112], [23, 0.088]] as const,
  turnResponse: 20,
  slideTurnScale: 1.7,
  slideTurnResponse: 8,
  grip: 14,
  slideGrip: 1.5,

  /** Force holding a moving car to walls and ceiling, as a multiple of gravity. */
  stickForce: 2,
  stickMinSpeed: 3,
  stickFullSpeed: 9,
  /** Added to it at top speed off the floor, so that the bounce out of a curve cannot throw the car off. */
  stickFast: 3,

  jumpSpeed: 3,
  jumpHoldAccel: 14,
  jumpHoldTime: 0.2,
  secondJumpWindow: 1.25,
  /** Suspension is ignored this long after a jump so that it cannot pull the car back. */
  jumpDetach: 0.12,

  dodgeDeadzone: 0.45,
  dodgeSpeed: 5.4,
  dodgeTime: 0.65,
  /** Part of the dodge during which vertical speed is damped. */
  dodgeFlatFrom: 0.12,
  dodgeFlatRate: 7,
  /** A flip needs this much height to turn without touching the ground. Low ones get a hop. */
  dodgeClearance: 1.05,
  dodgeHop: 3.4,
  /** Lowest height at which a flip starts to turn. Below it, the hop comes first. */
  dodgeTurnHeight: 0.7,
  dodgeHoverRate: 30,
  /** Fastest turn during a dodge. */
  dodgeMaxSpin: 16,
  /** How fast tilt is corrected during and after a dodge. */
  levelRate: 12,
  /** Above this height, new pitch or roll input after a dodge takes over from self-leveling. */
  settleHeight: 3.5,

  pitchAccel: 13,
  yawAccel: 9.5,
  rollAccel: 34,
  pitchDamp: 3.2,
  yawDamp: 2.4,
  rollDamp: 4.6,
  maxSpin: 5.5,

  recoverSpeed: 2.7,
  recoverTime: 0.55,

  bodyRestitution: 0.1,
  bodyFriction: 0.25,
};

export const HIT = {
  /** Extra kick given to the ball on top of the rigid-body impulse, by relative speed. */
  curve: [[0, 0], [2, 0.35], [6, 0.62], [23, 0.54], [46, 0.32]] as const,
  /** Vertical part of the kick direction is scaled by this, so hits stay lower. */
  lift: 0.3,
  /** Part of the kick direction along the car's nose that is removed, so hits steer more. */
  noseReduction: 0.3,
  /** Seconds before the same car can add another kick. */
  cooldown: 0.1,
};

export const BUMP = { restitution: 0.25, minSpeed: 5, push: 0.45, lift: 0.22, cooldown: 0.25 };

export const BOOST = {
  max: 100,
  kickoff: 33,
  drain: 33.3,
  small: { amount: 12, respawn: 4, radius: 1.5 },
  large: { amount: 100, respawn: 10, radius: 2.2 },
  pickupHeight: 1.7,
};

export const SUPERSONIC = { enter: 22, stay: 21, grace: 1 };

export const DEMO = { respawn: 3 };

export const MATCH = {
  countdown: 3,
  celebration: 2.6,
  duration: 300,
  overtimeIntro: 2.2,
  goalBlastRadius: 26,
  goalBlastSpeed: 17,
  /** Until the ball is this far from the center after a kickoff, touches are a duel for it, not shots or saves. */
  kickoffRadius: 5,
};
