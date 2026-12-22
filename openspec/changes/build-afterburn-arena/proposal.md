# Proposal

## Why

There is no quick way to play fast, physics-driven car soccer in a browser tab: the established games need an install, an account and a launcher. Afterburn Arena is an original take on the genre that opens from a URL and gets a player into a 1v1 or 2v2 match against bots within a few clicks, with animation and effects that make every hit and goal feel big.

## What Changes

- Add a browser game with two modes, **1v1** and **2v2**. One person plays; bots fill every other car.
- Add an enclosed arena with curved wall transitions, two recessed goals and a physically simulated ball.
- Add the full driving moveset: boost, jump, double jump, directional dodges, air control for aerials, powerslide, and driving on walls and ceiling.
- Add boost pads and a per-car boost tank.
- Add demolitions: a supersonic hit destroys an opposing car, which respawns shortly after.
- Add match rules: kickoff countdown, clock, score, goals, sudden-death overtime, results and rematch.
- Add bots with three difficulty levels that use the same controls and physics as the player, and split attack and support roles in 2v2.
- Add cinematic, skippable goal replays.
- Add a neon night-stadium look with bloom, boost trails, impact effects, goal explosions and an animated crowd.
- Add keyboard and gamepad support with automatic switching.
- Add menus, HUD, pause and settings.

### Out of scope

- Online multiplayer. The simulation is kept separate from rendering so an authoritative server can be added as a later change.
- Local split-screen.
- Sound and music, and car customization. Both were considered and left for later.
- Touch controls and mobile layouts.

### Originality

The game uses its own car designs, arena shape, boost pad layout, HUD and names. It does not use assets, logos or names of cars and arenas from Rocket League or any other game.

## Capabilities

### New Capabilities

- `arena-physics`: arena boundaries, ball motion, ball-to-car and car-to-car contact, and what counts as a goal.
- `car-handling`: ground, wall and air movement, jumps, dodges, powerslide and recovery.
- `boost`: the boost tank, boost pads and supersonic speed.
- `demolitions`: when a car is destroyed, and how it respawns.
- `match-flow`: modes, kickoff, clock, scoring, overtime, results and rematch.
- `bots`: computer-controlled cars, difficulty and teamwork.
- `goal-replay`: recording and playing back goals.
- `player-input`: keyboard and gamepad controls.
- `game-camera`: chase camera, ball camera and arena-aware framing.
- `visual-effects`: the look of the arena and cars, and animated feedback for game events.
- `game-ui`: menus, HUD, pause and settings.

### Modified Capabilities

None.

## Impact

- New codebase; nothing existing is affected.
- Runtime dependency: `three`. Development dependencies: TypeScript, Vite, Vitest, Playwright. Package manager: pnpm.
- Runs entirely in the browser with no backend and builds to static files. Needs a desktop browser with WebGL 2.
- Settings are stored in the browser's local storage. No data leaves the machine.
