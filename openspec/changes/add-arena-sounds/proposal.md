# Proposal

## Why

Every arena has its own ground and goals, but they all sound the same. Tires in Dunes and Aurora tear sand and snow that crunch like turf, and the show after a goal, with its fire, ice and lights, is silent.

## What Changes

- Sand and snow get sounds of their own, for slipping tires, for what patters against the car, for landings and ball bounces, for a flame at the ground, and for what rains down after an explosion. Sand hisses softly. Packed snow crunches and creaks.
- The show after a goal is heard, in step with what is seen, and different in each arena:
  - **Neon:** an electric charge that rises as light races around the gate.
  - **Daylight:** the net and banners snap in the blast, and the display beeps as it flashes "GOAL".
  - **Dunes:** a low note climbs with the light in the stone, then the fires shoot up with a roar, twice.
  - **Aurora:** the ice cracks, and clear tones run along the crown to its middle.
- Replays play the show again, slowed down with the picture.

Neon and Daylight keep the sounds of their turf as they are.

### Out of scope

- Any change to engines, boost, ball hits, the crowd, the explosion, the horn or menus.
- Sounds between goals, such as a steady crackle of the fires or a hum of the gate. They would be tiring in a long match.
- A sound for a shot on its way. The crowd already swells for it.
- A setting of its own for these sounds. The master volume and mute cover them.
- Recorded sounds. All of it is made in code, like the rest.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sound`: what sand and snow sound like, and the sounds of the show after a goal.

## Impact

- `src/audio/mixer.ts` for the grains of sand and snow, `src/audio/car.ts`, `src/audio/sounds.ts`, `src/audio/mix.ts` and `src/audio/sound.ts` to use them and to play the shows.
- `src/arenas.ts` says which ground an arena has. A new file without Three.js holds the times of the shows, and `src/render/goals` reads them from there.
- `src/game.ts` tells the sound which arena is shown.
- `dev/sounds.ts` plays every new sound, with a choice of ground and arena.
- No changes to `src/sim`, `src/bots`, `src/practice` or saved data. No new dependencies, and no audio files.
