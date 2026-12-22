# Tasks

## 1. Project setup

- [x] 1.1 Set up pnpm, TypeScript, Vite, Vitest and Playwright, and verify `pnpm build`, `pnpm test` and `pnpm dev` run
- [x] 1.2 Write README with how to run, test and build plus the module layout, and verify the commands work as written

## 2. Arena and ball simulation

- [x] 2.1 Add math helpers, seeded random generator, state types and constants, and verify unit tests for quaternion and vector operations pass
- [x] 2.2 Implement the arena distance function with curves and goals, and verify tests for walls, corners, flat goal entry, posts and crossbar pass
- [x] 2.3 Implement ball motion and goal detection, and verify tests for bouncing, rolling, maximum speed, containment and full-ball goal line pass

## 3. Car simulation

- [x] 3.1 Implement suspension, driving, steering, powerslide and surface hold, and verify tests for cruising speed, turning circle, wall climb and ceiling drop pass
- [x] 3.2 Implement jump, second jump, dodge, air control and recovery, and verify tests for each scenario in `car-handling` pass
- [x] 3.3 Implement boost tank, pads and supersonic state, and verify tests for each scenario in `boost` pass
- [x] 3.4 Implement car-to-ball and car-to-car contact, and verify tests for hit direction, hit strength and momentum exchange pass
- [x] 3.5 Add a test that `sim/` and `bots/` import nothing from rendering, DOM, wall-clock time or unseeded randomness, and verify it passes

## 4. Drivable prototype

- [x] 4.1 Implement the fixed-step loop with interpolation, and verify a test shows equal game speed at 60 and 144 frames per second
- [x] 4.2 Implement keyboard and gamepad input with jump latching, device switching and focus loss, and verify tests with simulated devices pass
- [x] 4.3 Implement chase and ball cameras with arena clamping, and verify in the browser that driving on floor, wall and ceiling is followed smoothly

## 5. Match rules

- [x] 5.1 Implement kickoff, clock, scoring, zero-clock rule, overtime and statistics, and verify tests for each scenario in `match-flow` pass
- [x] 5.2 Implement demolitions and respawn, and verify tests for each scenario in `demolitions` pass

## 6. Bots

- [x] 6.1 Implement ball prediction and intercept estimates, and verify predicted and simulated ball paths agree in tests
- [x] 6.2 Implement intents, driving controller, aerials and stuck recovery, and verify a bot scores on an open goal in tests
- [x] 6.3 Implement team roles and difficulty levels, and verify tests show role separation and Ace beating Rookie over a series
- [x] 6.4 Run full headless 1v1 and 2v2 bot matches over many seeds, and verify all finish with no invalid state, no escapes and no car stuck for long

## 7. Visuals

- [x] 7.1 Build the neon arena, crowd, lighting and post-processing, and verify by screenshot from several angles
- [x] 7.2 Build animated car models, and verify by screenshot that wheels, lean, lights and team colors read clearly
- [x] 7.3 Build boost, trail, powerslide, jump, dodge, impact, goal and demolition effects, and verify each by screenshot
- [x] 7.4 Add ball ground marker, off-screen indicator and name tags, and verify by screenshot
- [x] 7.5 Add quality levels, and measure frame time on GPU-accelerated Chrome at each level

## 8. Goal replay

- [x] 8.1 Implement the recorder and playback, and verify tests show playback matches recorded movement and never reaches back before a kickoff
- [x] 8.2 Implement the replay camera, slow motion, label and skip, and verify in the browser

## 9. Menus and HUD

- [x] 9.1 Build the HUD and announcements, and verify by screenshot during play, a goal, a demolition and overtime
- [x] 9.2 Build main menu, settings, controls, pause and results screens with keyboard and gamepad navigation, and verify settings survive a reload
- [x] 9.3 Handle missing WebGL 2 and blocked storage, and verify both in a browser test

## 10. Integration checks

- [x] 10.1 Run a browser test with real key events from menu through kickoff, driving, goal, replay, skip, results and rematch, and verify it passes with no console errors
- [x] 10.2 Verify the production build runs from static files

## Workflow follow-up

- Verify the implementation against the specs, then archive this change after the user has reviewed the game.
