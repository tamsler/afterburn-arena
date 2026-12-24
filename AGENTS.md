# Working on Afterburn Arena

Browser car soccer in TypeScript and Three.js. The published game has no server. For matches between two people at home, `pnpm host` starts one on a player's computer. [README.md](README.md) has the setup, the controls and a table of what each folder does. This file covers what is easy to get wrong.

## Commands

Use pnpm, not npm or yarn.

- `pnpm typecheck`: fastest check.
- `pnpm test`: simulation, bots, input, replays and sound decisions, including full bot matches. About 15 seconds.
- `pnpm test:browser`: builds the game and tests it in Chrome, which must be installed. Only one run at a time, because it uses fixed ports.
- `pnpm host`: builds the game with matches between two people and starts the server for them.
- `BROWSERS=all pnpm test:browser`: runs the same tests in Firefox and WebKit too. Run it before publishing a change to drawing, sound, input or menus.

## Rules the code depends on

- `src/sim`, `src/bots` and `src/practice` must run without a browser and give the same result for the same seed. No DOM, Three.js, `Math.random` or clock there. Use `nextRandom`. `tests/purity.test.ts` enforces this.
- The simulation runs in fixed steps of 1/120 second. Drawing blends the last two steps, so anything moved by hand must set both `prev` and `next` in `src/game.ts`.
- The simulation reports what happened as `SimEvent`s. Effects, sound, camera and messages react to those events. Do not call them from the simulation.
- In a match between two people, the server steps the simulation (`src/lan/room.ts`), and the page only draws what it is sent (`src/lan/timeline.ts`). Both files must run without a browser or a clock. The player's car is `game.player`, which is 1 for Orange, never a fixed 0.
- Anything only for matches between two people goes behind `LAN` from `src/version.ts`, inside the method itself, so that the published game does not contain it. A test checks that.
- The size of the arena belongs to the match (`match.config.size`), not to the settings. Take lengths from its `Field` in `src/sim/arena.ts`, and in shaders from `uHalf`, never as fixed numbers.
- Units are meters, seconds and radians. Y is up. Blue attacks +Z, and when looking along +Z, right is -X.
- Physics numbers belong in `src/sim/constants.ts`, arena sizes and their boost pads in `src/sim/sizes.ts`, bot levels in `src/bots/skill.ts`, training shots in `src/practice/shots.ts`, car colors in `src/looks.ts`, the look of each arena in `src/render/theme.ts` (its name in `src/arenas.ts`), its goals in `src/render/goals`, when the parts of the show after a goal happen in `src/shows.ts` (drawing and sound both read it), what its ground sounds like in `src/audio/grit.ts`, and loudness in the level tables in `src/audio`.
- A new setting goes in `Settings`, `CHOICES` and `DEFAULTS` in `src/settings.ts`. Saving and checking then work without further code.
- A new control needs a key and a gamepad button in `ACTIONS` in `src/input/bindings.ts`, and a row in the README. The Controls screen, saving and prompts then work without further code. Ask `Bindings` for the name of a control, because players can change it.

## Checking changes

- Handling and bots affect each other. After changing either, run the full `pnpm test`, not only the nearest test file.
- Tests cannot tell whether driving, the camera or a sound feels good. Ask a person to try those changes before they are published.
- Before asking to publish a change to the game's code, have a different model, or a new session that did not write it, review the diff against the matching spec. Ask for bugs and broken requirements, not style. Check each finding before acting on it, and report what was fixed and what was left. Skip this for changes to documentation only.

## Planning features

Features are planned with [OpenSpec](https://github.com/Fission-AI/OpenSpec) before they are built.

- `openspec/specs` describes how the game behaves now. Read the matching spec before changing behavior.
- A new feature starts as a change in `openspec/changes`, and is built only after the plan is approved.
- Leave `openspec/changes/archive` as it is. It is history.

## Publishing

- Every push to `main` publishes the game. Do not push there without approval.
- GitHub does not run the browser tests, because they need a graphics card. Run them yourself first.
- A change that players can notice needs a new version in `package.json` and an entry for it in `CHANGELOG.md`, written for players. Raise the last number for fixes, the middle one for anything new or changed, and the first one if saved settings or results are lost.
- GitHub tags a new version and creates its release after the site is live. Do not create tags by hand, because they cannot be moved.
- GitHub Actions must be pinned to a full commit, with the version in a comment.
