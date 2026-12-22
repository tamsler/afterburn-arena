# Spec Delta

## MODIFIED Requirements

### Requirement: Main menu
The game SHALL open on a menu over a live arena scene, where the player chooses mode and difficulty and starts a match, or starts free play or training.

#### Scenario: Starting a match
- **WHEN** the player picks a mode and difficulty and presses play
- **THEN** the match starts at its first kickoff

#### Scenario: Starting practice
- **WHEN** the player chooses free play, or training and a pack
- **THEN** it starts without a countdown

### Requirement: Match display
During a match the game SHALL show the score, time left, the player's boost amount and speed state, and teammate and opponent names above their cars. Practice SHALL show the boost amount and speed state without a score or match clock.

#### Scenario: Boost changes
- **WHEN** the player spends or collects boost
- **THEN** the boost gauge follows it

#### Scenario: Final seconds
- **WHEN** ten seconds or less remain
- **THEN** the clock is visibly emphasized

#### Scenario: Free play
- **WHEN** the player is in free play
- **THEN** no score or clock is shown, and the practice controls are shown for the device in use

### Requirement: Pause
The player SHALL be able to pause at any time during a match or practice and resume or quit to the menu. A match and a training pack SHALL also offer a restart.

#### Scenario: Pausing
- **WHEN** the player pauses
- **THEN** cars, ball, clock and effects freeze until the player resumes
