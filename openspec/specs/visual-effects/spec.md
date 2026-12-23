# visual-effects Specification

## Purpose

Defines the stadium look that all arenas share and the animated feedback that makes play readable and exciting.

## Requirements

### Requirement: Stadium
Every arena SHALL look like a stadium with clear field lines, team-colored ends that glow, and an animated crowd.

#### Scenario: Knowing which end is which
- **WHEN** the player looks toward either end of the arena
- **THEN** its lighting color shows which team defends it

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

### Requirement: Movement effects
Boosting, supersonic speed, powersliding, jumping, dodging and landing SHALL each have their own visual effect.

#### Scenario: Boosting
- **WHEN** a car boosts
- **THEN** a flame and a glowing team-colored trail stream from the back of the car

### Requirement: Impact effects
Ball hits SHALL produce effects that grow with the strength of the hit.

#### Scenario: Hard hit
- **WHEN** the ball is hit hard
- **THEN** there is a visibly larger flash and shockwave than for a gentle touch

### Requirement: Goal and demolition explosions
Goals and demolitions SHALL set off large explosions, and goals SHALL throw nearby cars away from the goal.

#### Scenario: Goal scored
- **WHEN** a goal is scored
- **THEN** the ball explodes in the scoring team's color, the stadium lights and crowd react, and nearby cars are thrown back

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

### Requirement: Smooth animation
The game SHALL animate smoothly at the display's refresh rate and SHALL run at the same game speed on any display.

#### Scenario: Different refresh rates
- **WHEN** the same match is played on a 60 Hz and a 120 Hz display
- **THEN** cars and ball move at the same speed on both

### Requirement: Graphics quality
The player SHALL be able to choose a graphics quality level to suit their computer.

#### Scenario: Low quality
- **WHEN** the player selects low quality
- **THEN** costly effects are reduced while the game stays fully playable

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

### Requirement: Living goals
Goals SHALL react to play. They SHALL NOT change how anything moves.

#### Scenario: Shot at the goal
- **WHEN** the ball flies toward a goal
- **THEN** the lights of that goal become livelier the closer it gets, and calm down when the danger is over

#### Scenario: Goal scored
- **WHEN** a goal is scored
- **THEN** that goal puts on a short show in the color of the team that scored, which differs from arena to arena, and its net or cloth billows away from the explosion

#### Scenario: Goal replay
- **WHEN** the goal is replayed in slow motion
- **THEN** the same show runs again, slowed down, until the replay ends

#### Scenario: Pause
- **WHEN** play is paused during the show
- **THEN** the show stands still

#### Scenario: Next kickoff
- **WHEN** the next kickoff or training shot begins
- **THEN** both goals look as they did before

#### Scenario: Goal in free play
- **WHEN** the ball returns after a goal and play goes on at once
- **THEN** the show runs to its end and does not repeat
