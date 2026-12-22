# free-play Specification

## Purpose

Defines free play, where a player practices alone with the ball for as long as they like, without the rules of a match getting in the way.

## Requirements

### Requirement: Free play session
Free play SHALL put the player's car alone in the arena with the ball, able to drive at once, with no clock, score, bots or countdown, until the player leaves.

#### Scenario: Starting free play
- **WHEN** the player chooses free play in the main menu
- **THEN** they can drive immediately, with the ball at the center and no other cars

#### Scenario: Staying for a long time
- **WHEN** the player has been in free play for longer than a match lasts
- **THEN** nothing ends or interrupts it

### Requirement: Same driving as a match
Cars, ball, arena and boost pads SHALL behave in free play as they do in a match, except that boost can be unlimited and goal explosions do not throw the car.

#### Scenario: Practicing a shot
- **WHEN** the player hits the ball in free play the same way as in a match
- **THEN** the ball moves the same way

### Requirement: Goals in free play
A goal at either end SHALL be celebrated briefly, after which the ball returns to the center while the player keeps driving.

#### Scenario: Scoring
- **WHEN** the ball enters a goal
- **THEN** the goal explodes, and within 2 seconds the ball is back at the center, without the car being moved or thrown, a replay or a countdown

### Requirement: Reset
The player SHALL be able to return ball and car to their starting places at any moment.

#### Scenario: Ball out of reach
- **WHEN** the player presses reset
- **THEN** the ball is still at the center, the car faces it from the player's own half with a full tank, and the player can drive at once

#### Scenario: Reset during a celebration
- **WHEN** the player presses reset just after a goal
- **THEN** play goes on at once from the starting places

### Requirement: Bring the ball
The player SHALL be able to bring the ball to a place in front of the car without stopping the car.

#### Scenario: While driving
- **WHEN** the player asks for the ball while driving
- **THEN** the ball appears a short way ahead, moving along with the car, so that the player can go straight on to hit it

#### Scenario: Next to a wall
- **WHEN** the player asks for the ball while facing a wall up close
- **THEN** the ball appears inside the arena and does not touch the car

### Requirement: Boost choice
The player SHALL be able to choose unlimited or normal boost in the free play pause menu, and the game SHALL remember the choice. Boost SHALL be unlimited until the player changes it.

#### Scenario: Unlimited boost
- **WHEN** boost is unlimited and the player keeps boosting
- **THEN** the tank stays full

#### Scenario: Normal boost
- **WHEN** boost is normal and the player keeps boosting
- **THEN** the tank drains and is refilled from pads, as in a match
