# Tasks

## 1. The size becomes part of a match

- [x] 1.1 Record the end state of matches with fixed seeds, in 1v1, 2v2 and training, and fixed views of all arenas from version 1.5.0, as the reference for this group
- [x] 1.2 Add the table of sizes with Standard only, give each match its field, and pass it to walls, goals, pads, kickoff, respawns, bots and practice, and verify that all existing tests pass with unchanged expectations and that the end states equal the reference
- [x] 1.3 Let drawing, cameras, tracks and sound take the field from the running session, with the lengths in shaders as uniforms, and verify that the fixed views equal the reference

## 2. Large

- [x] 2.1 Add Large with its boost pads and respawn places, and verify with tests at both sizes that ball and cars never leave the arena, that pads are inside, mirrored and about as far apart as in Standard, and that kickoff distances are the same
- [x] 2.2 Build the shapes of another size at a start while keeping materials and goals, and verify with a test that many changes leave the number of shapes and shaders the same, and by measuring that play does not pause
- [x] 2.3 Add the setting, its row and its note, and verify with tests that it is saved, that an unknown value falls back to Standard, that it shows at once behind the main menu, that a paused session keeps its size, that restart, rematch and free play use the new one, and that all rows fit at 1280×720
- [x] 2.4 Keep training at Standard, and verify with tests that every shot is the same with Large chosen and that a match after training is Large again
- [x] 2.5 Verify with screenshots of all four arenas in Large that field, lines, walls, stands, goals, "Your car" and goal replays are complete, and update README, AGENTS.md, the changelog and the version

## 3. First verdict

- [x] 3.1 Have the user play Large in 1v1, 2v2 and free play, and adjust size and boost pads until they approve them

## 4. Bots in Large

- [x] 4.1 Tune the bots for Large without changing Standard, and verify over at least 40 matches at each size that they score at least three quarters as often as in Standard and get stuck no more often, and that the end states in Standard still equal the reference
- [x] 4.2 Add tests for Large that each level beats the one below it, and that bot matches finish cleanly with goals for both sides

## 5. Checks

- [x] 5.1 Compare frame time with 1.5.0 at both sizes, in every arena and at every quality level
- [x] 5.2 Have a different model review the changes against the specs, check each finding, and fix the real ones
- [ ] 5.3 Run all unit tests, and all browser tests in Chrome, Firefox and WebKit
- [ ] 5.4 Have the user play full matches in Large against the tuned bots
