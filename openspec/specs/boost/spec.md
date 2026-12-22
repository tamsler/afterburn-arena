# boost Specification

## Purpose

Defines boost as the resource players spend for speed and flight and collect from the field, and the supersonic state it leads to.

## Requirements

### Requirement: Boost tank
Each car SHALL have a boost tank holding 0 to 100, start each kickoff with 33, and spend it while boosting. In free play with unlimited boost the tank SHALL stay full.

#### Scenario: Boosting
- **WHEN** the player holds boost with boost remaining
- **THEN** the car accelerates the way it is facing, on the ground or in the air, and the tank drains unless boost is unlimited

#### Scenario: Empty tank
- **WHEN** the tank reaches 0 while boost is held
- **THEN** boost acceleration and its visual effect stop

### Requirement: Boost pads
The arena SHALL have small pads that give 12 boost and large pads that fill the tank, placed symmetrically for both teams.

#### Scenario: Collecting a small pad
- **WHEN** a car with 50 boost drives over an available small pad
- **THEN** its tank rises to 62

#### Scenario: Full tank
- **WHEN** a car with 100 boost drives over an available pad
- **THEN** the pad is not used up

### Requirement: Pad recharge
A collected pad SHALL become unavailable and return after 4 seconds for a small pad or 10 seconds for a large pad.

#### Scenario: Pad on cooldown
- **WHEN** a car drives over a pad that was collected a moment ago
- **THEN** it receives no boost and the pad looks unavailable

#### Scenario: New kickoff
- **WHEN** a kickoff begins
- **THEN** all pads are available

### Requirement: Supersonic
A car near its maximum speed SHALL become supersonic, and this SHALL be visible to every player.

#### Scenario: Reaching supersonic
- **WHEN** a car passes the supersonic threshold
- **THEN** it shows a distinct supersonic trail until it slows down
