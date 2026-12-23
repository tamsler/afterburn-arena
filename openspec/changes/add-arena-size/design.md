# Design

## Context

- `ARENA` in `src/sim/constants.ts` is a global constant. `src/sim/arena.ts` works out the outline from it once, when it is loaded, and the simulation, bots, practice, drawing and sound all read it.
- Some positions are plain numbers that only fit today's size: the boost pads, the respawn places, the limit of ±38 m in `src/bots/drive.ts`, several distances in `src/bots/bots.ts`, and the side lines at 38.5 m in the floor shader.
- The length is written as text into the shaders of floor, glass and barrier in `src/render/arena.ts`.
- Building the whole arena for drawing takes about 32 to 65 ms, mostly for the 8000 spectators. Building a shader takes longer and causes a visible pause.
- A trial with 96 × 122 m, pads moved outward by a fifth and nothing else changed showed that walls, stands, goals and bots work. In 12 bot matches of 4 minutes at each size, goals fell from 72 to 39. In 1v1 the ball was hit about 13 instead of 17 times a minute, in 2v2 about as often as before. Twelve matches are few, so these numbers only show the direction.

## Goals / Non-Goals

**Goals:**

- Standard gives exactly the same result as 1.5.0 for the same seed and inputs.
- One source for the size of what is being played and shown.
- A further size is one more entry in a table, plus its own bot tuning.

**Non-Goals:**

- Changing the size of a running match.

## Decisions

### Sizes are entries in a table

A table in `src/sim` lists each size with half width, half length, boost pads and respawn places. Everything else, such as goals, height, curves and corner cuts, is shared. The outline of each size is worked out once and kept.

A slider was the alternative. Every value in between would need its own pads and bot tuning, and none of them could be tested properly.

### The size belongs to the match

The match holds its field, and functions that ask for walls or goals are given that field. A global that is switched when a match starts would need fewer edits, but a wrong or late switch would go unnoticed, and two matches of different sizes could not run in one test.

Drawing, cameras, tracks and sound take the field from the session that is running. Only the scene behind the menu and the "Your car" screen use the setting directly. Entering and leaving training therefore changes the size too when Large is chosen.

### When a change applies

As with match length, a new match, restart, rematch or free play uses the current choice. Behind the main menu, the match shown there starts again in the new size at once, so the player sees the difference. In a paused session nothing changes, and a short note at the row says that it applies from the next start.

### Changing the size keeps the shaders

The lengths in the shaders become uniforms, and materials are kept for good. Only shapes that depend on the size are built, and the old ones are released. Goals are moved, not built again. The change happens at a start, never during play.

Releasing the materials along with the shapes would be simpler, but the shaders would then be built again, with a pause each time.

### Kickoff stays close

The kickoff places keep their distance from the ball, so the first seconds feel as they do today. In Large there is then more room behind the cars. Respawn places keep their distance from the goal.

### More pads in Large

Large has 66 pads instead of 44, in line with its larger area, placed by hand around the same pattern and mirrored for both teams. Moving today's pads outward, as in the trial, makes the ways between them a fifth longer and leaves bots and players short of boost.

### Bots are tuned after the size is approved

Distances in the bot code that describe a place on the field are taken from the field. Distances that describe driving or hitting stay. These are where a bot clears instead of shooting, and up to where it falls back when a rival is faster. No tuning per size was needed: with that and the additional pads, bots in Large score nearly as often as in Standard. Letting defenders stay further back as well was tried. It lowered the number of goals and did not lead to more saves. Close to the goal, bots save about the same share of shots at both sizes. The results count fewer saves in Large only because a touch at kickoff counts as a shot when the ball would reach the goal within 2.5 seconds, which happens more often on the shorter field. The user drives in Large before this step, because another size would undo the tuning.

## Risks / Trade-offs

- [Standard changes by accident] → The first step only passes the field through. It is finished when matches with fixed seeds end in exactly the same state as in 1.5.0 and fixed views look the same.
- [A fixed number is overlooked] → Tests run at both sizes: nothing leaves the arena, pads are inside and mirrored, bots use the whole field.
- [Large feels empty in 1v1] → Standard stays the default, and the user judges Large in both modes before the bots are tuned.
- [Bots still score less in Large] → Some of this is natural with longer ways. The aim is at least three quarters of the goals of Standard, measured over at least 40 matches at each size.
- [More floor, stands and pads cost time] → Frame time is compared with 1.5.0 in every arena and at every quality level. The number of spectators stays the same.
- [Memory grows with each change of size] → A test changes the size many times and checks that the number of shapes and shaders stays the same.
