# Proposal

## Why

Every opponent is a bot. Two people at home, each with a computer, cannot play against each other. The simulation already runs without a browser, so one of the two computers can run a match for both.

## What Changes

- A new command, `pnpm host`, starts a small server on one player's computer. It serves the game to both players, runs the match, and prints the address for the other player.
- The other player opens that address in a browser and installs nothing.
- The game that this server serves has a new row in the main menu, "Two players". The first player to choose it waits and sees the address to pass on. The match starts when the second one joins.
- The first player is Blue, and their match length and arena size apply. The second is Orange. Everything else, such as arena, camera, controls and sound, is each player's own choice.
- Both players see each other's body, accent, boost trail and goal explosion. Paint is only for Blue cars, because all paints are close to blue. An Orange player's car is painted in the team color.
- Either player can pause and resume for both. Losing window focus releases the controls but does not pause a match against another person.
- When a player leaves or loses the connection, the match waits. They can come back, or someone else can take the free place.
- Bot matches, free play and training work as before, both on the public site and on the server.

### Out of scope

- Play over the internet, accounts, passwords and finding games automatically.
- Two people on one computer.
- 2v2 and bots in a match between two people. This is the most likely next step, because bots do not need a browser either.
- Goal replays in a match between two people.
- Hiding the network delay by predicting the player's own car. The first playtest shows whether it is needed. If so, it becomes a change of its own.
- Names for players. Each sees the other as "Opponent".
- A server that can be used without the source code, Node.js and pnpm.

## Capabilities

### New Capabilities

- `lan-play`: hosting, joining, playing, pausing, leaving and repeating a match between two people on the same network.

### Modified Capabilities

- `match-flow`: a match can also be 1v1 between two people, and its rematch needs both.
- `goal-replay`: a match between two people has no replays.
- `game-ui`: pausing a match between two people affects both, and offers no restart.
- `player-input`: losing focus does not pause a match between two people.
- `sound`: a match between two people goes on when one of them looks away, and that page is silent.
- `arena-size`: a match between two people uses the size that Blue has chosen.
- `car-customization`: a player's look is also shown to the other player, and on an Orange car.

## Impact

- `src/lan`: new folder for messages, the room that runs a match, the server and the browser's side of the connection.
- `src/game.ts`: the player is no longer always car 0, and a match can be fed by a server instead of being simulated in the page.
- `src/input`: jump presses can be passed on as a count. `src/ui`: new rows and screens. `src/loop.ts`: slow motion after a goal moves here, so that the server can use it too.
- `package.json`: the command `host`, and `ws` with its types as development dependencies. The published site gets no new dependency and no code for playing together.
- README and AGENTS.md, which say that there is no server.
- Saved settings, controls and training results stay valid. Settings are saved per address, so the game on the server starts with its own defaults.
- Published as version 1.7.0.
