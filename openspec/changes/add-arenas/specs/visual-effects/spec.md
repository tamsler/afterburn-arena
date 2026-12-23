## RENAMED Requirements

- FROM: `### Requirement: Neon night stadium`
- TO: `### Requirement: Stadium`

## MODIFIED Requirements

### Requirement: Stadium
Every arena SHALL look like a stadium with clear field lines, team-colored ends that glow, and an animated crowd.

#### Scenario: Knowing which end is which
- **WHEN** the player looks toward either end of the arena
- **THEN** its lighting color shows which team defends it

### Requirement: Ball readability
The game SHALL show where the ball is above the ground and where it is when it is off screen, in every arena.

#### Scenario: Ball in the air
- **WHEN** the ball is in the air
- **THEN** a marker on the ground shows the spot directly below it

#### Scenario: Ball off screen
- **WHEN** the ball is outside the view
- **THEN** an indicator at the edge of the screen points toward it

#### Scenario: Marker on bright ground
- **WHEN** the ball is in the air above bright ground
- **THEN** the marker is as easy to find as on dark ground

### Requirement: Tire marks
Tires that slip on the floor SHALL leave marks where they touched it that suit the ground of the arena, such as torn turf, sand or snow. Marks SHALL only change how the floor looks.

#### Scenario: Powerslide
- **WHEN** a car powerslides across the floor
- **THEN** each slipping wheel leaves its own mark along its path, stronger where it slips more

#### Scenario: Hard start and hard braking
- **WHEN** a standing car gets full throttle, or a fast car brakes hard
- **THEN** the wheels that slip leave marks until they grip again

#### Scenario: Gentle driving
- **WHEN** a car drives without its tires slipping, or is in the air or on a wall
- **THEN** it leaves no marks

#### Scenario: How long they last
- **WHEN** play goes on after a goal or kickoff
- **THEN** earlier marks are still there and fade slowly, and a new match starts on a clean floor

#### Scenario: Goal replay
- **WHEN** a goal is replayed
- **THEN** the floor shows the marks that were there at each moment, and no mark is made twice

### Requirement: Debris from the ground
Whatever strikes, scrapes or blows across the floor SHALL kick up dust and pieces of the ground, such as soil and grass, sand or snow, more for a stronger cause. Debris SHALL fall, come to rest and disappear.

#### Scenario: Spinning wheels
- **WHEN** driven wheels spin on the floor
- **THEN** pieces of the ground fly out behind them, away from the direction in which the tires push the car

#### Scenario: Landing
- **WHEN** a car lands hard on the floor
- **THEN** dust and clods burst out from its wheels

#### Scenario: Boosting at the ground
- **WHEN** a boost flame points at the floor from close by
- **THEN** it blows dust away

#### Scenario: Scorched ground
- **WHEN** a car is demolished or a goal explodes at the floor
- **THEN** a dark patch remains there and fades like tire marks

#### Scenario: Seeing the ball
- **WHEN** the ball is near dust or behind it
- **THEN** the ball and its color can still be seen clearly

#### Scenario: Pause and slow motion
- **WHEN** play is paused or a replay runs in slow motion
- **THEN** debris stands still or moves slowly along with everything else

#### Scenario: Low quality
- **WHEN** the player selects low quality
- **THEN** there are fewer marks and less debris, and slides still leave marks
