# bots Specification

## Purpose

Defines computer-controlled cars that give the player worthwhile opponents and teammates in both modes.

## Requirements

### Requirement: Same rules as the player
Bots SHALL drive through the same controls, physics and boost limits as the player.

#### Scenario: Bot out of boost
- **WHEN** a bot's tank is empty
- **THEN** it cannot boost until it collects a pad

### Requirement: Purposeful play
Bots SHALL contest kickoffs, attack the opposing goal, defend their own goal and collect boost.

#### Scenario: Ball heading for the bot's goal
- **WHEN** the ball is moving toward a bot's own goal
- **THEN** the bot moves to intercept it or to cover the goal

#### Scenario: Open goal
- **WHEN** a bot has the ball in front of an undefended goal
- **THEN** it tries to hit the ball toward that goal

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

### Requirement: Team roles
In 2v2, bots on the same team SHALL avoid both going for the ball at once, and SHALL adapt to a human teammate.

#### Scenario: Two bot teammates
- **WHEN** both bots on a team could go for the ball
- **THEN** the one that can reach it sooner attacks and the other takes a supporting position

#### Scenario: Human teammate attacking
- **WHEN** the player is clearly closest to the ball
- **THEN** the bot teammate supports instead of competing for it

### Requirement: Bots recover when stuck
A bot that is overturned or making no progress SHALL free itself within a few seconds.

#### Scenario: Bot wedged in a corner
- **WHEN** a bot is trying to drive but has barely moved for 2 seconds
- **THEN** it backs up, turns or jumps to get free
