# Tasks

## 1. Marks and dust in a powerslide

- [x] 1.1 Work out the slip of each wheel, and verify with tests that steady driving has none, and that slides, hard starts and hard braking have it on the right wheels
- [x] 1.2 Lay and draw marks, and verify with tests that they follow each wheel, stop in the air and on walls, reuse the oldest piece when full, and appear once and at the right time in a replay
- [x] 1.3 Add dust, clods and grass, and verify with tests that they fly away from the push of the tire and are fewer at low quality, and with screenshots that they come to rest
- [x] 1.4 Verify with screenshots, up close, from the normal camera and from far away, that marks are visible, do not flicker and do not hide field lines

## 2. First verdict

- [x] 2.1 Have the user try powerslides, starts and braking in free play, and adjust color, amount and duration until they approve them

## 3. Everything else that touches the ground

- [x] 3.1 Add landings, jumps, flips, boost flames and the ball, and verify with tests that strength decides the amount and that nothing happens high above the floor
- [x] 3.2 Add scorched patches, and verify them after a demolition and after each goal explosion, live and in the replay

## 4. Checks

- [x] 4.1 Verify with screenshots that the ball stays clear in the thickest dust, at every quality level
- [x] 4.2 Run all unit tests, and all browser tests in Chrome, Firefox and WebKit, and verify that `src/sim`, `src/bots` and `src/practice` are unchanged and that the first slide causes no pause
- [x] 4.3 Compare frame time with the published version in a 2v2 match with a full buffer of marks, at every quality level
- [x] 4.4 Have a different model review the changes against the specs, and verify each finding is fixed or explained
- [ ] 4.5 Have the user play a full match

## Workflow follow-up

- Verify the implementation against the specs, then archive this change.
