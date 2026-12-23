# Spec Delta

## MODIFIED Requirements

### Requirement: Difficulty levels
The game SHALL offer Rookie, Pro and Ace difficulty, each stronger than the one before at every arena size.

#### Scenario: Ace against Rookie
- **WHEN** Ace bots play a series of matches against Rookie bots, at any arena size
- **THEN** the Ace bots win most of them

#### Scenario: Aerial play
- **WHEN** the ball is high and reachable
- **THEN** Ace bots may fly to it, and Rookie bots do not

#### Scenario: Large arena
- **WHEN** bots of the same level play a series of matches in a Large arena
- **THEN** both sides use the whole field, defend their goal and score
