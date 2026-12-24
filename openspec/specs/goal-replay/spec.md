# goal-replay Specification

## Purpose

Defines the short cinematic replay shown after each goal so players can enjoy how it was scored.

## Requirements

### Requirement: Replay after a goal
In a match against bots, the game SHALL play back the final seconds before each goal, except for the goal that ends an overtime match. Free play, training and matches between two people SHALL have no replays.

#### Scenario: Goal in regulation
- **WHEN** a goal is scored and its celebration ends
- **THEN** a replay shows the build-up and the ball crossing the line

#### Scenario: Goal soon after kickoff
- **WHEN** a goal is scored only a second or two after a kickoff
- **THEN** the replay starts at that kickoff and shows nothing from before it

#### Scenario: Goal in practice
- **WHEN** a goal is scored in free play or training
- **THEN** play goes on without a replay

#### Scenario: Goal between two people
- **WHEN** a goal is scored in a match between two people and its celebration ends
- **THEN** the next kickoff begins for both without a replay

### Requirement: Faithful playback
The replay SHALL show the same car and ball movement, boost, hits and demolitions that happened in play.

#### Scenario: Scorer boosted
- **WHEN** the scorer was boosting before the shot
- **THEN** the replay shows the boost trail at the same moments

### Requirement: Cinematic presentation
The replay SHALL use its own camera angles, slow down around the shot and the goal, and be clearly marked as a replay.

#### Scenario: Watching a replay
- **WHEN** a replay plays
- **THEN** the view differs from the chase camera, a replay label names the scorer, and the goal is shown in slow motion

### Requirement: Skipping
The player SHALL be able to skip a replay at any time.

#### Scenario: Skip
- **WHEN** the player presses jump, on whatever control it is, or Enter during a replay
- **THEN** the replay ends and the next kickoff begins
