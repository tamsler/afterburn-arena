# Spec Delta

## MODIFIED Requirements

### Requirement: Where the look appears
The player's car SHALL have the chosen look in matches, replays, free play and training. Bots SHALL keep their own looks. In a match between two people, each SHALL see the look that the other has chosen.

#### Scenario: Starting a match
- **WHEN** the player chooses a look and starts a 1v1 or 2v2 match
- **THEN** the player's car has that look, and the bots look as they would with any other choice

#### Scenario: Starting practice
- **WHEN** the player starts free play or training
- **THEN** the player's car has the chosen look

#### Scenario: Two people
- **WHEN** two people with different looks play against each other
- **THEN** each car looks the same on both screens

### Requirement: Teams stay recognizable
Every look SHALL leave the player's car clearly recognizable as Blue, or as Orange when the player is Orange in a match between two people. Its lights, underglow, boost flame and boost trail SHALL be in the team color, and no paint or accent SHALL come close to the other team's color. An Orange car SHALL be painted in its team color, whatever paint is chosen.

#### Scenario: Any combination
- **WHEN** the player's car, with any paint and accent, is near an Orange car
- **THEN** it is clear which car belongs to which team

#### Scenario: Orange player with a blue paint
- **WHEN** a player who has chosen the paint Cobalt plays as Orange
- **THEN** their car is orange on both screens, and Cobalt is still chosen afterwards

### Requirement: Goal explosion styles
The game SHALL offer at least four goal explosion styles that are easy to tell apart. The player's explosion SHALL play for goals credited to the player, and for every goal in free play. In a match between two people, the explosion of whoever scored SHALL play on both screens. All other goals SHALL use the standard explosion.

#### Scenario: The player scores
- **WHEN** the player scores in a match
- **THEN** the chosen explosion plays in the scoring team's color, and its replay shows the same style

#### Scenario: A bot scores or an own goal
- **WHEN** a goal is credited to a bot or to nobody
- **THEN** the standard explosion plays in the scoring team's color

#### Scenario: Free play
- **WHEN** the player puts the ball in either goal in free play
- **THEN** the chosen explosion plays in the color of the team that would score there

#### Scenario: The other person scores
- **WHEN** the other of two people scores
- **THEN** both screens show the explosion that this person has chosen
