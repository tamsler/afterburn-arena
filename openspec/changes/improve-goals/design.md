# Design

## Context

- The mouth is 18 m wide and 6.4 m high, and the space behind it 8.5 m deep. Posts and crossbar are solid exactly there, and cars also drive on the wall around it.
- Beside and above the mouth there is room behind the glass: 1.6 m to the barrier, and more above 7.6 m, in front of the first rows of the stands.
- No camera ever leaves the arena or the inside of a goal, so nobody sees a goal from behind.
- The ball explodes as soon as it has crossed the line.
- A mock-up of all four designs, seen at both ends from near and far, showed:
  - Each arena can be recognized by its goal alone, even from midfield.
  - A closed, dark inside brings the team color back.
  - Stone and ice must be neutral in color and take the team color from light. Otherwise ice looks like Blue at the Orange end, and sandstone like Orange at the Blue end.
  - The glass in front of the goals dims whatever stands behind it. It has to be clearer there.
  - Dark orange looks red. It needs a little more yellow.
  - The largest design has about 5,300 triangles, and frame time was no different from today's goals.
- The mock-up leaves open: patterns stretch where the inside curves toward the back, and jump at the edge of the back wall. Some surfaces lie in the same plane and flicker. Nothing moves yet but the lights and the fire.

## Goals / Non-Goals

**Goals:**

- Goals that can be told apart at first sight from midfield, and are worth a look up close.
- What looks open is open, and what looks solid beside the mouth is solid.
- Changing the arena still builds nothing and causes no pause.

**Non-Goals:**

- Exact copies of goals from other games. Themed goals are the idea, and the designs are our own.

## Decisions

### The mouth is the same lit rectangle everywhere

A bright edge marks exactly the opening that the physics know. Everything that differs lies outside it, or inside the tunnel along its walls. No part stands in the field in front of the wall, because cars drive there and would pass through it.

### All goals are built at the start

The shapes of all four designs are made while the game loads, and changing the arena shows one and hides the others. All solid parts share one material. Color, gloss, light and the moment at which a light pulses are stored in the shape. The insides share a second material, which draws the pattern of the current arena. No lights are added.

Tests look at a goal in every arena, because a shader for something hidden is only built when it is first seen.

### The inside follows the physics

The physics round the edges of the back wall with a radius of 2 m, while today's net is a sharp box. The new inside follows that curve, so that cars and ball touch what is seen. Its pattern is measured along the surface and does not stretch there.

### Reactions come from what is on screen

How excited a goal is depends on where the ball is and how it moves, taken from the frame that is drawn. The show starts with the goal event and knows at which end it happened. Both therefore work in replays, in slow motion and during a pause, and are cleared along with the other effects. The show uses the color of the team that scored.

The goal explosion on the "Your car" screen takes place in a goal, so it starts the show as well, in the arena the player has chosen.

### One goal first

Dunes is built completely first, because it needs everything the others use: carved light, cloth that billows, moving parts and fire. The user judges it before the others are built. The other arenas keep today's goals until then.

## Risks / Trade-offs

- [A design hides the ball or a car in the mouth] → The inside stays darker than the ball, and pictures show the ball in front of and inside every goal at both ends.
- [Bright shows distract during play] → They run only after a goal. While the ball approaches, only the lights that are already there change.
- [Neon changes by accident] → Pictures with the goals hidden are the same as in the published version, except for the glass around them.
- [Four designs become four places to fix] → They share the edge of the mouth, the inside, the materials and the reactions, and differ only in shapes, pattern and show.
- [Weak computers] → Frame time is compared with the published version, facing a goal, in every arena and at every quality level.
