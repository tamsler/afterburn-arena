# Spec Delta

## MODIFIED Requirements

### Requirement: Main menu
The game SHALL open on a menu over a live arena scene, where the player chooses mode and difficulty and starts a match, starts free play or training, or changes the look of their car.

#### Scenario: Starting a match
- **WHEN** the player picks a mode and difficulty and presses play
- **THEN** the match starts at its first kickoff

#### Scenario: Starting practice
- **WHEN** the player chooses free play, or training and a pack
- **THEN** it starts without a countdown

#### Scenario: Opening the car screen
- **WHEN** the player chooses "Your car"
- **THEN** the choices are shown beside a preview of the car, and going back returns to the main menu
