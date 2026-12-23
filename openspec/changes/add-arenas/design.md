# Design

## Context

- The colors of the stadium are written into about ten shaders, and light, exposure and bloom are constants in `src/render/world.ts`.
- Goal nets, pads, the ball marker, trails, flames, light beams and the ceiling grid add light to what is behind them. That is invisible or pale on anything bright.
- Building a shader or changing the number of lights causes a visible pause.
- A mock-up of all three new arenas, seen from behind the car toward both goals and up at the sky, showed what goes wrong and that it can be fixed:
  - The nets turned white in daylight and lost their team color. A darker backing brings it back.
  - The glow below the car dyed the turf teal. It has to be weaker on bright ground.
  - Strong daylight washed out blue paint. Less light from the sky and a darker reflection fix that.
  - With a dark disc below them, the ball marker and nearby pads are clear. A used pad shows as a dark disc and is easy to tell from a ready one.
  - The ball on the floor stands out in all three, least on snow.
  - The thin orange trail is faint on sand and snow. The mock-up does not solve this yet.
  - The Ice paint is still recognizable on snow, but pale. Aurora's snow or its light may need to be a little darker.
  - Still open as well: field lines and distant pads are faint on sand and snow from behind the car, small white text is hard to read on snow, and the version number in the menu nearly disappears there.
- From the usual camera, the stands hide the horizon. Only the sky above the roof is seen.

## Goals / Non-Goals

**Goals:**

- Four arenas that differ at first sight, and in which play is equally easy to read.
- Switching without a pause, at any time.
- Neon stays exactly as it is.

**Non-Goals:**

- Different shapes or rules.

## Decisions

### An arena is data

Every arena is one entry in a table: colors of ground, lines, sky, stands and glass, the light, exposure and bloom, and the colors of soil, clods and dust. Shaders read them as uniforms. There is one set of materials and always the same number of lights, so switching only changes numbers. A fifth arena would mostly be a new entry.

Separate materials or shaders for each arena were the alternative. They would allow more variety, but every fix would have to be made four times, and switching would cause a pause.

### Glowing things may also darken

Nets, pads and the ball marker get a second value that darkens what is behind them, and trails do too where they need it. At night it is zero, which gives today's picture. In bright arenas a dark backing makes the glow stand out.

### Reflections are made for each arena

Paint mirrors a small lit room. Each arena gets its own version, so that a car in daylight does not reflect the night. All of them are made while the game loads and then kept, because making one on first use could cause a pause.

### What lies on the ground changes with it

Marks take their color from the theme and change at once. Dust and clods carry the color they were thrown up with, so they are cleared when the arena changes. They last only seconds.

### The choice is in Settings

The main menu has eight rows and no space for a ninth. Settings has space for a ninth row (measured in windows 720, 762 and 800 pixels high), opens from the main menu and from a paused match, and shows the arena behind it, so the player sees each one while choosing. Changing it during a match is safe, because nothing but the drawing knows about it.

### No orange sand and no snow by day

Orange sand or a red sunset would compete with the Orange team, so the sand is pale and the sky violet. Snow in sunlight would hide white lines, dust and the ball, so Aurora is at night, has dark blue lines, and its snow is no brighter than needed to read as snow.

## Risks / Trade-offs

- [Neon changes by accident while its colors move into the table] → The first step only moves them, and is finished when screenshots before and after are the same.
- [A car, the ball or a trail gets lost on bright ground] → Screenshots of every paint with both teams, of every trail, and of the ball at every quality level, in every arena. The user judges the first bright arena before the others are finished.
- [Explosions and flashes white out the view in daylight] → Exposure and bloom belong to the arena, and all four goal explosions are checked in each.
- [Daylight looks flat without real shadows] → The round shadows stay as they are, and the user judges them in Daylight. Real shadows would cost much on weak computers, and can follow later.
- [Clouds and northern lights cost time] → They use the noise that the sky already uses, and frame time is compared with the published version in every arena.
