# Design

## Context

- `CarView` builds a car from a team and one of two designs. Paint, neon, flame, underglow and point light all take their color from `TEAM_COLOR[team]`.
- `World.setCars` keeps the existing cars when the list of teams has not changed. The bots' match behind the menu and a 2v2 match have the same list.
- `Effects` creates trails when the cars are built, and draws goals from a `goal` event that names the scorer. An own goal, or a goal nobody touched, has no scorer.
- Replays draw recorded frames and events through the same `World`, so whatever the world knows about a seat also applies in replays.
- Changing the number of lights in the scene makes Three.js rebuild every lit material, which freezes the game for up to a second. A new kind of shader causes a smaller pause the first time it is drawn.
- The main menu has eight rows and only just fits at 1280×720.
- The player is always car 0 on team Blue.

## Goals / Non-Goals

**Goals:**

- The simulation never learns that looks exist. That makes "looks do not affect play" true by construction.
- One way of drawing a look, used by the preview, matches and replays.
- Adding a color or style later means adding one entry to a list.

**Non-Goals:**

- A general cosmetics system with ownership or categories.
- Support for a player on team Orange. Paints are chosen for Blue only, and an Orange set would be needed if that ever changes.

## Decisions

### A look is five ids in the settings

`src/looks.ts` lists the options with id, name and color values, without importing Three.js, so that settings, menu and tests can use it. The ids join `Settings`, `CHOICES` and `DEFAULTS` as `body`, `paint`, `accent`, `trail` and `blast`. Loading, checking each value, falling back and saving then work as they do for every other setting. A storage key of its own was the alternative, but would repeat all of that.

| Choice | Options, original first |
|---|---|
| Body | Vesper, Bruin, Quill, Boulder |
| Paint | Azure, Ice, Teal, Cobalt, Midnight, Violet |
| Accent | Steel, White, Lemon, Lime, Pink, Black |
| Boost trail | Jet, Helix, Sparks, Pulse |
| Goal explosion | Shockwave, Fireworks, Vortex, Geyser |

### Team identity: paint varies, light does not

Paints stay between teal and violet, on the far side of the color wheel from orange. Everything that glows stays in the exact team color: neon strips, wheel rings, flame, trail, underglow and the light pool on the floor. At a distance and at speed, the glow is what a player actually sees. Accents cover only the wing and the wheel spokes, and there is no orange or red among them. "Steel" is today's dark wing with grey wheels.

Letting the player choose any paint was the alternative. It would need outlines or markers to keep teams clear, which would cost more of the look than it gains. Free trail colors were left out for the same reason, since a trail is often the only visible part of a distant car.

### Bodies share everything except their shell

The new bodies are lists of slices like the existing two. Skirts, splitter, tail bar, antenna, stripe and hood scoop have fixed positions today that suit the existing bodies, and would float or be buried on others, so each design also supplies those. Boulder looks upright through its shape, not through extra height. Wheel positions, exhausts and the collision box are the same for all four, so effects need no changes for them. A test compares the size of each body with the collision box, using the two existing bodies as the measure of what is acceptable.

### Each seat has a look

`World.setCars` takes a look for each seat as well as its team, and compares both when deciding whether to keep the cars. Without that, a 2v2 match started from the menu would show the bots' car instead of the player's. Bots get the looks they have today: original paint, trail and explosion, with Vesper and Bruin alternating by seat.

When one seat changes, only that car is rebuilt. The new car is added before the old one is removed and disposed, within one frame, so the number of lights drawn never changes and shared shaders stay loaded. Body and wheel shapes are shared between cars and must no longer be disposed with a single car. Colors handed to materials are copies, because changing `TEAM_COLOR` itself would recolor the arena and every other car.

### Trails and explosions use existing parts

All styles are made of the existing particles, ribbons, rings, spheres and flash. No new shaders or lights are needed, so nothing has to be prepared the first time a style is seen.

- **Jet**: today's two straight ribbons.
- **Helix**: the two ribbons wind around each other.
- **Sparks**: thin ribbons with a dense spray of short sparks.
- **Pulse**: thin ribbons with rings left behind at a steady rhythm.

The flame at the exhaust is the same for all.

The camera follows 2.4 to 4.4 meters behind the car, and at top speed passes anything left standing in the air within a fifth of a second. Each trail must therefore be recognizable within the first 3 meters behind the car, and nothing large may be left in the camera's path. The rings of Pulse move along with part of the car's speed, as the boost particles already do, and are gone before the camera reaches them. A ribbon gains at most one point per drawn frame, so Helix winds slowly, about once in 3 meters, or adds points in between, to stay round.

- **Shockwave**: today's burst, spheres and floor rings.
- **Fireworks**: a small burst in the goal, then several shells that open above the field.
- **Vortex**: particles spiral up around a column of rings.
- **Geyser**: a tall jet from the goal mouth that rains back down.

Stadium lights, crowd, confetti, sound, camera shake and the push on nearby cars are the same for all. Later stages of an explosion wait in a short list that runs on game time, so they pause, slow down in replays and disappear with `clear()` like everything else. Every style must be recognizable within its first second, because a replay ends 1.1 seconds after the goal and a training result after 1.2, and both then clear everything. Stages after that are extra. Each explosion may use about as many particles as today's, because low quality has only 3,000 for everything.

Effects are born at the newest simulation step, while the picture is blended from the last two steps and so is slightly older. They used to be dropped for being "in the future" on their first frame, which left live goals without rings or flash. A birth up to a tenth of a second ahead now counts as just born.

The shaders for flame, rings and spheres are loaded when cars are built, by drawing one of each without any light. Otherwise the first boost after every change of body or color would pause for almost a tenth of a second.

### Which explosion plays

`Effects` uses the look of the credited scorer's seat, and the standard one when there is no scorer. Free play needs one exception. The simulation counts a ball in the blue goal there as an own goal, but the player means to score at both ends. `Game` knows it is in free play and passes the player's seat along with the event. Training keeps the general rule, so letting in a shot during saves does not set off the player's own celebration.

### The preview is a staged frame, not a match

While the screen is open, the bots' match is not stepped. Instead a small `Preview` in `src/render` makes a `Frame` by hand: car 0 placed for the shot, the ball inactive and the other three cars marked as demolished, which already hides a car but keeps its light. The usual `World.render` draws it. There are three shots, chosen by the menu row in focus:

- **Body, paint, accent, back**: the car stands at the center while the camera circles it.
- **Boost trail**: the car drives a wide circle while boosting, with the camera beside and behind it. A parked car would show no trail, because ribbons only grow when their start moves.
- **Goal explosion**: the camera looks at a goal, and a made-up `goal` event sets off the explosion, once on arrival and once per change. It does not repeat by itself, since a large flash every few seconds is unpleasant.

The menu gains a callback that reports the row in focus. Pointing with the mouse moves the focus, so on the way to "Back" it can cross the explosion row. The shot therefore changes only after the focus has rested for about a quarter of a second, or when an option is actually changed.

The aim of the camera is shifted so that the car sits in the free part of the screen beside the menu. Starting a one-car match for the preview was the alternative. It would change the number of lights, and need inputs that keep a simulated car where the camera wants it.

Leaving the screen clears the effects, returns seat 0 to its bot look, takes fresh frames of the bots' match at the current time and continues it, as the end of a replay does. Time keeps counting forward throughout, because effects expect it never to go back.

### Menu

"Your car" takes the place of "Match length" in the main menu. Match length is changed rarely and is also in Settings. A ninth row was the alternative, but would need smaller rows at 1280×720. The new screen steps through options with the same left and right controls as Settings, so there are no new controls. It is offered from the main menu only, because the preview needs the arena, which a paused match is using.

## Risks / Trade-offs

- [A paint or accent weakens team recognition] → A test keeps every color a set distance from orange. Screenshots compare all paints with an Orange car at close and long range.
- [A trail blocks the view, since the camera sits right behind the car] → Screenshots of each style while boosting, and the user tries them. Screenshots are taken from the chase camera at top speed, not only in the preview.
- [A pause when changing options or entering the screen] → A browser test counts lights and shader programs before, during and after, and fails if they change after the first visit.
- [The player's look appears on a bot, or the reverse] → Browser tests check every seat after going from the menu to 2v2, 1v1, practice and back.
- [New bodies look crude beside the existing ones] → Tests cannot judge this. The user looks at all four before anything is published.
- [Fast stepping stacks explosions on top of each other] → Each new preview clears the one before it.
