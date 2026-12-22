# Spec Delta

## MODIFIED Requirements

### Requirement: Replay after a goal
In a match, the game SHALL play back the final seconds before each goal, except for the goal that ends an overtime match. Free play and training SHALL have no replays.

#### Scenario: Goal in regulation
- **WHEN** a goal is scored and its celebration ends
- **THEN** a replay shows the build-up and the ball crossing the line

#### Scenario: Goal soon after kickoff
- **WHEN** a goal is scored only a second or two after a kickoff
- **THEN** the replay starts at that kickoff and shows nothing from before it

#### Scenario: Goal in practice
- **WHEN** a goal is scored in free play or training
- **THEN** play goes on without a replay
