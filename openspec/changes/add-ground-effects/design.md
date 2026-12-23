# Design

## Context

- The floor is one shader: near-black turf in bands, with lines, light pools and shadows. It has no texture that could be painted on.
- All particles add light, so they can glow but never look like dust or soil, which cover what is behind them.
- `CarMotion` already knows how fast the front and rear wheels turn. `CarFrame` has the velocity and the distance from each wheel to the ground.
- Live play and replays draw from the same frames. A replay turns the time back, and effects are cleared when it starts and ends.
- A mock-up on the real floor showed that torn turf with lighter soil is clearly visible, both up close and from afar. Black rubber marks were much harder to see on the dark floor, and gray smoke hid them and the car.

## Goals / Non-Goals

**Goals:**

- What the ground shows follows from what each wheel does, not from a button.
- The ball, the cars and the field lines stay easy to see.
- Frame time stays about where it is.

**Non-Goals:**

- A physical simulation of soil.

## Decisions

### Slip is measured for each wheel

For every wheel on the ground, the renderer compares how fast the tire's surface moves with how fast the ground passes, forward and sideways. The difference is the slip. Slip above a threshold makes marks and debris, and more slip makes more of both. Powerslides, hard starts and braking then need no rules of their own. A landing adds to it for a moment.

### Marks are flat strips on the ground

Each wheel lays short pieces, one after another, about a hand's width long. All pieces are in one buffer with a fixed size and are drawn in one call. When the buffer is full, the oldest is replaced. The shader breaks up the edges with noise, adds the tread, and lets the marks fade with age. It uses the same light pools as the floor, so that a boosting car lights up the soil it passes.

Painting into a large picture of the whole floor was the alternative. To show tread it would need tens of megabytes, it would still be blurred up close, and it could not go back in time for a replay.

### Marks know when they were made

Every piece stores its time. Pieces from the future are not drawn. When a replay goes back a few seconds, later marks therefore vanish and return at the right moment. Only times later than the newest piece add new ones, so a replay lays nothing twice.

### Soil and dust cover what is behind them

The particles get a second set with ordinary blending: soft puffs for dust, and small solid pieces for clods and grass. As now, each is written once and moves by a formula on the graphics card, now with a bounce and rest on the ground. Dust is thin, low and short-lived. It is thinner still close to the camera and to the ball, because play comes before looks.

### Everything is ready before the first slide

Both new materials are drawn once, invisibly, at the start. Otherwise the first powerslide would cause a pause while the shader is built.

## Risks / Trade-offs

- [Dust hides the ball or a car] → Limits on thickness and height, screenshots of the ball in the thickest dust at every quality level, and the user's own verdict.
- [Marks flicker against the floor from afar] → They lie slightly above it and are drawn with an offset. Checked from the farthest camera positions.
- [Brown marks clash with the neon look] → The mock-up looks right. The color is one constant, and the user judges it before anything else is added.
- [Too many see-through layers are slow on weak computers] → Fixed limits for each quality level, and a comparison with the published version at every level.
