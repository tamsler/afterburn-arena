# Tasks

## 1. Practice in the simulation

- [x] 1.1 Add the `practice` setting with one car, no clock, no countdown and no kickoffs, and verify new tests pass and all existing match and bot tests pass unchanged
- [x] 1.2 Skip ball prediction when there are no bots, and verify bot tests still pass
- [x] 1.3 Add the `src/practice` folder with its shared calls and events, and verify the purity test covers it

## 2. Free play

- [x] 2.1 Add starting, goals at both ends and reset, and verify tests show the ball back within 2 seconds, the car neither moved nor thrown by a goal, and reset working during a celebration
- [x] 2.2 Add bringing the ball, and verify a test from many places, headings and heights always puts it inside the arena and clear of the car
- [x] 2.3 Add unlimited and normal boost, and verify tests show a tank that stays full and one that drains and refills from pads

## 3. Training

- [x] 3.1 Add waiting, running and showing the result of a try, and verify tests cover looking first, held controls, time running out with the ball in the air, early saves, conceding, a save still undecided when time runs out, and a goal after the result
- [x] 3.2 Add moving through a pack, restarting, skipping and first-try counting, and verify tests cover each, including a restart before and after a try has begun, and the same inputs giving the same movement in two tries
- [x] 3.3 Add the 8 shooting shots, and verify each stays out untouched and is made by an Ace bot
- [x] 3.4 Add the 8 aerial shots, and verify each stays out untouched, cannot be reached from the ground, and is made by an Ace bot or a recorded set of inputs
- [x] 3.5 Add the 8 saving shots, and verify each goes in untouched and is saved by an Ace bot

## 4. In the game

- [x] 4.1 Add R and F and the D-pad, and verify tests show they work in practice, do nothing in a match, and that the stick never triggers them
- [x] 4.2 Connect both modes to the game loop, camera and effects, and verify browser tests start each one after a 2v2 match without errors, that the ball is never drawn between its old and new place, and that losing focus on the pack result does not open the pause menu
- [x] 4.3 Add the menu entries, pack list, pause menus and controls list, and verify all of it with keyboard, mouse and gamepad
- [x] 4.4 Add the practice display and pack result, and verify with screenshots that the display, pack result, main menu and longer controls list fit at 1280×720
- [x] 4.5 Save the boost choice and best results, and verify both survive a reload, and that damaged or blocked storage does not stop the game
- [x] 4.6 Add the sounds for made and missed shots and the quieter crowd, and verify they pass the sound measurements and stop on a reset
- [x] 4.7 Update the README with the modes, controls and folder

## 5. Integration checks

- [x] 5.1 Run all tests, including full bot matches, and verify they pass
- [x] 5.2 Have the user try free play and all three packs, and adjust shots until they are happy

## Workflow follow-up

- Verify the implementation against the specs, then archive this change.
