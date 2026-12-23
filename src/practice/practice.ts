import { FIELDS } from '../sim/arena';
import { predictBall } from '../sim/ball';
import { createMatch } from '../sim/match';
import type { SizeId } from '../sim/sizes';
import type { ControlInput, MatchState, SimEvent, Team } from '../sim/types';

/** What happens in practice on top of the events of the simulation. */
export type PracticeEvent =
  /** Car and ball were put in their starting places. */
  | { type: 'reset' }
  /** Only the ball was moved. */
  | { type: 'ball' }
  | { type: 'made'; first: boolean }
  | { type: 'missed' }
  /** The last shot of a pack is done. */
  | { type: 'finished' };

export type AnyEvent = SimEvent | PracticeEvent;

/** What free play and training have in common. Car 0 is the player. */
export interface Practice {
  readonly match: MatchState;
  /** Advance by one fixed step. */
  step(input: ControlInput): AnyEvent[];
  /** The first practice control: reset or restart. */
  primary(): AnyEvent[];
  /** The second practice control: bring the ball or skip. */
  secondary(): AnyEvent[];
}

/** A fresh state for one car, so that nothing from before can leak in. */
export const practiceMatch = (size: SizeId): MatchState => createMatch({ practice: true, seed: 1, size });

/**
 * Whose goal the ball will roll or fly into if nobody touches it. This looks further ahead than a
 * match does, because a slow ball creeping toward the goal is not saved yet.
 */
export const headingFor = (m: MatchState): Team | null => predictBall(m.ball, FIELDS[m.config.size], 10, 1200).goal;
