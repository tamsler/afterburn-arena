# Proposal

## Why

Cars now have real tires and moving suspension, but the ground does not react to them. A powerslide leaves nothing behind, and all it kicks up is a faint gray glow with sparks. The floor is drawn as mown turf, so tires should tear it up.

## What Changes

- Tires leave marks where they slip: in powerslides, hard starts, hard braking and hard landings. The turf tears and shows the soil below, with the pattern of the tread. Gentle driving leaves no marks.
- Tires throw up soil: dust that hangs in the air for a moment, clods that fly, bounce and come to rest, and torn blades of grass. How much depends on how hard the tires slip, and it flies the way the tread pushes it.
- Landings, jumps and flips close to the ground, boost flames pointing at the ground, and hard bounces of the ball kick up dust too.
- A demolition and a goal explosion leave a scorched patch if they happen at the ground.
- Marks stay through kickoffs and goals, fade slowly, and are gone at the next match. A goal replay shows the marks as they were at that moment.
- The gray glow and the sparks of the powerslide are replaced. Sparks remain where metal meets metal.
- The quality setting decides how many marks and how much debris there are.

### Out of scope

- Any effect on driving. Torn turf grips like the rest.
- Marks or dirt on the glass walls, the curves below them, and the cars.
- Ruts with real depth, or grass drawn as single blades across the whole field.
- Different ground for different arenas, and weather.
- New sounds.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `visual-effects`: how the ground reacts to tires, landings, flames and explosions.

## Impact

- New `src/render/ground.ts` for marks and for working out slip, and a second kind of particle in `src/render/particles.ts`.
- `src/render/effects.ts` for what sets them off, `src/render/car.ts` for the speed of the wheels, `src/render/world.ts` for quality and for when marks are cleared.
- No changes to `src/sim`, `src/bots`, `src/practice`, `src/audio` or saved data.
- No new dependencies, and no image files.
