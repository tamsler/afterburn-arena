# Proposal

## Why

Goals are what players look at most, and they are the oldest part of the stadium: a thin frame around a square grid, the same in every arena but for its color. The stands show through the net, which washes out the team color.

## What Changes

- Each arena gets a goal of its own that suits its theme:
  - **Neon, the gate**: three dark metal plates, one behind the other, with lit edges and arrows that point into the mouth. Inside, frames of light lead to a wall of hexagons.
  - **Daylight, the stadium goal**: white posts and a real rope net in front of cloth in the team color, below an arch of white steel tubes with banners and a display.
  - **Dunes, the sun gate**: two stone pylons with lit carvings, fire bowls on top, a sun disc over the bar, and woven cloth inside. The fire at the Blue end is blue.
  - **Aurora, the ice crown**: dark rock from which ice crystals grow, lit from their roots in the team color, around a tunnel of cracked black ice.
- Every goal has a closed, dark inside, so that team color and ball stand out from it.
- Goals react: their lights run faster when the ball flies toward them. When a goal falls, each puts on a short show of its own, and nets and cloth billow away from the explosion.
- Neon's goals change too. The rest of Neon stays as it is.

### Out of scope

- Any effect on play. Size, position, posts, crossbar and the space inside stay the same.
- A choice of goals. The goal belongs to its arena.
- Sounds of their own for each goal.
- A net that catches the ball. The ball explodes as soon as it is over the line, so it never gets there.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `arenas`: each arena has its own goals, and their mouths can be told apart from what surrounds them.
- `visual-effects`: goals react to the ball and to a goal being scored.

## Impact

- New `src/render/goals.ts`, or a folder with one file for each design. The goal code in `src/render/arena.ts` is removed, and the glass there becomes clearer around the goals.
- `src/render/theme.ts` says which goal belongs to an arena. `world.ts` and `effects.ts` pass on the ball and the goals that are scored.
- No changes to `src/sim`, `src/bots`, `src/practice` or `src/audio`. Saved settings and results stay valid.
- No new dependencies, and no image or model files.
- Published as version 1.4.0.
