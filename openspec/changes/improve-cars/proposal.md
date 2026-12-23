# Proposal

## Why

The cars are what players look at most, and since they can be customized they are also shown up close. There they look like folded paper: large flat facets, half-cylinders for wheel arches, wheels hidden behind a glowing ring and headlights that outshine the front. In motion they barely react to what the player does.

## What Changes

- Rebuild the four bodies in a sleek arcade style: smooth, curved surfaces with crisp edges, and wheel arches that are part of the shape. Each keeps its character: Vesper a low wedge with a tall wing, Bruin a muscle car, Quill a slim racer, Boulder a boxy rally car.
- Add detail that belongs on a car: panel lines, window frames, grilles, vents, mirrors and exhausts.
- Build real wheels: tires with tread and side walls, open spokes, brake discs, and a thinner glowing ring.
- Give lamps a shape, and soften their glow so that they no longer hide the car.
- Give paint more depth, with a darker second tone of the same color on the lower body.
- Make the body react more: it leans in turns, dives when braking, squats when accelerating and boosting, and dips and recovers when landing.
- Turn wheels by what they do: driven wheels spin up on a hard start, and wheels slip while powersliding.
- Build Vesper first and have the user judge it before the other three are started. Nothing is published until all four are done, so that old and new cars never meet in a match.

### Out of scope

- Any change to handling, collisions, boost or bots.
- New bodies, colors or settings. Saved looks keep working.
- Damage, dirt, drivers, and doors or hoods that open.
- Models or textures from files.
- New boost trails, goal explosions or sounds.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `visual-effects`: how cars look up close, how their bodies and wheels move, and how clearly their parts can be seen.

## Impact

- `src/render/car.ts` is split: shapes, wheels, materials and movement get files of their own under `src/render/car/`.
- `src/render/world.ts`, if the reflections need more contrast for curved paint.
- `tests/looks.test.ts` and `tests/browser/car.spec.ts`, where they depend on how a car is put together.
- No changes to `src/sim`, `src/bots`, `src/practice`, `src/audio`, `src/input` or saved data.
- No new dependencies.
