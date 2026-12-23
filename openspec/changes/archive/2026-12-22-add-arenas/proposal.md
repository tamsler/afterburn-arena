# Proposal

## Why

Cars, ground and sound have all been renewed, but every match still takes place in the same stadium at night. The stadium fills most of the screen, so another one changes the look of the game more than anything else would.

## What Changes

- The player can choose between four arenas:
  - **Neon**: today's stadium at night. It stays the default and looks as it does now.
  - **Daylight**: green mown turf, blue sky with clouds, bright stands.
  - **Dunes**: pale sand under a violet evening sky.
  - **Aurora**: packed snow at night, with northern lights.
- Each arena has its own ground, sky, light, stands and glass. Tracks, dust and debris match the ground: torn turf, sand or snow.
- The choice is a new row, "Arena", in Settings. It applies at once, also in a paused match, and is remembered.
- The chosen arena appears everywhere: behind the menu, in matches, replays, free play and training, and on the "Your car" screen.
- Goal nets, boost pads, the ball marker and boost trails are made visible on bright ground. So far they only add light, which works on a dark floor alone.

### Out of scope

- Any effect on play. All arenas have the same size and shape, the same grip and the same boost pads.
- Sounds of their own. Sand and snow sound like turf for now.
- Weather, a changing time of day, and shadows that follow the sun. Cars and ball keep their round shadows.
- Scenery outside the stadium. The stands hide the horizon, so it would hardly be seen.
- A random arena for each match, and arenas made by players.

## Capabilities

### New Capabilities

- `arenas`: which arenas there are, how one is chosen and remembered, and what must be the same in all of them.

### Modified Capabilities

- `visual-effects`: the stadium is no longer always at night, and the ground is no longer always turf. The ball must be readable in every arena.
- `game-ui`: the arena is one of the settings.

## Impact

- New `src/arenas.ts` with the list of arenas, without Three.js, and `src/render/theme.ts` with the colors and light of each.
- `src/render/arena.ts`, `world.ts`, `ground.ts`, `ball.ts`, and where needed the trails in `effects.ts` and `particles.ts`, take their colors from the theme.
- `src/settings.ts` and `src/ui/menu.ts` for the choice, and `src/ui/style.css` so that text can be read over bright scenes.
- No changes to `src/sim`, `src/bots`, `src/practice` or `src/audio`. Saved settings and results stay valid.
- No new dependencies, and no image files.
- Published as version 1.3.0.
