# Spec Delta

## MODIFIED Requirements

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
