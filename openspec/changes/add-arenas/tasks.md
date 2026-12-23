# Tasks

## 1. Colors and light become data

- [x] 1.1 Add the list of arenas and the theme table, move today's colors, light, exposure and bloom into it, and verify with screenshots from fixed angles that Neon looks the same as in the published version
- [x] 1.2 Add the setting and its row, and verify with tests that it is saved, that an unknown value falls back to Neon, that it applies at once in the menu and in a paused match, and that all rows fit at 1280×720

## 2. Daylight

- [x] 2.1 Build Daylight with turf, sky, clouds, stands, glass, light and reflections
- [x] 2.2 Give nets, pads, ball marker and, where needed, trails a dark backing, and verify with screenshots that they are clear in Daylight and unchanged in Neon
- [x] 2.3 Match tracks, dust, clods and scorched patches to the ground, and verify them with screenshots up close and from the usual camera
- [x] 2.4 Make the match display and the menus readable over bright scenes, and verify it with screenshots of every screen

## 3. First verdict

- [x] 3.1 Have the user play in Daylight, and adjust brightness and colors until they approve them

## 4. Dunes and Aurora

- [x] 4.1 Build Dunes, and verify that Orange cars, trails, lines and the ball on the ground stand out from sand and sky
- [x] 4.2 Build Aurora, and verify that lines, dust, trails, the ball on the ground and the palest paint stand out from the snow, and that small text can be read over it

## 5. Checks

- [x] 5.1 Verify in every arena, with screenshots, every paint next to an Orange car, every trail and goal explosion of both teams, used and ready pads, the match display and the menus, and the ball on the ground, against the sky, in thick dust and at every quality level
- [x] 5.2 Verify with a test that a match with the same inputs is identical in every arena, and that `src/sim`, `src/bots`, `src/practice` and `src/audio` are unchanged
- [x] 5.3 Verify that the first change to each arena, later changes, and the first slide and goal after it, cause no noticeable pause
- [x] 5.4 Compare frame time with the published version in every arena and at every quality level
- [ ] 5.5 Run all unit tests, and all browser tests in Chrome, Firefox and WebKit
- [ ] 5.6 Have a different model review the changes against the specs, and verify each finding is fixed or explained
- [x] 5.7 Update the README, AGENTS.md, the changelog and the version to 1.3.0
- [ ] 5.8 Have the user play in all four arenas

## Workflow follow-up

- Verify the implementation against the specs, then archive this change. The purpose of the `visual-effects` spec still speaks of a neon night stadium, which the archive step has to correct by hand.
