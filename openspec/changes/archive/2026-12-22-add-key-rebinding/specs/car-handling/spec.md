# Spec Delta

## MODIFIED Requirements

### Requirement: Air control
In the air, except while leveling itself after a dodge, a car SHALL respond to pitch, yaw and roll, and SHALL settle when those inputs are released. When one key is both the throttle and nose down, and it is still held from driving forward on the floor, it SHALL have no effect on a jump's attitude until it is released and pressed again. It SHALL still count as the direction of a dodge.

#### Scenario: Jump with the throttle key held
- **WHEN** the player drives on the floor holding a key that is both throttle and nose down, and jumps without letting go of it
- **THEN** the car stays level and lands on its wheels

#### Scenario: Nose down on a control of its own
- **WHEN** the player jumps while holding the throttle and either a separate nose-down key or a gamepad stick pushed forward
- **THEN** the nose goes down as soon as the car is in the air

#### Scenario: Stick slightly forward at takeoff
- **WHEN** the player jumps with the stick only slightly forward and then pushes it all the way in the air
- **THEN** the nose goes down

#### Scenario: Sustained aerial
- **WHEN** the player jumps, pitches the nose up and holds boost
- **THEN** the car climbs well above jump height for as long as boost lasts
