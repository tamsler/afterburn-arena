# player-input Specification

## Purpose

Defines how a player controls the car and menus with a keyboard or a gamepad.

## Requirements

### Requirement: Keyboard controls
Every driving action SHALL be available from the keyboard without keys that trigger browser or system shortcuts.

#### Scenario: Driving with the keyboard
- **WHEN** the player uses the documented keys
- **THEN** they can throttle, reverse, steer, pitch, roll, jump, boost, powerslide, switch camera and pause

#### Scenario: Page does not scroll
- **WHEN** the player presses Space or an arrow key during a match
- **THEN** the page does not scroll

### Requirement: Gamepad controls
Every driving action and all menus SHALL be usable from a standard gamepad with analog steering, throttle and air control.

#### Scenario: Analog steering
- **WHEN** the player tilts the stick halfway
- **THEN** the car steers less sharply than at full tilt

#### Scenario: Stick drift
- **WHEN** the stick rests slightly off-center
- **THEN** the car does not steer

### Requirement: Automatic device switching
The game SHALL follow whichever device was used last and show button prompts for it.

#### Scenario: Picking up a gamepad
- **WHEN** the player presses a gamepad button after using the keyboard
- **THEN** the gamepad controls the car and on-screen prompts show gamepad buttons

### Requirement: Reliable button presses
Each press of jump SHALL register exactly once, whatever the display's frame rate.

#### Scenario: Quick tap
- **WHEN** the player taps jump very briefly
- **THEN** the car jumps once

### Requirement: Loss of focus
The game SHALL release all held inputs when its tab or window loses focus. It SHALL also pause, except in a match between two people, which goes on.

#### Scenario: Switching tabs
- **WHEN** the player switches to another tab while holding throttle
- **THEN** the match is paused, and on return the car is not driving by itself

#### Scenario: Switching tabs against another person
- **WHEN** one of two people switches to another tab while holding throttle
- **THEN** their car stops receiving throttle, and the match goes on for the other player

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
