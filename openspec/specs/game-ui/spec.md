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
The player SHALL be able to pause at any time during a match or practice and resume or quit to the menu. A match against bots and a training pack SHALL also offer a restart. In a match between two people, a pause SHALL apply to both.

#### Scenario: Pausing
- **WHEN** the player pauses
- **THEN** cars, ball, clock and effects freeze until the player resumes

#### Scenario: Pausing against another person
- **WHEN** a player pauses a match between two people
- **THEN** the pause menu offers to resume, change settings and controls, or leave, but no restart

### Requirement: Settings
The player SHALL be able to change the arena, arena size, graphics quality, camera shake, field of view, camera distance, match length, master volume and crowd volume, and the game SHALL remember these choices.

#### Scenario: Reloading the page
- **WHEN** the player changes a setting and reloads the page
- **THEN** the setting is still in effect

#### Scenario: Storage unavailable
- **WHEN** the browser blocks local storage
- **THEN** the game still runs with default settings

#### Scenario: Changing the volume
- **WHEN** the player changes a volume
- **THEN** the change is heard at once, and the lowest step is silent

#### Scenario: Small window
- **WHEN** the settings are open in a window of 1280×720
- **THEN** all rows can be seen without scrolling

### Requirement: Controls reference
The menus SHALL show the player's current controls for both keyboard and gamepad, and SHALL let the player change them there with keyboard, mouse or gamepad. Every on-screen prompt SHALL name the control that is currently assigned.

#### Scenario: Viewing controls
- **WHEN** the player opens the controls screen from the main menu or the pause menu
- **THEN** every action is listed with its key and its gamepad button, and it is clear which of them can be changed

#### Scenario: Prompt after a change
- **WHEN** the player has moved the camera switch from L to V
- **THEN** the prompt during play shows V

#### Scenario: Prompt for a control that menus use
- **WHEN** sound is off, its switch is on a key that menus use, and a menu is open
- **THEN** the hint says that the key works during play

#### Scenario: Changing controls during a match
- **WHEN** the player pauses, changes a control and resumes
- **THEN** the match continues with the new control

#### Scenario: Small window
- **WHEN** the window is too low to show all actions at once
- **THEN** the list scrolls along with the selected row

### Requirement: Unsupported browser
The game SHALL explain the problem when the browser cannot run it.

#### Scenario: No WebGL 2
- **WHEN** the game opens in a browser without WebGL 2
- **THEN** a message says what is needed instead of a blank page

### Requirement: Version display
The main menu SHALL show the version being played. It SHALL NOT need the network, and SHALL NOT get in the way of the menu.

#### Scenario: Reading the version
- **WHEN** the main menu is open
- **THEN** the version of the running game can be read in a corner of the screen

#### Scenario: What is new
- **WHEN** the player clicks the version
- **THEN** the notes for that version open in a new tab

#### Scenario: Small windows
- **WHEN** the window is small
- **THEN** the version covers no menu row

#### Scenario: During play
- **WHEN** a match or practice is running
- **THEN** the version is not shown
