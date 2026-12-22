# Spec Delta

## MODIFIED Requirements

### Requirement: Boost tank
Each car SHALL have a boost tank holding 0 to 100, start each kickoff with 33, and spend it while boosting. In free play with unlimited boost the tank SHALL stay full.

#### Scenario: Boosting
- **WHEN** the player holds boost with boost remaining
- **THEN** the car accelerates the way it is facing, on the ground or in the air, and the tank drains unless boost is unlimited

#### Scenario: Empty tank
- **WHEN** the tank reaches 0 while boost is held
- **THEN** boost acceleration and its visual effect stop
