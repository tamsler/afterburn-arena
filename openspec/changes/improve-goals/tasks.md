# Tasks

## 1. Common parts

- [x] 1.1 Add the goals with the lit edge of the mouth, the shared materials and the inside that follows the physics, and verify with a test that the edge matches the opening in `src/sim`, that the inside lies on the surface the physics use, and that no part stands in the opening or in the field
- [x] 1.2 Show the goal that belongs to the arena, make the glass clearer around it, and verify that a change of arena builds no new shaders while a goal is in view

## 2. Dunes

- [x] 2.1 Build the sun gate with pylons, carvings, sun disc, fire and cloth, without stretched patterns or flickering surfaces, and verify it with pictures of both ends from near, far, the side and inside
- [x] 2.2 Make lights react to an approaching ball, and add the show after a goal: the carvings light up from the ground, the fire shoots up, the disc turns, and the cloth billows
- [x] 2.3 Verify with tests that the reactions work in replays, stand still during a pause, are gone at the next kickoff, and also run with the goal explosion on the "Your car" screen

## 3. First verdict

- [x] 3.1 Have the user play in Dunes, and adjust the goals until they approve them

## 4. The other goals

- [x] 4.1 Build Neon's gate, with pulses that race outward after a goal
- [x] 4.2 Build Daylight's stadium goal, with a display that says "GOAL", banners that whip and a net that billows
- [x] 4.3 Build Aurora's ice crown, with crystals that flash one after the other while snow falls from them
- [x] 4.4 Remove the old goals

## 5. Checks

- [ ] 5.1 Verify in every arena and at both ends, with pictures, the ball in front of and inside the goal, cars of both teams in the mouth, a boost flame in front of it, all four goal explosions, and every quality level
- [ ] 5.2 Verify that Neon looks as published when the goals and the glass around them are left out, that `src/sim`, `src/bots`, `src/practice` and `src/audio` are unchanged, and that the same match still goes the same way in every arena
- [ ] 5.3 Compare frame time with the published version, facing a goal, in every arena and at every quality level, and verify that the first look at a goal and the first show cause no pause
- [ ] 5.4 Run all unit tests, and all browser tests in Chrome, Firefox and WebKit
- [ ] 5.5 Have a different model review the changes against the specs, and verify each finding is fixed or explained
- [ ] 5.6 Update the README, AGENTS.md, the changelog and the version to 1.4.0
- [ ] 5.7 Have the user play in all four arenas

## Workflow follow-up

- Verify the implementation against the specs, then archive this change.
