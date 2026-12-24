# arena-size Specification

## Purpose

Lets the player choose how large the arena is, and defines where the choice applies and what stays the same at every size.

## Requirements

### Requirement: Choice of sizes
The game SHALL offer the arena sizes Standard, 80 × 102 m, and Large, 96 × 122 m. Standard SHALL be the default, and the game SHALL remember the choice.

#### Scenario: First visit
- **WHEN** a player opens the game for the first time
- **THEN** the arena has Standard size

#### Scenario: Reloading the page
- **WHEN** the player chooses Large and reloads the page
- **THEN** Large is still chosen

#### Scenario: Any arena
- **WHEN** the player chooses Large with any of the arenas
- **THEN** field, lines, walls, stands and goals of that arena are complete and fit together

### Requirement: When a size applies
Matches and free play SHALL use the size that is chosen when they start. A match between two people SHALL use the size that the Blue player has chosen. A change SHALL be visible at once behind the main menu, and SHALL NOT affect a match or free play that is paused. The settings SHALL say so there.

#### Scenario: Choosing from the main menu
- **WHEN** the player changes the size in the settings of the main menu
- **THEN** the scene behind the menu shows the new size at once

#### Scenario: Changing in a paused match
- **WHEN** the player pauses a match, changes the size and resumes
- **THEN** the match goes on at its old size, and the settings have told the player that the change applies from the next start

#### Scenario: Restart and rematch
- **WHEN** the player has changed the size and then restarts the match or chooses rematch
- **THEN** the new match has the chosen size

#### Scenario: Starting play
- **WHEN** a match, free play or training starts at another size than the one shown before
- **THEN** there is no noticeable pause once play has begun

#### Scenario: Two people with different sizes
- **WHEN** Blue has chosen Large and Orange has chosen Standard, and they play against each other
- **THEN** the match has Large size for both, and Orange's own choice is kept for other matches

### Requirement: Same play at every size
Goals, ceiling height, grip, gravity, ball and cars SHALL be the same at every size, and cars SHALL start a kickoff at the same distances from the ball.

#### Scenario: Shot at a goal
- **WHEN** the ball is hit the same way from the same distance to a goal at two sizes
- **THEN** it reaches the goal in the same way

#### Scenario: Standard size
- **WHEN** a match is played at Standard size
- **THEN** walls, goals and boost pads are where they were before sizes could be chosen

### Requirement: Boost pads at every size
At every size, boost pads SHALL be placed symmetrically for both teams, inside the arena, and about as far from each other as at Standard size.

#### Scenario: Driving through midfield in Large
- **WHEN** a car drives across the field of a Large arena
- **THEN** the way from one pad to the next is about as long as at Standard size

### Requirement: Training at Standard size
Training SHALL always take place at Standard size, whatever size is chosen.

#### Scenario: Large is chosen
- **WHEN** Large is chosen and the player starts a training pack
- **THEN** the arena has Standard size, every shot is the same as before, and earlier best results still count

#### Scenario: Leaving training
- **WHEN** the player leaves training and starts a match with Large chosen
- **THEN** the match has Large size
