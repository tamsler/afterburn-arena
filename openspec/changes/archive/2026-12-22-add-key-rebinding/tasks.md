# Tasks

## 1. Bindings

- [x] 1.1 Add `src/input/bindings.ts` with the actions, defaults and the rule for assigning a control, and verify with tests that swapping, moving a shared key, separating and inverting pitch, and the refused case behave as in the spec
- [x] 1.2 Verify with a test that thousands of random assignments never leave an action without a control or put two actions on one, apart from driving and pitching
- [x] 1.3 Add loading, saving and reset, and verify with tests that choices survive a reload, that damaged, duplicate and unknown entries fall back, and that blocked storage does no harm
- [x] 1.4 Add names for keys and buttons, and verify with tests that a saved character is shown, and that a saved name which is not one printable character is ignored

## 2. Pitch from the throttle

- [x] 2.1 Add the throttle key's pitch to `ControlInput` and use it in `src/sim/car.ts`, and verify with tests that a shared key keeps a jump level, that a separate key and a gamepad stick tip the nose at once, and that the full test suite with bot matches and training shots passes

## 3. Reading the devices

- [x] 3.1 Make keyboard and gamepad read the bindings, with the fixed extras, and verify that the existing input tests pass unchanged for the defaults, and new ones cover changed controls, an arrow key with its own action, and throttle on a plain button
- [x] 3.2 Separate menu buttons from game actions, and verify in browser tests that menus work with keyboard and gamepad after every control was changed, and that jump still skips a replay from its new control
- [x] 3.3 Add the capture mode, and verify in browser tests that the captured control does nothing else until released, that Esc, a click, losing focus and B cancel, and that keys which cannot be used are refused

## 4. The Controls screen

- [x] 4.1 Turn the table into the editor with messages and reset, and verify in browser tests that controls can be changed with keyboard, mouse and gamepad, from the main menu and from a paused match, and that they still apply after a reload
- [x] 4.2 Take the names in all prompts from the bindings, and verify in a browser test that camera, skip, practice and sound prompts show changed controls for both devices
- [x] 4.3 Verify with screenshots that everything fits at 1280×720 in Chrome, Firefox and WebKit, and that in a low or narrow window the selected row stays in view
- [x] 4.4 Update the README with how to change controls, and AGENTS.md with where a new control is added

## 5. Integration checks

- [x] 5.1 Run all unit tests, and all browser tests in Chrome, Firefox and WebKit, and verify that they pass
- [x] 5.2 Have a different model review the changes against the specs, and verify each finding is fixed or explained
- [x] 5.3 Have the user change some controls, play with them and with the defaults, and adjust the screen until they are happy

## Workflow follow-up

- Verify the implementation against the specs, then archive this change.
