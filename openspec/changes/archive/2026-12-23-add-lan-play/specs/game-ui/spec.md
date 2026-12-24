# Spec Delta

## MODIFIED Requirements

### Requirement: Pause
The player SHALL be able to pause at any time during a match or practice and resume or quit to the menu. A match against bots and a training pack SHALL also offer a restart. In a match between two people, a pause SHALL apply to both.

#### Scenario: Pausing
- **WHEN** the player pauses
- **THEN** cars, ball, clock and effects freeze until the player resumes

#### Scenario: Pausing against another person
- **WHEN** a player pauses a match between two people
- **THEN** the pause menu offers to resume, change settings and controls, or leave, but no restart
