# Spec Delta

## MODIFIED Requirements

### Requirement: When a size applies
Matches and free play SHALL use the size that is chosen when they start. A match between two people SHALL use the size that the Blue player has chosen. A change SHALL be visible at once behind the main menu, and SHALL NOT affect a match or free play that is paused. The settings SHALL say so there.

#### Scenario: Choosing from the main menu
- **WHEN** the player changes the size in the settings of the main menu
- **THEN** the scene behind the menu shows the new size at once

#### Scenario: Changing in a paused match
- **WHEN** the player pauses a match, changes the size and resumes
- **THEN** the match goes on at its old size, and the settings have told the player that the change applies from the next start

#### Scenario: Restart and rematch
- **WHEN** the player has changed the size and then restarts the match or chooses rematch
- **THEN** the new match has the chosen size

#### Scenario: Starting play
- **WHEN** a match, free play or training starts at another size than the one shown before
- **THEN** there is no noticeable pause once play has begun

#### Scenario: Two people with different sizes
- **WHEN** Blue has chosen Large and Orange has chosen Standard, and they play against each other
- **THEN** the match has Large size for both, and Orange's own choice is kept for other matches
