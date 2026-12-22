# Design

## Context

- The simulation already emits an event for almost everything that needs a sound: `hit`, `bounce`, `bump`, `jump`, `dodge`, `land`, `pad`, `demo`, `respawn`, `save`, `count`, `go`, `goal`, `overtime` and `over`. Most carry a position, and hits, bounces, bumps and landings carry a strength.
- `Frame` holds each car's speed, throttle, boosting, sliding, supersonic and demolished state. Live play and replays both produce frames and events, and `Game.react` and `Game.showReplay` are the two places that consume them.
- Browsers keep sound off until the player interacts with the page. A key press or click always counts. Whether a gamepad button does depends on the browser.

## Goals / Non-Goals

**Goals:**

- Sound reads the same frames and events as the graphics, so replays need no special cases.
- Sound quality can be checked by measurement as well as by ear.
- No noticeable effect on frame time.

**Non-Goals:**

- Changing the simulation to suit sound. If a sound needs a state change that has no event, it is worked out from two frames.
- Realistic acoustics such as echoes that depend on the position in the arena.

## Decisions

### Make sounds in code with the Web Audio API

Short sounds are built from oscillators, filtered noise and volume curves. This keeps the download small, avoids licensing, and lets strength and slow motion change a sound continuously. Recorded samples would sound more realistic, but would need sourcing, credits and loading, and fit the neon style less well. A sound library such as Howler plays files, so it would not help here.

### Module layout

```
src/audio/
  mix.ts      pure functions: placement, distance, engine pitch, crowd level
  mixer.ts    the audio context, volume groups and limiter
  sounds.ts   one function per short sound
  car.ts      the continuous sounds of one car
  crowd.ts    the crowd bed and its reactions
  sound.ts    what the game talks to: event, update, pause, mute, menu
```

`game.ts` calls `sound.event(e, frame)` beside `world.event`, and `sound.update(frame, pose, rate)` once per drawn frame. Everything that decides how loud, where or how high a sound is lives in `mix.ts`, so it can be tested without a browser.

### Volume groups

```
arena (cars, hits, match) ─┐
crowd ── crowd volume ─────┼─ master volume / mute ─ limiter ─ output
menu ──────────────────────┘
```

Pausing fades out the arena and crowd groups and leaves the menu group on. Skipping a replay fades the arena group within a few hundredths of a second and stops its short sounds. The limiter at the end prevents clipping when many sounds coincide.

### Left-right and distance placement, not full 3D

Each sound gets a stereo position from its direction relative to the camera and a volume from its distance. Browser 3D audio (`PannerNode` with HRTF) costs more for each sound and colors it, and with fast camera turns it is no clearer. The player's own car stays centered, because the camera swings around it in ball view. Goals, countdown and crowd have no position.

### Slow motion

`update` receives the current rate of game time. Continuous sounds scale their pitch with it, and short sounds use the rate at the moment they start. Changing sounds that are already playing would need every sound to keep track of its parts, for little gain in sounds under a second long.

### Limits on sounds playing at once

At most 24 short sounds play together, and the quietest gives way. The same kind of sound from the same car cannot restart within 40 ms. Car voices are created once for each car and reused, since creating and dropping them during play causes pauses for memory cleanup.

### Volume settings

Both volumes use steps of 10% from 0 to 100, through the existing `CHOICES` list, so saving, validation and menus work unchanged. Defaults are 70% master and 60% crowd. Mute is saved separately, so unmuting returns to the same volume.

### Checking sound without listening

Browser tests render each sound with `OfflineAudioContext` and measure it: it is not silent, contains no invalid values, ends when expected, and does not clip. The same method compares a hard hit with a soft one and renders the worst case of many sounds at once. This catches broken sounds, not unpleasant ones. The user judges how it sounds, and all levels sit together in one table to make changes easy.

## Risks / Trade-offs

- [Made-up sounds feel cheap or tiring, especially engines heard for minutes] → Keep engines low in the mix, vary repeated sounds, and have the user listen before the change is finished.
- [A gamepad button does not start sound] → Try to start on every input. While sound is still blocked, show a short prompt in the menu.
- [Sound continues in a hidden tab] → Suspend the audio context when the page is hidden, in menus as well as in matches.
- [Clicks when sounds start or stop suddenly] → Every volume change is a short ramp, including mute and pause.
- [Sound slows the game down] → Limits above, plus a frame-time comparison with sound on and off in a 2v2 match.
- [Browsers differ] → Use only long-supported Web Audio features, and run the sound tests in Firefox and WebKit as well as Chrome where they are available.
