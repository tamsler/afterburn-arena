# Spec Delta

## MODIFIED Requirements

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
