# Proposal

## Why

A match is the only way to drive, so a player who wants to learn dodges, aerials or saves has to do it against bots, with a clock running and a kickoff after every goal. Practice alone, with the ball always at hand, is the quickest way to get better at this kind of game.

## What Changes

- Add free play: the player alone in the arena with the ball, with no clock, score, bots, kickoffs or replays.
- Add training: three packs of 8 set shots each, for shooting, aerials and saves. A shot is repeated until it is made or skipped, and each pack ends with a result.
- Add two practice controls. In free play they reset the ball and car, and bring the ball to the car. In training they restart the shot, and skip to the next one.
- Add a choice of unlimited or normal boost for free play. Unlimited is the default, and the choice is in the pause menu.
- Remember the best result for each training pack.
- Add free play and training to the main menu, with matching pause menus and in-game display.

### Out of scope

- An editor for making or sharing shots.
- Random or mirrored variations of a shot. Every try at a shot is identical, which is what makes repetition useful.
- Bots in free play or training.
- Lessons that teach the controls step by step.

## Capabilities

### New Capabilities

- `free-play`: driving alone with the ball, what happens after a goal, and getting the ball back at once.
- `training`: the shot packs, how a try starts and ends, moving between shots, and results.

### Modified Capabilities

- `game-ui`: the main menu offers both practice modes, the match display is limited to matches, and pausing works in practice.
- `player-input`: two practice controls on keyboard and gamepad.
- `boost`: the tank does not drain in free play with unlimited boost.
- `goal-replay`: replays are shown only in matches.
- `sound`: the results of training shots are heard, and practice has only a quiet crowd.

## Impact

- New `src/practice` folder for free play, training and the list of shots.
- `src/sim/match.ts` gains a practice setting that leaves out the clock, countdown and kickoffs. Matches must play exactly as before.
- Smaller changes to `src/game.ts`, `src/settings.ts`, `src/input`, `src/ui`, `src/audio` and `src/bots`.
- No new dependencies.
- README gains the two modes, the new controls and the new folder.
