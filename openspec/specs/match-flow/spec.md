# match-flow Specification

## Purpose

Defines how a match runs from kickoff to result, including modes, clock, scoring, overtime and rematch.

## Requirements

### Requirement: Match modes
The game SHALL offer 1v1 and 2v2, with the player in one car and bots in all others. When it comes from a server on the local network, it SHALL also offer 1v1 between two people, without bots.

#### Scenario: Starting 2v2
- **WHEN** the player starts a 2v2 match
- **THEN** the player has one bot teammate and faces two bot opponents

#### Scenario: Two people
- **WHEN** two people start a match against each other
- **THEN** each drives one car, and there are no others

### Requirement: Kickoff
Each kickoff SHALL place the ball at the center and the cars in mirrored positions, and hold the cars still during a 3-second countdown.

#### Scenario: Countdown
- **WHEN** a kickoff begins
- **THEN** a 3-2-1 countdown is shown and cars cannot move until it ends

#### Scenario: Fair positions
- **WHEN** cars are placed for a kickoff
- **THEN** both teams are at equal distances from the ball

### Requirement: Match clock
A match SHALL last 5 minutes by default, and the clock SHALL run only while the ball is in play.

#### Scenario: Clock stopped
- **WHEN** a countdown, goal celebration, replay or pause is active
- **THEN** the clock does not advance

### Requirement: Clock reaching zero
When the clock reaches zero, play SHALL continue until the ball touches the ground, comes to rest or a goal is scored.

#### Scenario: Ball in the air
- **WHEN** the clock reaches zero with the ball in the air
- **THEN** play continues, and a goal scored before the ball lands counts

#### Scenario: Ball lands with a leader
- **WHEN** the ball touches the ground after the clock reaches zero and one team leads
- **THEN** the match ends and that team wins

#### Scenario: Ball resting against a wall

- **WHEN** the clock is at zero and the ball has come to rest on the curve below a wall
- **THEN** regulation ends as if the ball had touched the ground

### Requirement: Goals
A goal SHALL add one to the scoring team's score, name the scorer, and lead to a new kickoff.

#### Scenario: Goal scored
- **WHEN** a team scores
- **THEN** the score updates, the scorer is announced, and play returns to a kickoff after the celebration and replay

#### Scenario: Own goal
- **WHEN** the ball enters a goal after being touched only by the defending team
- **THEN** the other team gets the goal and it is announced as an own goal

### Requirement: Overtime
A match tied at the end of regulation SHALL go to overtime with no time limit, won by the next goal.

#### Scenario: Golden goal
- **WHEN** a team scores in overtime
- **THEN** the match ends immediately after the goal celebration and that team wins

### Requirement: Match statistics
The game SHALL count goals, shots, saves and demolitions for each car. In a match, touches SHALL count as neither shots nor saves until the ball is 5 m from the center after a kickoff. If it is on its way into a goal by then, that SHALL count as one shot.

#### Scenario: Viewing statistics
- **WHEN** a match ends
- **THEN** the results screen lists these numbers for every car

#### Scenario: Duel at kickoff
- **WHEN** both teams hit the ball at the center right after a kickoff
- **THEN** none of these touches counts as a shot or a save

#### Scenario: Shot straight from kickoff
- **WHEN** the ball leaves the center toward a goal after a kickoff, and a defender stops it in front of the goal
- **THEN** it counts as one shot and one save

### Requirement: Rematch
The results screen SHALL let the player start a rematch with the same settings or return to the menu. A rematch between two people SHALL start when both have chosen it.

#### Scenario: Rematch
- **WHEN** the player chooses rematch
- **THEN** a new match starts with the same mode and difficulty, a fresh clock and a 0–0 score

#### Scenario: One of two people wants a rematch
- **WHEN** only one of two people has chosen rematch
- **THEN** that player sees that the game waits for the other one, and can still leave

#### Scenario: Both want a rematch
- **WHEN** both have chosen rematch
- **THEN** a new match starts for both, with the same teams, a fresh clock and a 0–0 score
