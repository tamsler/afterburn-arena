# game-camera Specification

## Purpose

Defines how the view follows the action so that the player can read the play and judge the ball in three dimensions.

## Requirements

### Requirement: Chase camera
The camera SHALL follow behind and above the player's car smoothly on the ground, on walls and in the air.

#### Scenario: Driving up a wall
- **WHEN** the player's car drives from the floor onto a wall
- **THEN** the camera follows without snapping or flipping

#### Scenario: Jumps, flips and landings
- **WHEN** the player's car jumps, flips and lands
- **THEN** the camera eases after it without jolts, and does not jitter while driving straight

### Requirement: Ball camera
The player SHALL be able to switch between a camera facing where the car is going and one that keeps the ball in view.

#### Scenario: Ball camera on
- **WHEN** ball camera is on and the ball is behind the car
- **THEN** the camera turns so that both the car and the ball are visible

### Requirement: Camera stays inside the arena
The camera SHALL NOT pass through arena surfaces or let them hide the car.

#### Scenario: Car against a wall
- **WHEN** the player's car is backed up against a wall
- **THEN** the camera moves closer rather than going behind the wall

### Requirement: Sense of speed
The view SHALL widen as the car approaches top speed and shake slightly and briefly on strong impacts only, and the player SHALL be able to turn shake off.

#### Scenario: Ordinary driving
- **WHEN** the car lands from a jump or touches the ball lightly
- **THEN** the camera does not shake

#### Scenario: Shake disabled
- **WHEN** camera shake is turned off in settings
- **THEN** impacts and explosions do not move the camera
