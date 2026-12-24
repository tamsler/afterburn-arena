# arenas Specification

## Purpose

Defines the arenas a player can choose between, and what stays the same in all of them.

## Requirements

### Requirement: Choice of arenas
The game SHALL offer at least four arenas that differ clearly in ground, sky and light, and at least one of them SHALL be in daylight. The neon stadium at night SHALL be the default.

#### Scenario: First visit
- **WHEN** a player opens the game for the first time
- **THEN** the neon stadium is shown

#### Scenario: Telling arenas apart
- **WHEN** two arenas are seen from the usual camera behind the car
- **THEN** their ground and sky are clearly different

### Requirement: Changing the arena
A change of arena SHALL be visible at once and without a noticeable pause, in the menu and in a paused match, and the game SHALL remember the choice.

#### Scenario: Choosing from the main menu
- **WHEN** the player changes the arena in the settings
- **THEN** the scene behind the menu shows the new arena at once

#### Scenario: Changing during a match
- **WHEN** the player pauses a match, changes the arena and resumes
- **THEN** the match goes on in the new arena with the same score, clock, positions and tire marks

#### Scenario: Reloading the page
- **WHEN** the player chooses an arena and reloads the page
- **THEN** that arena is shown

### Requirement: Where the arena appears
The chosen arena SHALL be shown in matches, replays, free play, training, behind the menu and on the "Your car" screen.

#### Scenario: Starting training
- **WHEN** the player starts a training pack
- **THEN** it takes place in the chosen arena

#### Scenario: Goal replay
- **WHEN** a goal is replayed
- **THEN** the replay shows the same arena

### Requirement: Same play everywhere
At the same arena size, the arena SHALL NOT change how cars and ball move, how bots play, or where walls, goals and boost pads are.

#### Scenario: Same inputs, different arenas
- **WHEN** the same match is played with the same inputs and the same size in two arenas
- **THEN** cars and ball move identically

### Requirement: Equally readable everywhere
In every arena the ball, both teams' cars with any paint, boost trails, boost pads, field lines and goals SHALL be easy to see from the usual camera, and both ends SHALL show their team. The match display and all menus SHALL be easy to read over every arena.

#### Scenario: Cars on bright ground
- **WHEN** cars of both teams, with any paint and accent, are on the ground of any arena
- **THEN** each stands out from the ground, and it is clear which team it belongs to

#### Scenario: Ball on the ground
- **WHEN** the ball lies or rolls on the ground of any arena
- **THEN** it stands out from the ground from the usual camera

#### Scenario: Text over a bright scene
- **WHEN** the match display or a menu is shown over the brightest part of any arena
- **THEN** all of its text can be read, including hints and the version number

#### Scenario: Ball against the sky
- **WHEN** the ball is high in the air in front of the sky of any arena
- **THEN** its outline can be seen clearly

#### Scenario: Boost pads
- **WHEN** boost pads are ready or have just been used
- **THEN** the difference can be seen in every arena

### Requirement: Goals of their own
Each arena SHALL have goals whose shape and material suit its theme, in the color of the team that defends them.

#### Scenario: Telling arenas apart by their goals
- **WHEN** the goals of two arenas are seen from midfield
- **THEN** their outlines are clearly different

#### Scenario: Telling the ends apart
- **WHEN** either goal of any arena is seen from the usual camera
- **THEN** its color shows which team defends it

#### Scenario: Changing the arena
- **WHEN** the player changes the arena
- **THEN** its goals appear with it, without a noticeable pause

### Requirement: Goal mouth
The opening of every goal SHALL be marked by a lit edge exactly where the ball can enter. Nothing that looks solid SHALL stand in the opening or in the field.

#### Scenario: Aiming beside the post
- **WHEN** the ball hits the wall just outside the lit edge
- **THEN** it bounces off, in every arena

#### Scenario: Ball in the goal mouth
- **WHEN** the ball is in front of a goal or in its opening, in any arena
- **THEN** it stands out clearly from the inside of the goal

#### Scenario: Driving on the wall beside a goal
- **WHEN** a car drives on the wall beside or above a goal
- **THEN** it passes through nothing that looks solid
