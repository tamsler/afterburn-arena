# Design

## Context

- Each car has a voice of continuous sounds: engine, boost, slide and wind. Short sounds are started by events and limited to 24 at once.
- The slide sound depends only on the powerslide button and speed. Hard starts and braking are silent, although they now leave marks.
- The renderer already works out how hard each tire tears the ground, from 0 to 1, for marks and dust.
- Events for landings and bounces carry the direction of the surface, so turf and glass can be told apart.

## Goals / Non-Goals

**Goals:**

- What is heard matches what is seen, in live play and in replays.
- The tearing is satisfying in a long slide and not tiring over a whole match.
- The ball, boost and opponents are still heard clearly through it.

**Non-Goals:**

- A sound for every clod.

## Decisions

### The sound follows the marks

The renderer hands over one number for each car: how hard its tires tear the ground. The sound of tearing follows it. Slides, starts, braking and landings then need no rules of their own, and a mark is never silent. Working it out again from the frame was the alternative, but it needs the speed of the drawn wheels, and the two could drift apart.

### Tearing is grainy, not a hiss

Plain filtered noise sounds like wind. Two layers are used instead: a low rumble, and noise whose loudness is broken up at random many times a second, so that it crackles like soil and roots giving way. Harder slip is louder, lower and denser. The broken-up noise is made once and shared, so it costs one more source per car and nothing per frame.

### Pattering is part of the car's voice

Soil hitting the car is a third layer with sparse, sharp grains from a shared buffer of its own, only at strong slip. The buffers are several seconds long and differ in length, and each car starts at another place in them, so that no rhythm is heard. One short sound per clod was the alternative. It would use up the limit of 24 short sounds and push out hits.

### Turf and glass

Landings and bounces choose their sound by the surface: soft and deep with a crunch on turf, short and bright on glass and the curves. The same rule as for marks and dust decides what counts as turf, and whether an explosion or a flame reaches the ground. It is written once, so that the two cannot drift apart.

### Mix

The new sounds stay below boost and ball hits. The levels are in the tables with the others. Tearing replaces the squeal on turf instead of adding to it.

## Risks / Trade-offs

- [It is tiring in a long match] → It is silent in normal driving, and the user's verdict decides before publishing.
- [It hides the ball or boost] → Measured levels, a test that nothing distorts when everything sounds at once, and the user's verdict.
- [Low sounds are lost on small speakers] → The crackle carries the character at higher pitches.
