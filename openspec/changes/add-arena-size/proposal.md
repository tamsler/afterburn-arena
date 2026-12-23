# Proposal

## Why

The arena measures 80 × 102 m, and every match is played at that size. A larger one gives room for long passes, flights and boosting, above all in 2v2.

## What Changes

- The player can choose between two arena sizes:
  - **Standard**: 80 × 102 m. It stays the default and plays and looks exactly as it does now.
  - **Large**: 96 × 122 m, a fifth longer and wider.
- The choice is a new row, "Arena size", in Settings, and is remembered. It works with every arena.
- Matches and free play use the chosen size. In a paused match or free play it applies from the next start, because cars and ball cannot be moved into another field in the middle of play. The row says so.
- Large has more boost pads, so that the way from one to the next is about as long as today.
- Bots are tuned for Large, so that they reach the ball, defend and score there too.
- Training always takes place at Standard size, so that its shots and best results stay valid.

### Out of scope

- A slider or free numbers. Boost pads, bots and tests need known sizes. Another fixed size can be added later as one more entry.
- Other shapes, a higher ceiling, larger goals, and teams of three.
- Any change to how cars and ball move.

## Capabilities

### New Capabilities

- `arena-size`: which sizes there are, where and when the choice applies, and what stays the same in all of them.

### Modified Capabilities

- `arenas`: play is the same in all arenas of the same size.
- `bots`: the order of the difficulty levels holds at every size.
- `game-ui`: the arena size is one of the settings.

## Impact

- `src/sim`: the size becomes part of a match. Walls, goals, boost pads, kickoff and respawn places are read from it.
- `src/bots` and `src/practice`: positions on the field follow the size of the match.
- `src/render` and `src/audio`: field, walls, stands, goals, cameras, tracks and the sound of the crowd follow the size of what is being shown.
- `src/settings.ts` and `src/ui/menu.ts` for the choice, and README and AGENTS.md, which say that all arenas have the same size.
- Saved settings, controls and training results stay valid.
- No new dependencies.
- Published as version 1.6.0, after 1.5.0.
