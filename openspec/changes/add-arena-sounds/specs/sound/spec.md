## ADDED Requirements

### Requirement: Ground of each arena
Tires, landings, ball bounces, flames and explosions at the ground SHALL sound like the ground of the arena: turf, sand or snow.

#### Scenario: Sliding on different grounds
- **WHEN** the same powerslide is driven on turf, on sand and on snow
- **THEN** the three sound clearly different, and all of them rise and fall with the slip

#### Scenario: Landing on snow
- **WHEN** a car lands hard in Aurora
- **THEN** snow is heard being pressed under a deep thud, stronger for a harder landing

#### Scenario: Changing the arena
- **WHEN** the player changes the arena in a paused match and goes on
- **THEN** the ground sounds like the new arena

#### Scenario: Walls
- **WHEN** a car slides, or the ball bounces, on a glass wall
- **THEN** it sounds the same in every arena

### Requirement: Sounds of the goal show
The show after a goal SHALL be heard in step with what is seen, and SHALL differ from arena to arena. It SHALL stay quieter than the explosion and the horn.

#### Scenario: Goal in Dunes
- **WHEN** the fires of a goal shoot up during its show
- **THEN** each burst is heard at the moment it is seen

#### Scenario: Slow motion of a live goal
- **WHEN** the game slows down for a moment as a goal goes in
- **THEN** the sounds of the show begin in step with the picture, but keep their pitch and length, so that they fit the horn

#### Scenario: Goal replay
- **WHEN** a goal is replayed in slow motion
- **THEN** the sounds of its show come later and lower, still in step with the picture

#### Scenario: Pause during the show
- **WHEN** play is paused during a show and goes on later
- **THEN** what was still to come is heard after the pause, and not during it

#### Scenario: Show cut short
- **WHEN** a kickoff, a new training shot, a skipped replay or a change of arena ends a show
- **THEN** none of its sounds begin afterwards

#### Scenario: Seen from far away
- **WHEN** a goal is scored while the player's car is at the other end
- **THEN** its show is heard as loudly as from close by, from the side where the goal is in view
