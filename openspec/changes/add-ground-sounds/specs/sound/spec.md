# Spec Delta

## ADDED Requirements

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
