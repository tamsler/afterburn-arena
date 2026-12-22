# demolitions Specification

## Purpose

Defines demolitions, which let a supersonic car take an opponent out of play for a short time.

## Requirements

### Requirement: Demolishing an opponent
A supersonic car that drives its front into an opposing car SHALL demolish it.

#### Scenario: Supersonic hit
- **WHEN** a supersonic car hits an opponent with its front
- **THEN** the opponent explodes and is removed from play, and the attacker keeps driving

#### Scenario: Below supersonic
- **WHEN** a car that is not supersonic hits an opponent
- **THEN** the cars bump and neither is demolished

#### Scenario: Teammates
- **WHEN** a supersonic car hits a teammate
- **THEN** the cars bump and neither is demolished

### Requirement: Out of play
A demolished car SHALL NOT collide, collect boost, touch the ball or be controlled until it respawns.

#### Scenario: Ball passes through the wreck
- **WHEN** the ball travels through the place where a car was just demolished
- **THEN** its path is unaffected

### Requirement: Respawn
A demolished car SHALL respawn after 3 seconds in its own half, on its wheels, with 33 boost.

#### Scenario: Respawning
- **WHEN** 3 seconds of play have passed since a car was demolished
- **THEN** it reappears at a free spawn point in its own half and can be driven

#### Scenario: Goal scored while demolished
- **WHEN** a goal is scored while a car is waiting to respawn
- **THEN** that car takes part in the next kickoff as normal

### Requirement: Demolition feedback
A demolition SHALL be announced on screen, and a demolished player SHALL see how long is left until they respawn.

#### Scenario: Player is demolished
- **WHEN** the player's car is demolished
- **THEN** the camera stays with the action and a respawn countdown is shown
