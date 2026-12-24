# Tasks

All work on this change happens on its own branch, `add-lan-play`, created from `main` before the first task. Nothing is merged or pushed to `main` without approval, because every push there publishes the game.

## 1. The server runs a match

- [x] 1.1 Add `ws` and its types as development dependencies, and `src/lan/messages.ts` with the messages, their version and checks, and verify with tests that damaged, too large and out-of-range messages are refused and that a state sent as JSON goes on identically at both arena sizes
- [x] 1.2 Move slow motion after a goal to `src/loop.ts`, and verify that all existing tests pass with unchanged expectations
- [x] 1.3 Add `src/lan/room.ts` with two seats, controls with a count of jumps, the match and what is sent after every second step, extend `tests/purity.test.ts` to check it and `messages.ts` with the imports they need, and verify with tests that a match runs from kickoff to result, that a short tap jumps once, that both seats are treated the same, and that a third one is refused
- [x] 1.4 Add `src/lan/host.ts` and the command `pnpm host`, and verify with a test over real sockets that two connections get the same match at 120 steps per second, that a foreign origin is refused, that another port is used when the usual one is taken, and that all addresses are printed

## 2. Two people can drive

- [x] 2.1 Replace the constant for the player's car in `src/game.ts` by the seat of the session, and verify that all unit and browser tests pass with unchanged expectations
- [x] 2.2 Add `src/lan/client.ts`, which sends controls and chooses the moment to draw, and verify with tests that drawing stays smooth with updates 0 to 30 ms late, also during slow motion after a goal, that events happen when their step is drawn, that time never runs backward, and that after a long gap or a hidden page the current moment is shown without old events
- [x] 2.3 Let `src/game.ts` play a match that comes from the server, with "Two players" in the menu of that build only and a simple waiting screen with the address, and verify in the browser with two pages that both see the same match, that camera, HUD, sound and result fit the Orange car, and that the public build neither offers the row nor contains the code
- [x] 2.4 Verify with two pages on one computer that a car reacts within 100 ms on average with 10 ms of added delay, and equally fast for both, and record the same time for a match against bots

## 3. First verdict

- [x] 3.1 Have two people play over their own Wi-Fi, one of them with a gamepad on the second computer, record how long messages take to each page and back, which the server prints when a player leaves, and decide whether driving feels good enough to go on without prediction

## 4. A complete match

- [x] 4.1 Add the final screens for waiting, a full match, a lost connection and an outdated page, and verify in the browser that they can be used with keyboard, mouse and gamepad and that all rows of the main menu fit at 1280×720
- [x] 4.2 Add pausing and resuming for both with a countdown, and no pause on loss of focus, and verify with tests that positions, speeds and clock are the same afterwards, that either player can resume, and that controls are released when a page loses focus
- [x] 4.3 Add leaving, coming back and noticing a broken connection, and verify with tests that a reloaded page gets its car back, also when it joins again before the server has noticed the loss, that a connection that no longer answers frees its seat within 5 seconds, that a page hidden for ten seconds keeps its seat and is silent, and that the match ends when both have left
- [x] 4.4 Add results and a rematch that both must choose, with match length and arena size from Blue, and verify that a change of either applies to the rematch
- [x] 4.5 Show each player's look to both, with the team color as paint for Orange, and verify in the browser that both pages show the same looks and explosions and that the saved paint is kept
- [x] 4.6 Say on the Controls screen when the browser does not offer gamepads at this address, and verify it in Firefox

## 5. Documentation and version

- [ ] 5.1 Describe hosting, joining, the firewall and gamepads in the README, correct the README and AGENTS.md where they say that there is no server, add `src/lan` to the table of folders, write the changelog entry and set version 1.7.0, and verify that `pnpm test` passes and that the described commands work from a fresh copy of the project

## 6. Checks

- [ ] 6.1 Compare matches against bots with version 1.6.0, and verify that end states with fixed seeds are the same and frame time has not grown
- [ ] 6.2 Have a different model review the changes against the specs, check each finding, and fix the real ones
- [ ] 6.3 Run all unit tests, and all browser tests in Chrome, Firefox and WebKit
- [ ] 6.4 Have two people play full matches on two computers, including a pause, a reload, a rematch and a stopped server
