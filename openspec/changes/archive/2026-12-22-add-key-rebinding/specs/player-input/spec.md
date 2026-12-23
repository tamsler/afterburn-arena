# Spec Delta

## MODIFIED Requirements

### Requirement: Practice controls
Free play and training SHALL have two controls of their own on keyboard and gamepad, and these SHALL do nothing during a match. By default they SHALL be R and F on the keyboard, reachable without moving the hand from the steering keys, and D-pad down and up on the gamepad.

#### Scenario: Free play
- **WHEN** the player presses R or the gamepad's D-pad down, or F or D-pad up, with default controls
- **THEN** the first resets ball and car, and the second brings the ball

#### Scenario: Training
- **WHEN** the player presses the same controls in training
- **THEN** the first restarts the shot, and the second skips to the next one

#### Scenario: Steering with the stick
- **WHEN** the player pushes the gamepad stick fully up or down while practicing
- **THEN** only the car responds
