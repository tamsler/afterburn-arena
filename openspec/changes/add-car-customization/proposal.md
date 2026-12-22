# Proposal

## Why

Every player drives the same blue car. Choosing how it looks, how its boost trails and how its goals explode makes the car feel like the player's own, and gives a reason to come back that does not depend on winning.

## What Changes

- Add a "Your car" screen, opened from the main menu, with five choices and a live preview of the car in the arena:
  - **Body**: the two existing designs, Vesper and Bruin, and two new ones. Quill is a slim racer with a long nose, and Boulder is an upright, boxy rally car.
  - **Paint**: six shades from teal through blue to violet, so that the car always reads as Blue.
  - **Accent**: six colors for the wing and wheels.
  - **Boost trail**: four styles, always in the team color.
  - **Goal explosion**: four styles, always in the scoring team's color.
- Use the chosen look in matches, replays, free play and training.
- Remember the choices between visits.
- Start with exactly today's car, trail and explosion, so nothing changes for a player who never opens the screen.
- Replace "Match length" in the main menu with "Your car". Match length stays in Settings, and the menu stays at eight rows, which is as many as fit.
- Fix rings, flashes and debris disappearing before they were drawn in live play. Until now, goals and hard hits showed them only in replays.

### Out of scope

- Any difference in handling, size or boost between bodies.
- New looks for bots, and choosing a teammate's look.
- Free color pickers, decals, text and uploaded images.
- Unlocking, earning or buying looks. Everything is available from the start.
- A different sound for each engine, trail or explosion.

## Capabilities

### New Capabilities

- `car-customization`: what the player can choose, how the choices are previewed and remembered, where they are shown, and what must stay the same whatever is chosen.

### Modified Capabilities

- `visual-effects`: cars are painted in shades that show their team, where they were painted in the team color itself.
- `game-ui`: the main menu offers the "Your car" screen.

## Impact

- New `src/looks.ts` with the list of choices, as plain data.
- `src/render/car.ts`, `effects.ts`, `world.ts` and `camera.ts` draw the chosen look and the preview.
- Smaller changes to `src/game.ts`, `src/settings.ts` and `src/ui`.
- No changes to `src/sim`, `src/bots`, `src/practice` or `src/audio`.
- No new dependencies.
- README gains the new screen.
