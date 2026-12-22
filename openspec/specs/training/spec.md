# training Specification

## Purpose

Defines training, where a player repeats set shots to build a particular skill and can see whether they are getting better.

## Requirements

### Requirement: Training packs
The game SHALL offer three packs of 8 shots each, for shooting, aerials and saves, with easier shots first.

#### Scenario: Choosing a pack
- **WHEN** the player opens training from the main menu
- **THEN** all three packs are listed, each with the player's best result if there is one

### Requirement: Fair and repeatable shots
Every try at a shot SHALL start with the same car position, ball position, ball movement and full tank, and every shot SHALL be possible to make.

#### Scenario: Trying again
- **WHEN** a player makes exactly the same inputs in two tries at a shot
- **THEN** car and ball move the same way both times

#### Scenario: Nothing happens by itself
- **WHEN** the player never touches the ball
- **THEN** a shooting or aerial shot does not go in, and a saving shot does

### Requirement: Starting a try
Car and ball SHALL wait until the player first uses a driving control.

#### Scenario: Taking a look first
- **WHEN** a shot has been set up and the player does nothing
- **THEN** nothing moves and no time passes

#### Scenario: Keys still held from the last try
- **WHEN** a shot is set up while the player is still holding a control
- **THEN** the shot waits at least half a second before that control starts it

### Requirement: Making or missing a shot
A shooting or aerial shot SHALL be made when the ball enters the opponent's goal, and a saving shot when the ball is kept out of the player's goal. Each try SHALL have a time limit, shown on screen.

#### Scenario: Goal
- **WHEN** the ball enters the opponent's goal in a shooting or aerial shot
- **THEN** the shot counts as made

#### Scenario: Ball in the air when time is up
- **WHEN** time runs out in a shooting or aerial shot with the ball in the air
- **THEN** the try goes on until the ball touches the ground or enters a goal

#### Scenario: Aerial ball comes down
- **WHEN** the ball in an aerial shot drops low enough for a car on its wheels to hit before the player has touched it
- **THEN** the shot counts as missed

#### Scenario: Save
- **WHEN** the player turns the ball away in a saving shot and it stays away from the goal
- **THEN** the shot counts as made, without waiting for the time to run out

#### Scenario: Time runs out on a save
- **WHEN** time runs out in a saving shot while the ball is still heading for the goal
- **THEN** the try goes on until the ball enters the goal or no longer heads for it

#### Scenario: Ball goes in after the result
- **WHEN** a try has been decided and the ball then enters a goal
- **THEN** the result does not change, and no goal is announced or heard

#### Scenario: Conceding
- **WHEN** the ball enters the player's own goal
- **THEN** the shot counts as missed

### Requirement: Moving through a pack
After a made shot the next one SHALL be set up, and after a missed shot the same one again. The player SHALL be able to restart or skip a shot at any moment.

#### Scenario: Missed
- **WHEN** a shot is missed
- **THEN** the result is shown briefly and the same shot is set up again

#### Scenario: Restarting
- **WHEN** the player presses restart during a try
- **THEN** the shot is set up again at once, and the try counts as missed if it had started

#### Scenario: Skipping
- **WHEN** the player skips a shot
- **THEN** the next shot is set up at once, and the skipped one counts as not made

### Requirement: Training display
During a pack the game SHALL show the pack, the number of the shot, how many shots were made on the first try, the time left and the boost amount.

#### Scenario: Third shot
- **WHEN** the third of 8 shots is set up
- **THEN** the display says so

### Requirement: Pack result
After the last shot the game SHALL show how many shots were made on the first try and which ones were not, and SHALL remember the best result of each pack.

#### Scenario: New best
- **WHEN** a player makes more shots on the first try than ever before in that pack
- **THEN** the result is marked as a new best, and is still listed after reloading the page

#### Scenario: Leaving early
- **WHEN** the player quits a pack before its last shot
- **THEN** the best result does not change

#### Scenario: Going on
- **WHEN** the result is shown
- **THEN** the player can repeat the pack, choose another or return to the main menu
