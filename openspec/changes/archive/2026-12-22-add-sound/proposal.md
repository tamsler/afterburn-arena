# Proposal

## Why

The game is silent, so boosts, hits and goals feel weaker than they look, and the player gets no cue for anything happening off screen. Sound is the first of the features left for later in the original build.

## What Changes

- Add sound effects for driving, jumping, boosting, ball hits, bumps, demolitions, boost pads, the countdown and goals.
- Add an engine for every car that follows its speed, plus boost, powerslide and supersonic sounds.
- Add a stadium crowd that gets louder as the ball nears a goal and reacts to goals and saves.
- Place sounds left or right and near or far, depending on where they happen in view.
- Play sound in goal replays, slowed down together with the picture.
- Add a master volume and a crowd volume to the settings, and a mute key (M).
- Make all sounds in code. No audio files are added, so there is nothing to download or license.

### Out of scope

- Music. It is a matter of taste, needs its own controls, and can be added later through the same volume settings.
- Spoken commentary.

## Capabilities

### New Capabilities

- `sound`: what the player hears during play, replays and menus, how it is placed and mixed, and when it is silent.

### Modified Capabilities

- `game-ui`: the settings gain a master volume and a crowd volume.

## Impact

- New `src/audio` folder. Small additions to `src/game.ts`, `src/settings.ts`, `src/input` and `src/ui`.
- No change to the simulation, the bots or how the game plays.
- No new dependencies. Uses the Web Audio support built into browsers.
- README gains the mute key and the new folder.
