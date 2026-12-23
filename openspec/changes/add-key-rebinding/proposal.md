# Proposal

## Why

The controls are fixed. Players with other habits, another keyboard or a hand that does not suit the layout cannot change them, and on the keyboard one key is both the throttle and "nose down", which cannot be separated.

## What Changes

- Turn the Controls screen into an editor. It keeps listing every action with its key and gamepad button, and each of these can now be chosen and replaced by pressing the new one.
- Give "nose down" and "nose up" rows of their own. They start on the same keys as drive and reverse, and can be moved to separate keys.
- Choosing a key or button that is in use swaps the two actions, so that every action always has a control.
- Keep a few controls fixed, so that a player cannot get stuck: menus work as they do today, Esc always pauses, and the left stick steers.
- Show the chosen keys and buttons in every on-screen prompt.
- Remember the choices between visits, and offer "Reset to defaults".
- Ignore "nose down" held at takeoff only when it comes from the throttle key. A separate key or a gamepad stick then works from the moment the car leaves the floor. Today a stick held fully forward while accelerating must first be let go.
- Start with exactly today's controls.

### Out of scope

- Two chosen keys for one action, and key combinations.
- Mouse buttons other than today's left button for boost.
- Moving steering or pitch to the right stick, inverting an axis, and stick sensitivity.
- Several saved layouts.
- PlayStation or Nintendo names for gamepad buttons.
- Different keys for steering on the ground and turning in the air.

## Capabilities

### New Capabilities

- `control-bindings`: which controls a player can change, how a new one is chosen, what happens when it is already in use, and how the choices are remembered.

### Modified Capabilities

- `player-input`: the practice controls are named as defaults, since they can be changed.
- `game-ui`: the controls screen shows the player's own controls and lets them be changed.
- `car-handling`: only nose-down pitch that comes from the throttle key is ignored after takeoff, where it was any strong nose-down input.

## Impact

- New `src/input/bindings.ts` with the actions, defaults, rules and saving, as plain data and functions.
- `src/input/keyboard.ts`, `gamepad.ts` and `input.ts` read the bindings instead of fixed lists.
- `src/ui/menu.ts`, `src/ui/hud.ts` and `src/ui/style.css` for the editor and the prompts.
- One new field in the simulation's `ControlInput`, used in `src/sim/car.ts`.
- README and AGENTS.md: how to change controls, and where a new control is added.
- No new dependencies.
