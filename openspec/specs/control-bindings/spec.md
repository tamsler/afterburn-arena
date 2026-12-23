# control-bindings Specification

## Purpose
Defines which keyboard and gamepad controls a player can change, how a new control is chosen, and how the choices are kept usable and remembered.

## Requirements
### Requirement: Choosing controls
The player SHALL be able to choose the key and the gamepad button for driving forward, reversing, jumping, boosting, powersliding, rolling left and right in the air, switching the camera, turning sound on or off, pausing and both practice controls, and the key for steering left and right and for nose down and nose up. A choice SHALL take effect at once.

#### Scenario: Changing a key
- **WHEN** the player selects the key for boost and presses a free key
- **THEN** that key boosts, and the old one no longer does

#### Scenario: Changing a gamepad button
- **WHEN** the player selects the gamepad button for jump and presses a free button
- **THEN** that button makes the car jump, and the old one no longer does

#### Scenario: Throttle on a plain button
- **WHEN** the player puts the throttle on a button that is not a trigger
- **THEN** holding it gives full throttle

#### Scenario: Same controls until changed
- **WHEN** a player has never changed a control
- **THEN** every key and button does what it did before controls could be changed

### Requirement: Waiting for a new control
While the game waits for the new key or button, it SHALL say so, and the key or button pressed SHALL do nothing else. The player SHALL be able to cancel, which keeps the old control.

#### Scenario: The new key has another use
- **WHEN** the game waits for a key and the player presses the one that turns sound off
- **THEN** the key is assigned and the sound stays on

#### Scenario: Canceling
- **WHEN** the game waits for a key or button and the player presses Esc, clicks, or leaves the window
- **THEN** nothing has changed

#### Scenario: Canceling with a gamepad
- **WHEN** a player with only a gamepad has selected a key and presses the gamepad's back button
- **THEN** nothing has changed and the gamepad works the menu again

#### Scenario: No gamepad
- **WHEN** the player selects a gamepad button while no gamepad is connected
- **THEN** the game says that one is needed and does not wait

### Requirement: Controls already in use
Every action SHALL have a control at all times. When the player chooses one that another action uses, the two actions SHALL swap. Only driving and pitching may share a key.

#### Scenario: Swapping
- **WHEN** boost is on J and powerslide on K, and the player chooses K for boost
- **THEN** boost is on K, powerslide is on J, and the screen says so

#### Scenario: No swap possible
- **WHEN** nose down shares W with driving forward, and the player chooses J for nose down while boost is on J
- **THEN** nothing changes, and the screen says that boost must be moved first

### Requirement: Separate pitch keys
Nose down and nose up SHALL start on the keys for driving forward and reversing. While they share a key with driving, they SHALL move along when that key is changed. When they have keys of their own, the driving keys SHALL no longer pitch the car or give a dodge its direction. When only one of the two has a key of its own, that key SHALL work even while the driving key that pitches the other way is held.

#### Scenario: Moving a shared key
- **WHEN** W drives forward and tips the nose down, and the player chooses T for driving forward
- **THEN** T does both

#### Scenario: Separating nose down
- **WHEN** the player moves nose down from W to a free key
- **THEN** W only drives, and the new key tips the nose down in the air and flips the car forward together with jump

#### Scenario: One separate key
- **WHEN** only nose up has a key of its own, and the player presses it in the air while still holding W to drive
- **THEN** the nose goes up, and the car does not tip forward when that key is let go

#### Scenario: Inverting pitch
- **WHEN** nose down is on W and nose up on S, and the player chooses S for nose down
- **THEN** S tips the nose down and W raises it, while W still drives forward

### Requirement: Fixed controls
Some controls SHALL work whatever the player has chosen: arrow keys, W, A, S, D, Enter, Space and Esc in menus, Esc to pause, and on a gamepad the D-pad, left stick, A and B in menus and the left stick for steering and pitch. During play the arrow keys SHALL also drive and steer, and the left mouse button SHALL also boost, except that an arrow key assigned to an action does only that. The Controls screen SHALL show these second keys next to the chosen ones.

#### Scenario: Finding the way back
- **WHEN** the player has changed every control and wants to undo it
- **THEN** Esc pauses the match, and the menu with "Reset to defaults" can be reached and used with the keys that menus always use

#### Scenario: Seeing the second keys
- **WHEN** the player opens the Controls screen with default controls
- **THEN** driving and steering show W, S, A and D together with the arrow keys, and pause shows P together with Esc

#### Scenario: Arrow key with an action of its own
- **WHEN** the player assigns the up arrow to boost
- **THEN** during play it boosts and does not drive, and in menus it still moves up

### Requirement: Keys that cannot be used
The game SHALL refuse keys that would trigger browser or system functions or that are needed for the menus: Esc, Enter, Tab, Caps Lock, Ctrl, Alt, the Windows or Command key, and function keys. It SHALL say so and keep waiting.

#### Scenario: Pressing Ctrl
- **WHEN** the game waits for a key and the player presses Ctrl
- **THEN** the screen says that this key cannot be used, and the player can press another

### Requirement: Key names
Keys SHALL be shown with the character printed on the player's own keyboard once the player has chosen them, and with a readable name if they have no character.

#### Scenario: German keyboard
- **WHEN** a player with a German keyboard chooses the key labeled Z
- **THEN** the screen and the prompts show Z

### Requirement: Remembering controls
The game SHALL remember the chosen controls between visits, and SHALL offer a way back to the defaults. Damaged or unusable saved controls SHALL never leave an action without a control.

#### Scenario: Reloading the page
- **WHEN** the player changes controls and reloads the page
- **THEN** the changed controls are still in effect

#### Scenario: Two open tabs
- **WHEN** the game is open in two tabs and the player changes a control in one of them
- **THEN** the other tab uses and shows it too, and a later change there does not undo it

#### Scenario: Reset to defaults
- **WHEN** the player chooses "Reset to defaults" and confirms
- **THEN** every key and button is back to its default

#### Scenario: Damaged storage
- **WHEN** the saved controls contain an unknown key, or one key for two actions
- **THEN** the usable choices are kept, the others fall back, and every action has a control

#### Scenario: Storage unavailable
- **WHEN** the browser blocks local storage
- **THEN** controls can still be changed until the page is closed
