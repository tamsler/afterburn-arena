# Spec Delta

## MODIFIED Requirements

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
