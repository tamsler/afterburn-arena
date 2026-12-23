# car-handling Specification

## Purpose

Defines how cars move on the ground, on walls and in the air, so that skilled play such as aerials, wall shots and dodges is possible and predictable.

## Requirements

### Requirement: Ground driving
A car on a surface SHALL accelerate, brake, reverse and steer, with a wider turning circle at higher speed.

#### Scenario: Throttle only
- **WHEN** the player holds throttle on the ground without boost
- **THEN** the car accelerates to a cruising speed below its maximum speed

#### Scenario: Steering at speed
- **WHEN** the player steers at low speed and again at high speed
- **THEN** the turn at high speed is wider

### Requirement: Powerslide
Holding powerslide while on a surface SHALL reduce sideways grip so that the car can rotate faster than its direction of travel changes.

#### Scenario: Sharp turn
- **WHEN** the player steers while holding powerslide at speed
- **THEN** the car's heading turns faster than it would without powerslide and the car slides

### Requirement: Wall and ceiling driving
Cars SHALL be able to drive on walls and across the ceiling, held there by their speed, and SHALL lose hold of them when moving too slowly.

#### Scenario: Drive up a wall
- **WHEN** a car drives into a side wall at cruising speed
- **THEN** it follows the curve and continues up the wall

#### Scenario: Along a wall
- **WHEN** a car drives level along a wall at 9 meters per second or more without powersliding
- **THEN** it keeps its height for as long as it keeps that speed

#### Scenario: Slowing down on a wall
- **WHEN** the player lets go of the throttle on a wall
- **THEN** the car sinks more and more as it slows, and falls once it is too slow

#### Scenario: Full boost from wall to ceiling
- **WHEN** a car drives up a wall and onto the ceiling at top speed
- **THEN** its wheels stay on the surface all the way

#### Scenario: Stopping upside down
- **WHEN** a car on the ceiling slows to a stop
- **THEN** it falls

### Requirement: Jump
A car on a surface SHALL jump away from that surface when jump is pressed, and SHALL rise higher when the button is held briefly than when it is tapped.

#### Scenario: Tap and hold
- **WHEN** the player taps jump, lands, then jumps again holding the button
- **THEN** the second jump is higher

#### Scenario: Jump from a wall
- **WHEN** the player jumps while driving on a wall
- **THEN** the car leaves the wall in the direction away from it

### Requirement: Second jump
After a jump the car SHALL have one further jump or dodge available for a limited time, and landing SHALL restore it.

#### Scenario: Double jump
- **WHEN** the player presses jump again in the air within the time limit with no direction held
- **THEN** the car gains additional upward speed once

#### Scenario: Window expired
- **WHEN** the player presses jump after the time limit has passed since the first jump
- **THEN** nothing happens

#### Scenario: Leaving a surface without jumping
- **WHEN** a car drives off a wall or falls from the ceiling without jumping
- **THEN** its one jump or dodge stays available until it is used or the car lands

### Requirement: Dodge
Pressing jump in the air with a direction held SHALL flip the car in that direction and add speed that way.

#### Scenario: Each direction
- **WHEN** the player dodges forward, backward, left, right or diagonally
- **THEN** the car flips and gains speed in the matching direction

#### Scenario: Stick barely moved
- **WHEN** the direction input is within the dodge deadzone
- **THEN** the car double jumps instead of dodging

### Requirement: Clean flip landings
A dodge SHALL end level, facing the way it started, and the car SHALL then stay level until it lands on its wheels, even while the keys that started the dodge are still held.

#### Scenario: Flip with the throttle key held
- **WHEN** the player dodges in any direction at any driving speed, with room to finish, and keeps holding the same keys
- **THEN** the car turns over once and lands flat on its wheels without rotating further

#### Scenario: Flip close to the ground
- **WHEN** the player dodges just before landing from a jump
- **THEN** the car stays high enough to finish the flip without touching the ground with its body

#### Scenario: Flip into a wall
- **WHEN** a dodge is cut short by hitting a wall
- **THEN** the car levels itself and lands on its wheels

#### Scenario: Steering pressed during a flip
- **WHEN** the player first presses a steering direction while a flip is under way and keeps holding it
- **THEN** the car turns that way as soon as the flip is over

#### Scenario: Taking over in the air
- **WHEN** the car is well above the ground after a dodge and the player presses a pitch or roll direction again
- **THEN** air control returns to the player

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

### Requirement: Steering with boost in the air
Boosting in the air SHALL swing the flight path left or right toward where the nose points, without costing speed. It SHALL NOT change how fast the car climbs or falls beyond the push of the boost itself.

#### Scenario: Turning in the air
- **WHEN** a car jumps at driving speed, turns its nose to one side and boosts
- **THEN** within about a second it flies where the nose points

#### Scenario: Turning without boost
- **WHEN** a car turns its nose in the air without boosting
- **THEN** it keeps flying the way it was going

### Requirement: Recovery
A car that comes to rest on its roof or side SHALL be able to right itself.

#### Scenario: Car on its roof
- **WHEN** a car is resting on its roof and the player presses jump
- **THEN** the car flips over and can land on its wheels
