# game-ui Specification

## Purpose

Defines the menus and in-game display that let a player start, follow, pause and adjust a match.

## Requirements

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

### Requirement: Event announcements
Goals, demolitions, saves, overtime and the final result SHALL be announced on screen.

#### Scenario: Overtime begins
- **WHEN** regulation ends in a tie
- **THEN** "Overtime" is announced before the kickoff

### Requirement: Pause
The player SHALL be able to pause at any time during a match or practice and resume or quit to the menu. A match and a training pack SHALL also offer a restart.

#### Scenario: Pausing
- **WHEN** the player pauses
- **THEN** cars, ball, clock and effects freeze until the player resumes

### Requirement: Settings
The player SHALL be able to change graphics quality, camera shake, field of view, camera distance, match length, master volume and crowd volume, and the game SHALL remember these choices.

#### Scenario: Reloading the page
- **WHEN** the player changes a setting and reloads the page
- **THEN** the setting is still in effect

#### Scenario: Storage unavailable
- **WHEN** the browser blocks local storage
- **THEN** the game still runs with default settings

#### Scenario: Changing the volume
- **WHEN** the player changes a volume
- **THEN** the change is heard at once, and the lowest step is silent

### Requirement: Controls reference
The menus SHALL show the controls for both keyboard and gamepad.

#### Scenario: Viewing controls
- **WHEN** the player opens the controls screen from the main menu or the pause menu
- **THEN** every action is listed with its key and its gamepad button

### Requirement: Unsupported browser
The game SHALL explain the problem when the browser cannot run it.

#### Scenario: No WebGL 2
- **WHEN** the game opens in a browser without WebGL 2
- **THEN** a message says what is needed instead of a blank page
