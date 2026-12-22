# Design

## Context

New project in an empty directory. See `proposal.md` for motivation and scope, and `specs/` for behavior. The constraints that shape the approach:

- It must run at display refresh rate in a desktop browser with no backend and no downloaded assets.
- Car feel is the product. Wall driving, dodges and ball hits need rules that ordinary vehicle physics does not provide.
- Online play is planned as a later change, so the simulation has to be able to run in Node.

## Goals / Non-Goals

**Goals:**

- One simulation module that runs identically in the browser, in tests and, later, on a server.
- Bots, replays, effects and the HUD all read from the same state and events, so none needs special cases in the physics.
- All tuning numbers in one place.

**Non-Goals:**

- Lockstep determinism across browsers. Online play would use an authoritative server that sends snapshots. The simulation is repeatable for a given seed on one JavaScript engine, which is enough for tests.
- A general-purpose physics engine. It handles one sphere, up to four boxes and one static arena.

## Decisions

### Module layout

```
src/
  sim/      state, step, arena distance field, car, ball, contacts, boost, match rules, constants
  bots/     prediction, roles, controller (state in, ControlInput out)
  input/    keyboard and gamepad to ControlInput
  render/   scene, arena, car models, effects, post-processing, camera
  replay/   recorder, playback, director camera
  ui/       menu, HUD, settings, styles
  game.ts   fixed-step loop and session flow
tests/      simulation and bot tests (Vitest), browser tests (Playwright)
```

`sim/` and `bots/` do not import from `three`, the DOM, wall-clock time or `Math.random`. A test enforces this.

### Custom simulation instead of a physics engine

The sim is written in TypeScript with a fixed 120 Hz step: `step(state, inputs)` advances plain serializable state and returns events (hit, jump, dodge, land, pad, demolition, goal and so on). Randomness comes from a seeded generator stored in the state.

*Alternative: Rapier.* It gives rigid bodies for free, but curved walls become triangle meshes whose seams catch wheels, and the driving model would still be custom forces fighting the solver. With five bodies, a custom solver is small and fully tunable.

### Arena as a signed distance function

The arena is one analytic function giving the distance to the nearest surface and its normal: a rounded box with chamfered corners, joined to a goal box at each end. The same function serves ball contact, car body contact, wheel rays, camera clamping and bot ball prediction. The rendered mesh is generated from the same dimensions.

The delicate part is the goal mouth. The floor-to-wall curve must disappear across the opening, and posts and crossbar must be real edges. Inside the mouth's cross-section the end wall is ignored and only the goal box applies; outside it, contact is with the wall or the nearest rim edge, which is treated as a rounded bar. Dedicated tests cover rolling in, hitting each post and the crossbar, and driving in and out.

*Alternative: a triangle mesh with a spatial index.* More general, but slower to query and prone to seam artifacts.

### Car model

Each car is an oriented box with four suspension rays along its own down axis. With at least three wheels in contact it is grounded: throttle, steering curvature by speed, sideways grip and a small force toward the surface apply in the plane of the surface normal. That makes floor, wall and ceiling the same code. In the air, pitch, yaw and roll torques with damping apply instead. Jump and dodge are a small state machine with a hold window, a second-jump window and a flip timer.

Ball hits combine a normal rigid-body impulse with an extra impulse that scales with relative speed and is aimed from the car through the ball, flattened slightly. Without the extra impulse hits feel limp.

### Rendering and interpolation

Three.js `WebGLRenderer` with an HDR bloom pass, tone mapping and a light vignette with chromatic aberration. The loop accumulates real time, steps the sim at 120 Hz, and draws an interpolation between the last two states, so speed is independent of refresh rate. Accumulated time is capped so that a slow frame cannot cause a spiral.

Everything visible is built in code: car bodies, arena shaders, crowd (instanced and animated in the vertex shader) and particles (one pooled GPU point buffer plus ribbon trails). Quality levels change pixel ratio, bloom resolution, crowd size and particle budget.

*Alternative: WebGPU renderer.* More headroom for particles, but post-processing and browser support are less settled.

### Effects driven by state and events

The effects layer takes a render frame (interpolated transforms and flags) and events, and nothing else. Live play and replay both produce that input, so replays get every effect with no extra work.

### Replay by recording, not re-simulating

A ring buffer stores the last several seconds of transforms, flags and events at 60 Hz. Playback interpolates it with a time-scale curve and a scripted camera. Re-simulating from inputs would use less memory but would break as soon as anything was not repeatable.

### Bots

Each bot predicts the ball several seconds ahead by running the ball-only step, finds the earliest point it can reach in time, and picks an intent: attack, support, defend, collect boost or recover. A controller turns the intent into the same `ControlInput` a person produces. Roles are assigned per team by estimated time to reach the ball, with hysteresis so that they do not flicker, and human teammates are included in that estimate. Difficulty changes reaction delay, kickoff timing, top speed, aim error, boost use, dodging and aerials.

### Input

Keyboard uses physical key codes so that non-QWERTY layouts work. Ctrl, Cmd and Alt are never bound. Jump presses are latched until a sim step consumes them, so they are neither lost nor doubled when frame rate and step rate differ. The most recently used device is active.

### UI

Plain HTML and CSS over the canvas, updated by small TypeScript modules. HUD elements are only written when their value changes.

### Tooling

TypeScript, Vite, Vitest, Playwright and pnpm. Playwright drives the installed Chrome.

## Risks / Trade-offs

- [Goal mouth geometry causes invisible walls or missed posts] → Dedicated tests written with the arena function, before cars exist.
- [Car feel is subjective and cannot be fully tested] → Constants live in one file with comments; behavior tests check reachable speeds, jump heights, wall driving and aerials; final judgment is the player's.
- [Fast ball or car tunnels through a surface or each other] → 120 Hz steps move the ball at most half a meter per step, less than its radius, and the distance function always pushes back inside.
- [Bots look clumsy or get stuck] → Headless bot-against-bot matches over many seeds check for scoring, stuck cars and invalid state.
- [Bloom and particles are slow on weak GPUs] → Quality levels and a capped pixel ratio.
- [Gamepad feel cannot be verified without hardware] → Mapping is tested with a simulated gamepad; feel needs a hands-on check.
