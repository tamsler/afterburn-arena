# Spec Delta

## MODIFIED Requirements

### Requirement: Original animated cars
Cars SHALL be original designs, painted in shades that show their team, with wheels that spin and steer, a body that leans with movement, and lights in the team color. Their surfaces SHALL look smooth and finished up close, and no part SHALL float beside the car or stick through another.

#### Scenario: Turning at speed
- **WHEN** a car turns at speed
- **THEN** its front wheels steer and its body leans

#### Scenario: Telling teams apart
- **WHEN** cars of both teams are on screen
- **THEN** the paint and lights of each car show which team it belongs to

#### Scenario: Up close
- **WHEN** the player looks at any body from any side on the "Your car" screen
- **THEN** curves look smooth, edges look crisp, and wheel arches, windows, lamps, grille and spokes can be made out

#### Scenario: Lights
- **WHEN** a car's headlights face the camera
- **THEN** they shine, and the shape of the car's front can still be seen

#### Scenario: Telling bodies apart
- **WHEN** two different bodies are seen from the usual distance of the camera behind the car
- **THEN** their outlines are clearly different

## ADDED Requirements

### Requirement: Body movement
A car's body SHALL react visibly to turning, braking, accelerating, boosting and landing, and SHALL come to rest again soon afterwards. This SHALL only change how the car is drawn. The body SHALL NOT sink into the ground or into its wheels.

#### Scenario: Landing
- **WHEN** a car lands on its wheels
- **THEN** its body dips and recovers, further after a hard landing than after a soft one

#### Scenario: Starting and braking
- **WHEN** a car accelerates hard or boosts, and then brakes
- **THEN** its rear goes down first, and then its nose

#### Scenario: Standing still
- **WHEN** a car stands or drives straight at a steady speed
- **THEN** its body is level and does not tremble

#### Scenario: Sudden change of place
- **WHEN** a car is moved for a kickoff, a respawn, a reset or a replay
- **THEN** its body starts level, without a jolt

#### Scenario: Pause and slow motion
- **WHEN** play is paused or a replay runs in slow motion
- **THEN** the body stands still or moves slowly along with everything else

### Requirement: Wheel movement
Wheels SHALL turn as fast as the ground passes under them while they grip, faster when the car starts hard, and visibly differently while powersliding. In the air, driven wheels SHALL respond to the throttle.

#### Scenario: Hard start
- **WHEN** a standing car gets full throttle
- **THEN** its rear wheels spin faster than its front wheels for a moment

#### Scenario: Powerslide
- **WHEN** a car slides sideways
- **THEN** its rear wheels do not simply roll along with the ground
