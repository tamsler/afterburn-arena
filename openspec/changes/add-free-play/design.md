# Design

## Context

- `stepMatch` in `src/sim/match.ts` runs everything: physics, clock, goals, countdowns and kickoffs. The physics part, `simulate`, is private to that file. `createMatch` always makes two teams of equal size.
- `Game` knows two modes, `menu` and `match`, and most of its checks ask which of the two is active.
- The gamepad reader gives the D-pad and the left stick the same names (`up`, `down`), because both move through menus. In play the D-pad is unused.
- `Bots` works out the ball's path many times a second even when it has no cars to drive.
- `placeCar`, `predictBall` and the arena distance function already do most of what setting up a shot needs.

## Goals / Non-Goals

**Goals:**

- One set of physics. Practice must never drift from how a match plays.
- Practice rules that run without a browser, so that every shot can be tested.
- Resetting feels instant.

**Non-Goals:**

- A general system for game modes. Two practice modes do not need one.
- Changing how matches play. The existing match tests must pass unchanged.

## Decisions

### Practice is a match with its rules switched off

`MatchConfig` gains `practice`. When it is set there is one car, the state starts in `play`, the clock never runs, and after a goal the state stays in `goal` until the practice code puts the ball back. Everything else goes through the same `simulate`. The goal explosion does not throw the car in practice, because being flung across the arena after every goal gets in the way of trying again.

Writing a second step function was the alternative. It would avoid the setting, but would have to repeat the order in which cars, ball, contacts and pads are handled, and the two would drift apart.

### Module layout

```
src/practice/
  practice.ts   what the game talks to: step, primary, secondary
  free.ts       free play
  training.ts   tries, results and moving through a pack
  shots.ts      the 24 shots, as plain numbers
```

Free play and training both wrap a `MatchState` and offer the same three calls: `step(input)`, `primary()` (reset or restart) and `secondary()` (bring the ball or skip). `Game` calls them in place of `stepMatch` when practicing. Like `src/sim`, this folder may not touch the browser, and the existing purity test is extended to cover it. Results travel as new events (`setup`, `made`, `missed`, `finished`), so that display, camera and sound react to them the way they already react to goals.

### Controls: R and F, D-pad down and up

R and F are beside WASD, so the driving hand can reach them. The D-pad is free during play. It shares a thumb with the stick, so using it means letting go of steering for a moment, but every other button is taken. The gamepad reader gets separate names for the D-pad buttons, read from the buttons only, so that pushing the stick can never reset the ball. In a match both controls do nothing.

Using the same two controls in both modes leaves less to learn. A "previous shot" control was left out, since a pack is short and can be restarted from the pause menu.

### Bringing the ball

The ball is placed about 5 meters ahead of the car along its flat heading, resting height above the ground, with the car's horizontal velocity. The place is then moved into the arena with the arena distance function. If it would end up within 2 meters of the car, as happens nose-first against a wall, the ball goes toward the middle of the arena instead. In the air the ball appears ahead at the car's height, which makes it useful for aerials. The camera is not snapped, since the car has not moved.

### Moving things without a streak

Drawing blends the last two simulation steps. Whenever practice moves the ball or car by hand, both steps are set to the new state, or the ball would be drawn flying across the arena for one frame. The ball's trail is cleared for the same reason. The slow motion after a goal stretches real time, so the wait before the ball returns is set to about one second of game time to stay within two real seconds.

### How a try runs

```
waiting ──first control──▶ running ──made / missed──▶ showing ──1.2 s──▶ waiting
   ▲                          │
   └────── restart / skip ────┘
```

While waiting, nothing is stepped, so ball and car stay exactly in place. Held controls are ignored for the first half second, because a player is usually still on the throttle when a try ends. Jump is also remembered as held, as during a countdown, so it does not fire by itself.

Saves end early: once the player has touched the ball and its predicted path has stayed clear of the goal for one second, the save counts. Waiting out the full time after each save would be dull. The prediction covers the next 10 seconds, much further than for save statistics, so that a slow ball still creeping toward the goal does not count as saved.

Each try starts from a newly created state, not a cleaned-up old one, so nothing from the last try can leak in: pads, random numbers, last touches and every detail of the car. Saves also set which goal the ball is heading for from the start, because the existing save detection relies on it. After a try is decided, ball and car keep moving while the result shows, but goals no longer count.

### Only first tries count toward the result

The result is the number of shots made on the first try, from 0 to 8. It is easy to understand and rewards consistency, and a shot can still be repeated until it works. Restarting after a try has begun uses up that try. Otherwise a player could restart until the approach looked good.

### Shots are data, and tests prove they are possible

Each shot is a car position and heading, a ball position and velocity, a time limit and a short name such as "Rolling across". For every shot, a test checks that:

- car and ball start inside the arena and apart
- untouched, the ball stays out for shooting and aerials, and goes in for saves
- an aerial is first touched off the ground, and an Ace bot that is not allowed to jump never makes it
- an Ace bot makes it at least once in a number of tries with small differences in its aim

The Ace bots already shoot, fly and save, so they are a fair stand-in for a good player. An untouched aerial counts as missed as soon as the ball is low enough for a car on its wheels, because otherwise the easiest way to make one is to wait and drive into it. A shot the bot cannot make is changed, or proven possible with a recorded set of inputs.

### Saving

The free play boost choice joins the existing settings. Best results are stored under their own key, and anything missing or invalid counts as no result.

### Display

The pause handling now only leaves out the end of a match. It must also leave out the pack result, or losing focus there would open the pause menu on top of it.

Practice reuses the boost gauge, camera label and message area. The score bar is hidden. Training shows pack, shot, first-try count and time in its place. A small line shows the two practice controls for the device in use.

## Risks / Trade-offs

- [The new setting changes matches by accident] → The existing tests of full bot matches and difficulty levels run unchanged.
- [Shots are possible but no fun, or in the wrong order of difficulty] → Tests cannot judge this. The user plays all three packs before the change is finished, and shots are plain numbers that are quick to adjust.
- [Aerial shots are too hard for new players] → The first ones need only a jump and a short boost.
- [Main menu gets crowded] → It grows from 6 to 8 rows, as many as the settings screen has now. Packs are on a screen of their own.
- [Code that assumes a second car or team] → Tests start practice right after a 2v2 match and the menu scene, which is where a different number of cars has caused a crash before.
