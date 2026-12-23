# Proposal

## Why

Since version 1.1.0, tires tear up the turf and dirt flies, but it all sounds as before. A powerslide still squeals like rubber on a smooth floor, and landing on turf sounds the same as landing on glass.

## What Changes

- Slipping tires make a low, grainy tearing sound that grows with how hard they slip. It is heard whenever they leave marks: in powerslides, hard starts, hard braking and hard landings. The squeal remains for slides on the glass walls.
- Soil that is thrown up patters against the car while its tires tear the ground.
- Landings and hard ball bounces on the turf get a deep thud with a crunch of soil. On glass they sound harder and brighter.
- A boost flame that hits the ground from close by adds a rough blast of air.
- After a demolition or a goal explosion at the ground, soil is heard raining down.

### Out of scope

- Any change to engines, boost, ball hits, the crowd, the horn or menus.
- A setting of its own for these sounds. The master volume and mute cover them.
- Recorded sounds. All of it is made in code, like the rest.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sound`: what tires, landings, bounces, flames and explosions sound like on the ground, and how that differs from glass.

## Impact

- `src/audio/car.ts` for tearing, pattering and the flame, `src/audio/sounds.ts` and `src/audio/mix.ts` for landings, bounces and falling soil, `src/audio/sound.ts` to connect them.
- `src/render/ground.ts`, `src/render/effects.ts` and `src/render/world.ts` pass on how hard each car tears the ground.
- `dev/sounds.ts` plays the new sounds one by one.
- No changes to `src/sim`, `src/bots`, `src/practice` or saved data. No new dependencies, and no audio files.
