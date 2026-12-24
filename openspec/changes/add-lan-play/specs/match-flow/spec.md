# Spec Delta

## MODIFIED Requirements

### Requirement: Match modes
The game SHALL offer 1v1 and 2v2, with the player in one car and bots in all others. When it comes from a server on the local network, it SHALL also offer 1v1 between two people, without bots.

#### Scenario: Starting 2v2
- **WHEN** the player starts a 2v2 match
- **THEN** the player has one bot teammate and faces two bot opponents

#### Scenario: Two people
- **WHEN** two people start a match against each other
- **THEN** each drives one car, and there are no others

### Requirement: Rematch
The results screen SHALL let the player start a rematch with the same settings or return to the menu. A rematch between two people SHALL start when both have chosen it.

#### Scenario: Rematch
- **WHEN** the player chooses rematch
- **THEN** a new match starts with the same mode and difficulty, a fresh clock and a 0–0 score

#### Scenario: One of two people wants a rematch
- **WHEN** only one of two people has chosen rematch
- **THEN** that player sees that the game waits for the other one, and can still leave

#### Scenario: Both want a rematch
- **WHEN** both have chosen rematch
- **THEN** a new match starts for both, with the same teams, a fresh clock and a 0–0 score
