# visual-effects Specification

## Purpose

Defines the neon night-stadium look and the animated feedback that makes play readable and exciting.

## Requirements

### Requirement: Neon night stadium
The arena SHALL look like a night-time stadium with glowing lines, team-colored ends and an animated crowd.

#### Scenario: Knowing which end is which
- **WHEN** the player looks toward either end of the arena
- **THEN** its lighting color shows which team defends it

### Requirement: Original animated cars
Cars SHALL be original designs, painted in shades that show their team, with wheels that spin and steer, a body that leans with movement, and lights in the team color.

#### Scenario: Turning at speed
- **WHEN** a car turns at speed
- **THEN** its front wheels steer and its body leans

#### Scenario: Telling teams apart
- **WHEN** cars of both teams are on screen
- **THEN** the paint and lights of each car show which team it belongs to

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
The game SHALL show where the ball is above the ground and where it is when it is off screen.

#### Scenario: Ball in the air
- **WHEN** the ball is in the air
- **THEN** a marker on the ground shows the spot directly below it

#### Scenario: Ball off screen
- **WHEN** the ball is outside the view
- **THEN** an indicator at the edge of the screen points toward it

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
