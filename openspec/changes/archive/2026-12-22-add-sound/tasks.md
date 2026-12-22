# Tasks

## 1. Foundation

- [x] 1.1 Add `mix.ts` with placement, distance, engine pitch and crowd level, and verify unit tests cover left and right, near and far, rising engine pitch and a swelling crowd
- [x] 1.2 Add `mixer.ts` with volume groups, limiter, start on first input, suspend when hidden and silent fallback, and verify browser tests pass for starting on a key press and for a browser without Web Audio
- [x] 1.3 Add master volume, crowd volume and mute to the settings, menus and M key, with the on-screen note, the controls list and the README updated, and verify tests show they apply at once and survive a reload

## 2. Short sounds

- [x] 2.1 Add a browser test helper that renders a sound offline and measures loudness, peak, length and brightness, and verify it on a known tone
- [x] 2.2 Add jump, second jump, dodge, landing, bump, pad, demolition and respawn sounds, and verify each renders cleanly and a large pad is fuller than a small one
- [x] 2.3 Add ball hit and bounce sounds, and verify a hard hit measures louder and deeper than a soft one
- [x] 2.4 Add countdown, start, goal, overtime, last-ten-seconds and final sounds, and verify each renders cleanly and one tick plays for each second
- [x] 2.5 Add menu sounds, and verify they play on moving, changing and choosing with keyboard, mouse and gamepad
- [x] 2.6 Connect events from live play and replays, with the limits on simultaneous and repeated sounds, and verify a test shows every sounding event in a bot match starts its sound and the limits hold

## 3. Continuous sounds

- [x] 3.1 Add engine, boost, powerslide and supersonic sounds for each car, and verify tests show pitch following speed, boost stopping on an empty tank and silence while demolished
- [x] 3.2 Add the crowd with its swell and its reactions to goals and saves, and verify the measured level rises as the ball nears a goal and settles afterward

## 4. Game time

- [x] 4.1 Silence arena sounds on pause, on losing focus, on skipping a replay and behind the main menu, and verify in browser tests that the arena group is silent in each case and returns afterward
- [x] 4.2 Slow sounds down with goal slow motion and replays, and verify a test shows lower pitch at a lower rate

## 5. Integration checks

- [x] 5.1 Render a goal, a demolition and four boosting cars together, and verify the output does not clip
- [x] 5.2 Compare frame times with sound on and off in a 2v2 match, and verify the difference is under 0.5 ms per frame
- [x] 5.3 Run the sound tests in Firefox and WebKit, and record any browser that could not be checked
  - The sound measurements pass in Chrome, Firefox and WebKit. The tests inside the running game were only run in Chrome, and nothing has been checked in Safari itself or with a physical gamepad.
- [x] 5.4 Have the user listen to a full match, and adjust levels and sounds until they are happy

## Workflow follow-up

- Verify the implementation against the specs, then archive this change.
