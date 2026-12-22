# arena-physics Specification

## Purpose

Defines the physical playing space: where cars and the ball can go, how the ball moves and reacts to contact, and when it counts as being in a goal.

## Requirements

### Requirement: Enclosed arena
The arena SHALL be fully enclosed by a floor, walls and a ceiling, and SHALL keep every car and the ball inside its bounds at all times.

#### Scenario: Ball hit hard at a wall
- **WHEN** the ball strikes a wall at its maximum speed
- **THEN** it rebounds into the arena and never passes through or sticks in the wall

#### Scenario: Long play session
- **WHEN** a full match is played
- **THEN** no car or ball is ever outside the arena or goal volumes

### Requirement: Curved transitions
The floor, walls and ceiling SHALL meet in smooth curves so that cars and the ball can travel from one surface to the next without an abrupt stop.

#### Scenario: Ball rolls into a side wall
- **WHEN** the ball rolls along the floor into a side wall at speed
- **THEN** it rides up the curve onto the wall

### Requirement: Recessed goals
Each end of the arena SHALL have a recessed goal whose mouth is level with the floor, with solid posts and a crossbar.

#### Scenario: Ball rolls into the goal
- **WHEN** the ball rolls slowly along the floor toward the middle of a goal mouth
- **THEN** it enters the goal without climbing a ramp or hitting an invisible surface

#### Scenario: Ball strikes the crossbar
- **WHEN** the ball hits the crossbar or a post
- **THEN** it rebounds off that edge

### Requirement: Ball motion
The ball SHALL fall under gravity, lose some speed on each bounce, slow gradually while rolling, and never exceed a fixed maximum speed.

#### Scenario: Dropped ball
- **WHEN** the ball is dropped from a height and not touched
- **THEN** each bounce is lower than the last until it comes to rest

### Requirement: Car hits move the ball
A car hitting the ball SHALL drive it away from the point of contact, with faster hits sending it faster.

#### Scenario: Faster hit
- **WHEN** two cars hit a stationary ball the same way at different speeds
- **THEN** the ball leaves faster from the faster car

#### Scenario: Off-center hit
- **WHEN** a car hits the ball left of the ball's center
- **THEN** the ball moves away to the right

### Requirement: Cars collide
Cars SHALL collide with one another and exchange momentum rather than overlapping.

#### Scenario: Car rammed from the side
- **WHEN** a moving car hits a stationary car below demolition speed
- **THEN** the stationary car is pushed and the moving car loses speed

### Requirement: Goal detection
A goal SHALL count only when the whole ball has crossed the goal line inside the goal mouth.

#### Scenario: Ball partly over the line
- **WHEN** the ball is partly across the goal line and is hit back out
- **THEN** no goal is scored

#### Scenario: Ball fully over the line
- **WHEN** the whole ball crosses the goal line inside the mouth
- **THEN** one goal is awarded to the team attacking that end
