# Spec Delta

## MODIFIED Requirements

### Requirement: Loss of focus
The game SHALL release all held inputs when its tab or window loses focus. It SHALL also pause, except in a match between two people, which goes on.

#### Scenario: Switching tabs
- **WHEN** the player switches to another tab while holding throttle
- **THEN** the match is paused, and on return the car is not driving by itself

#### Scenario: Switching tabs against another person
- **WHEN** one of two people switches to another tab while holding throttle
- **THEN** their car stops receiving throttle, and the match goes on for the other player
