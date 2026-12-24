# sound Specification

## Purpose

Defines what the player hears, so that every hit and goal feels strong and sound tells the player about things they cannot see.

## Requirements

### Requirement: Car sounds
Each car SHALL have an engine sound that follows its speed and throttle, and boosting, powersliding and reaching supersonic speed SHALL each have their own sound.

#### Scenario: Accelerating
- **WHEN** a car speeds up from standing still
- **THEN** its engine rises in pitch with its speed

#### Scenario: Boost runs out
- **WHEN** a car stops boosting or its tank becomes empty
- **THEN** its boost sound stops

#### Scenario: Demolished car
- **WHEN** a car is demolished
- **THEN** its engine and boost are silent until it respawns

### Requirement: Action sounds
Jumps, second jumps, dodges, landings, bumps, demolitions, collected boost pads and respawns SHALL each make a recognizable sound.

#### Scenario: Large and small pads
- **WHEN** a car collects a large boost pad
- **THEN** the sound is fuller than for a small pad

### Requirement: Ball sounds
Ball hits and bounces SHALL make a sound that grows with their strength.

#### Scenario: Hard and soft hits
- **WHEN** the ball is hit hard, and another time touched gently
- **THEN** the hard hit is clearly louder and deeper than the gentle touch

### Requirement: Match sounds
The countdown, the start of play, goals, overtime, the last ten seconds and the end of the match SHALL be marked by sound.

#### Scenario: Goal
- **WHEN** a goal is scored
- **THEN** an explosion and a goal horn are heard at once, however far away the player's car is

#### Scenario: Last ten seconds
- **WHEN** ten seconds or less remain in regulation and the clock is running
- **THEN** each second is marked by a tick

### Requirement: Crowd
A crowd SHALL be heard throughout a match, SHALL grow louder as the ball threatens a goal, and SHALL react to goals and saves.

#### Scenario: Ball near a goal
- **WHEN** the ball moves from midfield toward a goal at speed
- **THEN** the crowd swells, and it settles again when the danger passes

### Requirement: Sound placement
Sounds in the arena SHALL come from the side where they happen in view and SHALL get quieter with distance. During play, the player's own car SHALL stay in the middle.

#### Scenario: Opponent to the right
- **WHEN** an opponent boosts on the right side of the view
- **THEN** it is heard more from the right

#### Scenario: Far away
- **WHEN** a car bounces off a wall at the other end of the arena
- **THEN** it is much quieter than the same bounce beside the player

### Requirement: Sound follows game time
Sound SHALL stop while the match is paused, and SHALL slow down and drop in pitch when the picture is in slow motion.

#### Scenario: Pausing
- **WHEN** the player pauses, or the game loses focus during a match against bots
- **THEN** all arena sounds fall silent, and engines, boost, tires and the crowd are heard again when the match resumes. A short sound that had begun, such as an explosion, does not have to finish

#### Scenario: Slow-motion replay
- **WHEN** a replay slows down around the goal
- **THEN** its sounds slow down with it

#### Scenario: Skipping a replay
- **WHEN** the player skips a replay
- **THEN** its sounds stop at once

#### Scenario: Another tab during a match between two people
- **WHEN** one of two people looks at another tab while the match goes on
- **THEN** nothing is heard from the game until they come back

### Requirement: Menu sounds
Moving through and choosing in menus SHALL make short sounds. Behind the main menu, only a quiet crowd SHALL be heard from the arena.

#### Scenario: Main menu
- **WHEN** bots play behind the main menu
- **THEN** their cars and hits are not heard

### Requirement: Comfortable mix
Sounds happening together SHALL NOT distort, and repeated sounds SHALL vary slightly.

#### Scenario: Everything at once
- **WHEN** a goal, a demolition and four boosting cars are heard at the same moment
- **THEN** the output does not clip

### Requirement: Mute
The player SHALL be able to turn all sound off and on again with one key or gamepad button, and the game SHALL remember this choice.

#### Scenario: Muting during play
- **WHEN** the player presses M
- **THEN** all sound stops, a note on screen says so, and pressing M again brings it back

### Requirement: Starting sound in the browser
Sound SHALL start with the player's first key press or click. The game SHALL stay fully playable without sound.

#### Scenario: Gamepad only
- **WHEN** the browser does not accept a gamepad button as permission to play sound
- **THEN** the menu asks the player to press a key or click to turn sound on

#### Scenario: Sound unavailable
- **WHEN** the browser cannot play sound at all
- **THEN** the game runs silently without an error

### Requirement: Practice sounds
Cars, ball and goals SHALL sound the same in practice as in a match, over a quieter crowd. In training, a made and a missed shot SHALL each have their own short sound.

#### Scenario: Missed shot
- **WHEN** a training shot is missed
- **THEN** a short sound that differs from the one for a made shot is heard

#### Scenario: Shot restarted
- **WHEN** a shot or free play is reset
- **THEN** sounds from before the reset stop at once

### Requirement: Ground sounds
Tires that tear the turf SHALL make a grainy sound that grows with how hard they slip, together with the marks they leave. Other strong contact with the ground SHALL be heard as soil too.

#### Scenario: Powerslide on the floor
- **WHEN** a car powerslides across the turf
- **THEN** a tearing sound is heard that rises and falls with the slip, and soil patters against the car

#### Scenario: Hard start and hard braking
- **WHEN** tires slip in a hard start or in hard braking
- **THEN** the tearing is heard for as long as they leave marks

#### Scenario: Gentle driving
- **WHEN** a car drives without its tires slipping
- **THEN** no tearing or pattering is heard

#### Scenario: Slide on a wall
- **WHEN** a car powerslides on a glass wall
- **THEN** a squeal is heard and no soil

#### Scenario: Flame at the ground
- **WHEN** a boost flame hits the floor from close by
- **THEN** the boost sounds rougher than in the open air

#### Scenario: Explosion at the ground
- **WHEN** a demolition or a goal explosion scorches the floor
- **THEN** soil is heard raining down after the bang

### Requirement: Turf and glass
Landings and ball bounces SHALL sound different on turf and on glass.

#### Scenario: Landing on turf
- **WHEN** a car lands hard on the floor
- **THEN** a deep thud with a crunch of soil is heard, stronger for a harder landing

#### Scenario: Ball against glass
- **WHEN** the ball bounces off a wall as hard as another time off the floor
- **THEN** the bounce off the wall sounds brighter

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
