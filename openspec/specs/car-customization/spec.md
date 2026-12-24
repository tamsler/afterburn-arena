# car-customization Specification

## Purpose
Defines how a player chooses the look of their own car, where that look appears, and what stays the same whatever is chosen, so that teams remain clear and play stays fair.

## Requirements

### Requirement: Choosing a look
The player SHALL be able to choose the body, paint, accent color, boost trail and goal explosion of their own car, each independently of the others. Every option SHALL be available from the start.

#### Scenario: Changing one choice
- **WHEN** the player changes the paint
- **THEN** the body, accent, boost trail and goal explosion stay as they were

#### Scenario: Any input device
- **WHEN** the player uses only a keyboard, only a mouse or only a gamepad
- **THEN** every choice can be made and the screen can be left

### Requirement: Live preview
The screen for choosing a look SHALL show the player's car in the arena, and SHALL show each change at once and without a noticeable pause.

#### Scenario: Choosing body, paint or accent
- **WHEN** the player is on one of these choices
- **THEN** the car is shown up close from changing angles, and in a window of 1280×720 or larger the menu does not cover it

#### Scenario: Choosing a boost trail
- **WHEN** the player is on the boost trail choice
- **THEN** the car is shown driving and boosting with the chosen trail

#### Scenario: Choosing a goal explosion
- **WHEN** the player settles on the goal explosion choice or changes it
- **THEN** the chosen explosion plays once at a goal

#### Scenario: Leaving the screen
- **WHEN** the player goes back to the main menu
- **THEN** the bots' match behind the menu continues, with no car wearing the player's look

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

### Requirement: Looks do not affect play
A look SHALL NOT change how a car drives, collides, boosts or is hit, and all bodies SHALL be about the same size as the shape used for collisions.

#### Scenario: Same inputs, different looks
- **WHEN** the same match is played with the same inputs and two different looks
- **THEN** cars and ball move identically

### Requirement: Boost trail styles
The game SHALL offer at least four boost trail styles that are easy to tell apart. No style SHALL block the player's view of the ball or the way ahead.

#### Scenario: Boosting behind the car
- **WHEN** the player boosts for a full tank with any trail and the camera behind the car
- **THEN** the car, the ball and the arena ahead stay clearly visible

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

### Requirement: Remembering the look
The game SHALL remember the chosen look between visits. A player who has never chosen one SHALL get the original blue Vesper with the original trail and explosion.

#### Scenario: Reloading the page
- **WHEN** the player chooses a look and reloads the page
- **THEN** the look is still in effect

#### Scenario: Damaged or missing choice
- **WHEN** a saved choice is missing or not valid
- **THEN** the original is used for that choice, and the other saved choices are kept

#### Scenario: Storage unavailable
- **WHEN** the browser blocks local storage
- **THEN** a look can still be chosen and lasts until the page is closed
