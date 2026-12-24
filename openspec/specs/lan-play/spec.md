# lan-play Specification

## Purpose

Lets two people on the same home network play 1v1 against each other, with a server that runs on one of their computers.

## Requirements

### Requirement: Hosting
One command SHALL start a server that serves the game to the local network and runs the match. It SHALL print the address for the player on this computer and every address at which other computers may reach it.

#### Scenario: Starting the server
- **WHEN** the host runs the command
- **THEN** the game can be opened on the host's computer, and the address for the other player is printed

#### Scenario: Port already in use
- **WHEN** another program uses the server's usual port
- **THEN** the server uses another one, and the printed addresses contain it

#### Scenario: Stopping the server
- **WHEN** the host stops the command
- **THEN** nothing goes on running, and players who are connected are told that the connection was lost

### Requirement: Joining without installing
The second player SHALL need only a supported desktop browser and the host's address.

#### Scenario: Second computer
- **WHEN** a player on another computer in the same network opens the address
- **THEN** the game loads from the host and can join the match, without access to the internet

### Requirement: Where two-player matches are offered
The main menu SHALL offer a two-player match only when the game comes from such a server. Bot matches, free play and training SHALL work there as everywhere else.

#### Scenario: Public site
- **WHEN** the game is opened on the public site
- **THEN** no two-player match is offered, and the game does not look for a server

#### Scenario: Served by a host
- **WHEN** the game is opened from the host's address
- **THEN** the main menu offers "Two players" next to everything else, and all rows fit in a window of 1280×720

### Requirement: Waiting and starting
The first player to join SHALL wait and be shown the address for the other player. The match SHALL start with a kickoff as soon as the second player joins.

#### Scenario: First player
- **WHEN** a player chooses "Two players" and nobody else has joined
- **THEN** a screen says that the game waits for the other player, shows the address to open, and lets the player go back

#### Scenario: Second player
- **WHEN** a second player joins
- **THEN** both see the same countdown, and the match begins

#### Scenario: Third player
- **WHEN** someone chooses "Two players" while two people are playing
- **THEN** they are told that the match is full, and the match is not disturbed

### Requirement: Teams and match settings
The first player SHALL be Blue and the second Orange. The match SHALL use the match length and arena size that the Blue player has chosen when it starts. All other settings SHALL be each player's own.

#### Scenario: Different settings
- **WHEN** Blue has chosen 3 minutes, a Large arena and Neon, and Orange 5 minutes, Standard and Dunes
- **THEN** both play 3 minutes in a Large arena, which looks like Neon for Blue and like Dunes for Orange

#### Scenario: Playing as Orange
- **WHEN** the second player drives
- **THEN** camera, boost gauge, sounds, messages and result are those of the Orange car

### Requirement: Same match for both
Both players SHALL see the same score, clock, goals, hits and result. The server SHALL decide them by the same rules and physics as in a match against bots.

#### Scenario: Goal
- **WHEN** a player scores
- **THEN** both see the goal, the same score and the same next kickoff, "You scored" on one screen and "Opponent scored" on the other

#### Scenario: End of a match
- **WHEN** the match ends
- **THEN** one player sees a victory and the other a defeat, with the same statistics

### Requirement: Responsive driving
When a message takes up to 10 ms to the host and back, a car SHALL visibly react within 100 ms, on average, after a control is pressed. Neither player SHALL have an advantage other than this time on the way.

#### Scenario: Pressing jump
- **WHEN** a player taps jump very briefly
- **THEN** their car jumps exactly once, on both screens

#### Scenario: Same computer
- **WHEN** both players' pages run on the host's computer
- **THEN** both cars react equally fast

### Requirement: Uneven network
Cars and ball SHALL move smoothly when updates arrive up to 30 ms late. After a longer gap, the game SHALL go on from the current state instead of playing back what was missed.

#### Scenario: Short delays
- **WHEN** updates arrive between 0 and 30 ms late
- **THEN** cars and ball neither stop nor jump

#### Scenario: Slow motion after a goal
- **WHEN** the match slows down after a goal
- **THEN** both players see even slow motion without stutter

#### Scenario: Long gap
- **WHEN** no update arrives for a second and then the connection recovers
- **THEN** both players see the same current moment again

#### Scenario: Hidden page
- **WHEN** a player looks at another tab for ten seconds and comes back
- **THEN** the current moment of the match is shown, without a burst of old sounds and effects, and they have kept their place

### Requirement: Pausing together
Either player SHALL be able to pause and to resume. Both SHALL see that the match is paused. After a pause, a 3-second countdown SHALL be shown before cars and ball move on from where they were.

#### Scenario: Pausing
- **WHEN** a player pauses
- **THEN** cars, ball and clock stop for both, and the other player sees who paused and can resume

#### Scenario: Resuming
- **WHEN** either player resumes
- **THEN** both see the countdown, and the match continues with the same positions, speeds and clock

### Requirement: Leaving and coming back
When a player leaves or their connection is lost, the match SHALL wait and tell the other player. Whoever joins next SHALL take the free place in the same match. The match SHALL end when both players have left.

#### Scenario: Reloading the page
- **WHEN** a player reloads the page and chooses "Two players" again
- **THEN** they are back in their car, and the match continues after a countdown

#### Scenario: Trying again at once
- **WHEN** a player loses the connection and joins again before the server has noticed
- **THEN** they get their own place back and are not told that the match is full

#### Scenario: The other player does not return
- **WHEN** a player waits for the other one
- **THEN** they can leave the match and use the rest of the game

#### Scenario: Connection breaks without notice
- **WHEN** a computer disappears from the network
- **THEN** the match stops within 5 seconds and waits, and the computer that disappeared says that the connection was lost and offers to try again

### Requirement: Limits of the server
The server SHALL offer nothing but the game and the match, SHALL accept only controls and choices that the game itself allows, and SHALL refuse connections from pages of other websites.

#### Scenario: Invalid message
- **WHEN** a connection sends something that is damaged or out of range
- **THEN** the match goes on undisturbed, and no car does what a player could not do

#### Scenario: Message that is too large
- **WHEN** a connection sends more at once than the game ever does
- **THEN** only that connection is closed, and if it belonged to a player, the match waits as when a player leaves

#### Scenario: Another website
- **WHEN** a page of another website tries to connect to the server
- **THEN** the connection is refused
