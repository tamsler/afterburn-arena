# Design

## Context

- Tearing, pattering and the flame at the ground are continuous sounds in each car's voice. They filter two shared buffers of random grains, `crackle` and `patter`. Landings, bounces and falling soil are short sounds that use the same buffers.
- Sound does not know the arena. It reads the same frames and events as the graphics, and may not import Three.js.
- The show after a goal lasts 3.2 seconds of game time. When its parts happen is written in the files that draw them: the fires at 0.87 and 1.67 seconds, the crown of ice from 0.1 to 1.2 seconds.
- At a goal, the explosion lasts 1.7 seconds and the horn 2, in B flat major. In a replay, game time runs at 0.28 of its speed around the goal and then speeds up, and the clip ends 1.1 seconds after the goal.

## Goals / Non-Goals

**Goals:**

- Eyes closed, sand, snow and turf can be told apart by one slide.
- The show sounds as if it caused what is seen, also in slow motion.
- Nothing hides the ball, boost, the horn or opponents.

**Non-Goals:**

- Realistic recordings of sand, snow, fire or ice.

## Decisions

### One table for what grounds sound like

`arenas.ts` says for each arena whether its ground is turf, sand or snow. A table in `src/audio` holds for each ground which grains it uses, their pitch, density and loudness. The voice of a car and the recipes of short sounds read it. Turf keeps today's numbers, so Neon and Daylight sound exactly as before. A separate set of sound names for each ground was the alternative. It would triple the names and the rules for choosing them.

### New grains for sand and snow

A different filter on the grains of turf would still sound like turf. Sand gets very many tiny grains, which blend into a soft, uneven hiss. Snow gets clusters of grains with a short, narrow tone in them, which is what makes packed snow creak. Both are made once when sound starts, like the others, and that must not add a noticeable pause to the first key press.

### Voices are replaced when the ground changes

A playing buffer cannot be exchanged. Running the grains of all grounds in every car would cost four more sources per car for sounds that are never heard. When the arena changes, the cars get new voices and the old ones fade out within 50 milliseconds. This only happens in menus or a paused match, where the arena is silent.

### The show is played step by step, in game time

A list for each arena says which sound comes how many seconds after the goal. The sound keeps the steps that are still to come and counts them down in game time. They then stay in step with the picture in slow motion, wait in a pause, and are dropped at a kickoff, a skipped replay or a change of arena. Playing one long sound at the goal was the alternative. It would drift apart from the picture, because the speed of a replay changes while the show runs.

The times move into a file without Three.js that the drawing reads too, as already done for turf. So the flame and its roar cannot drift apart.

### Where the show is heard

Its sounds come from the side where the goal is in view, but do not get quieter with distance, like the explosion and the horn. Otherwise a goal from midfield would have no show.

### Room for the horn

The explosion fills the low tones, and the horn the middle. The show therefore stays mostly above them or comes after them, and is quieter than both. Tones in it belong to the chord of the horn, so that they never clash.

### Order of work

Dunes first, because it has a new ground and a show with several steps. The user listens to it before the others are made.

## Risks / Trade-offs

- [Too much at once after a goal] → Levels below explosion and horn, a test that nothing distorts with everything at once, and the user's verdict on Dunes first.
- [Creaking snow is tiring] → It is only heard when tires slip, and the user's verdict decides.
- [Sand is hardly heard over the engine] → Its hiss lies above the engine's tones, and its loudness is measured against that of turf.
- [Quick goals after each other in training] → A new shot drops the steps still to come.
