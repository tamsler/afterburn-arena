# Design

## Context

- `KEYS` in `keyboard.ts` lists one or two physical keys per action, and `PAD` in `gamepad.ts` one button number per action. Both are constants, turned into lookup tables when the page loads.
- Forward and back produce throttle and pitch at once. There is no pitch action.
- Menu keys are a separate fixed list in `input.ts`, but menu buttons on the gamepad are derived from game actions: "confirm" is the jump button and "back" the boost button. Jump on the keyboard is released by checking for Space.
- The names of controls are written out by hand in `menu.ts` (the Controls table and two hints) and in `hud.ts` (camera, skip and the two practice prompts).
- The Controls screen is a table without rows to select. With the current row height, 16 actions do not fit at 1280×720.
- Since the last release, the simulation ignores strong nose-down pitch held from driving forward on the floor. It cannot tell a W key from a separate key or a stick.

## Goals / Non-Goals

**Goals:**

- One place that knows which control does what. Input, menu and prompts all ask it.
- The rules are plain functions that tests can run without a browser.
- No set of choices, saved data included, can leave an action without a control.

**Non-Goals:**

- A general input system with contexts, combinations or several devices of one kind.

## Decisions

### Bindings are their own small module, not settings

`src/input/bindings.ts` holds the actions, defaults, rules, names, loading and saving, without touching the DOM. The rule that new settings go in `Settings` does not fit here: those are values from short lists that the menu steps through and checks one at a time, whereas a binding is any key and depends on the others. It gets its own storage entry, `afterburn-arena:controls`, as the training results have.

### One chosen key per action, plus fixed extras

Each action has exactly one key that the player chooses. Today's second keys become fixed extras that are always there: arrows for driving and steering, Esc for pause, left mouse for boost. An arrow key that is assigned to an action loses its extra role during play. The up and down arrows pitch only while pitch shares a key with driving, so that separating the two works for arrow players as well.

Two free slots per action was the alternative. It would double the table and the conflicts, for something few players need.

### Swap, so that nothing is ever left empty

Choosing a control in use gives the other action the old one. Two alternatives were considered. Refusing makes exchanging two keys take three steps. Leaving the other action empty is common in games, but lets a player start a match without a jump key.

Driving and pitching form two groups that may share a key with each other. Changing a driving key takes along whatever pitch action shares it. One case has no swap: when a pitch action shares its key and is moved to a key in use, the old key is still needed for driving and cannot be handed on. That is refused with a message naming the action to move first.

Loading goes through the same function. Saved choices are applied to the defaults one after another, driving keys first and pitch last, so a damaged or outdated entry can only lead to another valid set. A control added in a later version simply starts at its default, or swaps if the player already uses that key.

### Pitch from the throttle is marked as such

`ControlInput` gains the pitch that the key for driving forward asks for as well, which is 0 for gamepads, bots and separate keys. The simulation then ignores only that pitch after takeoff, in place of guessing from throttle and strength, and knows that the key is still held while another key pitches the other way. This works in both directions, for players who invert pitch. Without this, a separate nose-down key held while jumping would do nothing until pressed again, which defeats its purpose. It also lifts the same limit from gamepad sticks.

Leaving the rule in the simulation as it is was the alternative. Moving it into the keyboard was another, but the keyboard does not know whether the car is on the floor.

### Menu buttons no longer depend on game actions

A and B on the gamepad become fixed menu buttons, separate from jump and boost. Skipping a replay stays on jump, wherever that is, and on Enter. Menu keys are looked at before actions while a menu is open, as today.

### Waiting for a control takes all input

`Input` gets a capture mode. The next key or button goes to the screen that asked, and to nothing else, until that key or button is let go. That last part keeps the key just assigned from also moving the menu or turning off the sound. The press that opened the capture does not count. Esc, a click, losing focus and, on a gamepad, B while a key is wanted end it without a change. A trigger counts as pressed beyond half its travel. Button 16, the logo button, is never offered, since browsers and systems use it themselves.

### Names of keys

Bindings use physical keys, so that the default layout has the same shape on every keyboard. A physical key's code is named after the US layout, which is wrong for a German Z or a French A. The character is therefore taken from the key press while capturing and saved with the binding. It is checked to be a single printable character when loading, and written to the page as text, never as HTML. Defaults that were never changed show their US names, as today. Asking the browser for the keyboard layout was the alternative, but only Chrome can answer.

### The screen

The table stays, and its cells become selectable: up and down choose the action, left and right the keyboard or gamepad column, and confirm starts waiting. With a mouse, a click on a cell does the same. Cells that are fixed, such as "Left stick", are dimmed and skipped. A line under the table shows the result of the last change, or why it was refused.

"Dodge" is not an action of its own, so it moves from the table to a note that also names the fixed extras. That leaves 16 rows, plus "Reset to defaults" and "Back" side by side, with rows tightened to fit 1280×720. In lower windows the menu scrolls, as it does now, and keeps the selected row in view. "Reset to defaults" asks for a second press, since it cannot be undone.

A separate screen for each device was the alternative. It allows larger rows, but takes away the overview that the screen has today.

## Risks / Trade-offs

- [A player separates nose down and wonders why W and jump no longer flip forward] → This follows from the separation, since a dodge uses the pitch direction. The nose-down row is labeled "Nose down, forward flip", and nose up likewise.
- [Shift is allowed, and on Windows five quick presses open the Sticky Keys question] → Many players expect to use Shift, and no default uses it.
- [Fixed W, A, S, D and Space in menus surprise a player who moved them] → They are extras there. Arrows, Enter and Esc are what the menu hint names.
- [This rule affects bots, which can hold nose down while driving] → The full test suite with bot matches and training shots is run, as after any change to handling.
- [16 rows are hard to read on a small screen] → Screenshots at 1280×720 and in a narrow window, and the user tries the screen.
