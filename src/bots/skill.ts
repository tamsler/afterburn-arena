export type Difficulty = 'rookie' | 'pro' | 'ace';

/** What separates the difficulty levels. Physics and controls are the same for all of them. */
export interface Skill {
  /** Seconds between decisions, which acts as reaction time. */
  reaction: number;
  /** Largest error in the direction of a shot, in radians. */
  aimError: number;
  topSpeed: number;
  /**
   * Longest random delay before setting off at kickoff. This matters more than any other number
   * here: the car that loses the race to the ball often concedes.
   */
  kickoffDelay: number;
  /** Falls back to defend when an opponent will reach the ball this many seconds sooner. */
  patience: number;
  /** Spends boost on every run at the ball and back to defend, not only on urgent ones. */
  hustle: boolean;
  /** Boost is only spent on speed while the tank is above this. */
  boostReserve: number;
  /** Flips into the ball for extra power. */
  dodgeHits: boolean;
  /** Highest ball the bot will jump for. */
  jumpHeight: number;
  /** Highest ball the bot will fly to; 0 means it never does. */
  aerialHeight: number;
}

export const SKILLS: Record<Difficulty, Skill> = {
  rookie: {
    reaction: 0.4, aimError: 0.38, topSpeed: 12.5, kickoffDelay: 0.6, patience: 3, hustle: false,
    boostReserve: 70, dodgeHits: false, jumpHeight: 1.7, aerialHeight: 0,
  },
  pro: {
    reaction: 0.25, aimError: 0.24, topSpeed: 18.5, kickoffDelay: 0.35, patience: 0.9, hustle: false,
    boostReserve: 35, dodgeHits: true, jumpHeight: 2.8, aerialHeight: 0,
  },
  ace: {
    reaction: 0.07, aimError: 0.04, topSpeed: 23, kickoffDelay: 0, patience: 3, hustle: true,
    boostReserve: 15, dodgeHits: true, jumpHeight: 3.4, aerialHeight: 13,
  },
};
