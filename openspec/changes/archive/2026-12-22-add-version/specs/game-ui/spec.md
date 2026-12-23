# Spec Delta

## ADDED Requirements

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
