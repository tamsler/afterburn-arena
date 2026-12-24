import type { SizeId } from './sizes';
import type { Quat, Vec3 } from './math';

/** Blue (0) defends -Z and attacks +Z. Orange (1) defends +Z and attacks -Z. */
export type Team = 0 | 1;
export const attackDir = (team: Team): 1 | -1 => (team === 0 ? 1 : -1);
export const other = (team: Team): Team => (team === 0 ? 1 : 0);

/** What a person or a bot can do. All axes run from -1 to 1. */
export interface ControlInput {
  throttle: number;
  /** Positive is right. */
  steer: number;
  /** Positive is nose up. */
  pitch: number;
  /** Pitch that the key for driving forward asks for as well, or 0. Held through a jump, that key only means throttle. */
  throttlePitch: number;
  /** Positive is right. */
  yaw: number;
  /** Positive is clockwise seen from behind. */
  roll: number;
  jump: boolean;
  boost: boolean;
  slide: boolean;
}

export const neutralInput = (): ControlInput => ({
  throttle: 0, steer: 0, pitch: 0, throttlePitch: 0, yaw: 0, roll: 0, jump: false, boost: false, slide: false,
});

export interface CarState {
  id: number;
  team: Team;
  pos: Vec3;
  vel: Vec3;
  rot: Quat;
  /** World-space angular velocity. */
  spin: Vec3;
  boost: number;
  boosting: boolean;
  supersonic: boolean;
  supersonicGrace: number;

  /** Suspension length per wheel (front left, front right, rear left, rear right). */
  wheels: [number, number, number, number];
  wheelContacts: number;
  grounded: boolean;
  /** Seconds since the car was last grounded. */
  airTime: number;
  groundNormal: Vec3;
  /** Seconds left in which a recent body contact counts, and the normal of that contact. */
  bodyContact: number;
  bodyNormal: Vec3;

  jumpHeld: boolean;
  jumpHold: number;
  jumpDetach: number;
  hasJumped: boolean;
  hasSecond: boolean;
  secondWindow: number;
  dodge: number;
  dodgeAxis: Vec3;
  /** Share of the dodge that is a forward (+) or backward (-) flip. */
  dodgePitch: number;
  /** Angle the whole dodge turns through, chosen so that it ends level, and the part still to go. */
  dodgeTurn: number;
  dodgeLeft: number;
  /** Level attitude the dodge ends in. */
  dodgeEnd: Quat;
  /** After a dodge the car holds itself level until it lands or the player takes over. */
  settling: boolean;
  /** Keys still held from a dodge, or a shared throttle key held from driving on the floor. They count again once released. */
  staleInput: { pitch: number; yaw: number; roll: number };
  recover: number;
  recoverAxis: Vec3;

  sliding: boolean;
  /** Smoothed steering, used for wheel animation and steering feel. */
  steer: number;
  throttle: number;

  demolished: boolean;
  respawn: number;
  hitCooldown: number;
  bumpCooldown: number;
}

export interface BallState {
  pos: Vec3;
  vel: Vec3;
  rot: Quat;
  spin: Vec3;
  /** False from a goal until the next kickoff. */
  active: boolean;
}

export interface PadState { x: number; z: number; large: boolean; cooldown: number }

export interface CarStats { goals: number; shots: number; saves: number; demos: number }

export type Phase = 'countdown' | 'play' | 'goal' | 'replay' | 'overtime' | 'over';

export interface MatchConfig {
  teamSize: 1 | 2;
  /** Length of regulation in seconds. */
  duration: number;
  /** When true, the match waits in the replay phase after a goal until `endReplay` is called. */
  replays: boolean;
  seed: number;
  /** How large the arena is. */
  size: SizeId;
  /**
   * One car alone with the ball. Play starts at once, the clock stands still, and after a goal the
   * match waits in the goal phase until someone puts the ball back.
   */
  practice: boolean;
  /** Keep every tank full. */
  unlimitedBoost: boolean;
}

export interface GoalInfo { team: Team; scorer: number | null; ownGoal: boolean; speed: number }

export interface MatchState {
  config: MatchConfig;
  tick: number;
  rng: number;
  phase: Phase;
  /** Seconds left in the current phase, for the phases that are timed. */
  timer: number;
  /** Seconds left in regulation, or seconds played in overtime. */
  clock: number;
  overtime: boolean;
  score: [number, number];
  cars: CarState[];
  ball: BallState;
  pads: PadState[];
  stats: CarStats[];
  /** Last car of each team to touch the ball since the kickoff. */
  lastTouch: [number | null, number | null];
  lastTouchTeam: Team | null;
  /** The ball has not yet left the middle since the kickoff, so nothing counts as a shot or a save. */
  duel: boolean;
  /** Team whose goal the ball is currently heading into, if any. */
  threat: Team | null;
  /** Car credited with the current shot, so that a goal is not counted as a second shot. */
  shooter: number | null;
  lastGoal: GoalInfo | null;
  winner: Team | null;
}

export type SimEvent =
  | { type: 'kickoff' }
  | { type: 'count'; n: number }
  | { type: 'go' }
  | { type: 'hit'; car: number; strength: number; pos: Vec3; normal: Vec3 }
  | { type: 'bounce'; strength: number; pos: Vec3; normal: Vec3 }
  | { type: 'bump'; a: number; b: number; strength: number; pos: Vec3 }
  | { type: 'jump'; car: number; second: boolean; pos: Vec3; normal: Vec3 }
  | { type: 'dodge'; car: number; pos: Vec3 }
  | { type: 'land'; car: number; strength: number; pos: Vec3; normal: Vec3 }
  | { type: 'pad'; car: number; pad: number; large: boolean }
  | { type: 'demo'; car: number; by: number; pos: Vec3; vel: Vec3 }
  | { type: 'respawn'; car: number; pos: Vec3 }
  | { type: 'shot'; car: number }
  | { type: 'save'; car: number }
  | { type: 'goal'; info: GoalInfo; pos: Vec3 }
  | { type: 'replay' }
  | { type: 'overtime' }
  | { type: 'over'; winner: Team };
