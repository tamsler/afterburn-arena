# Tasks

## 1. Looks as data

- [x] 1.1 Add `src/looks.ts` and the five settings, and verify tests show that defaults match today's car, that each choice survives saving and loading, and that one damaged value falls back alone
- [x] 1.2 Verify with a test that every paint and accent keeps a set difference in hue from the Orange team color, or is close to grey

## 2. Drawing a look

- [x] 2.1 Give each seat a look in `World` and `CarView`, with paint and accent, and verify that with default looks screenshots of a match are unchanged in appearance
- [x] 2.2 Rebuild only the car that changed and keep shared shapes, and verify a browser test finds the same number of lights and shader programs before and after 50 changes
- [x] 2.3 Add the Quill and Boulder bodies, and verify a test compares the size of all four with the collision box, and screenshots from all sides show no part floating or buried
- [x] 2.4 Verify with screenshots that every paint and every accent is clearly Blue next to an Orange car, at both ends of the arena, up close and across the arena

## 3. Trails and explosions

- [x] 3.1 Add the Helix, Sparks and Pulse trails, and verify with screenshots that each is distinct and leaves car, ball and arena visible, from the chase camera at top speed and at the shortest and longest camera distance
- [x] 3.2 Add the Fireworks, Vortex and Geyser explosions with their timed stages, and verify that each is recognizable within its first second, stays within today's particle use, and that stages stop on pause and disappear on a reset
- [x] 3.3 Choose the explosion from the scorer, and verify tests cover the player, a bot, an own goal, a replay, both goals in free play, and a goal let in during training

## 4. The "Your car" screen

- [x] 4.1 Add the preview with its three shots, and verify the bots' match stands still meanwhile and continues afterwards, that no effects are left behind, and that moving the mouse across the explosion row does not set one off
- [x] 4.2 Add the screen and its main menu entry, and verify it works with keyboard, mouse and gamepad, including going back, and that existing tests which rely on the order of the main menu are updated
- [x] 4.3 Verify with screenshots that the screen and the main menu fit at 1280×720, that the menu never covers the car, and that a narrow window is still usable
- [x] 4.4 Verify in browser tests that the look is on the player's car, and on no other, after going from the menu to 2v2, 1v1, free play, training and back, and after a reload
- [x] 4.5 Update the README with the screen and the new files

## 5. Integration checks

- [x] 5.1 Run all unit and browser tests, and verify that they pass, that `src/sim`, `src/bots` and `src/practice` are unchanged by this work, and that the frame rate on high quality is no lower than before
- [x] 5.2 Have a different model review the changes against the specs, and verify each finding is fixed or explained
- [x] 5.3 Have the user try every body, paint, accent, trail and explosion, and adjust them until they are happy

## Workflow follow-up

- Verify the implementation against the specs, then archive this change.
