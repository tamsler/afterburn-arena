# Design

## Context

- A body is a list of up to six slices of seven points, joined by flat triangles and drawn with flat shading. That is where the paper look comes from.
- Everything else is boxes and cylinders placed by hand, about 60 separate meshes per car. Wheel arches are half-cylinders at the same place on every body. In the last release, lamps were found buried in a body and skirts floating beside one, because nothing ties such parts to the surface.
- `CarView` draws from a `CarFrame`, which already holds velocity, steering, throttle, suspension length for each wheel, and whether the car is boosting, sliding or on the ground. Live play, replays and the preview all use it.
- The body leans by at most 7 degrees sideways and 4 degrees lengthwise. It does not move up or down. All four wheels share one spin angle.
- Bloom spreads everything brighter than a threshold. Headlights are more than three times as bright as white.
- Changing the number of lights, or a material whose shader has not been used yet, causes a pause.

## Goals / Non-Goals

**Goals:**

- A shape is described once, and every part that sits on it asks that shape where it is.
- New cars cost no more to draw than the old ones.
- Movement depends only on what `CarFrame` already contains.

**Non-Goals:**

- A general modeling tool, or levels of detail by distance. There are at most four cars.

## Decisions

### Bodies are smooth surfaces made in code

A body is described by curves along the car: half-width, shoulder, roof and lower edge. A function gives the point and direction of the surface for any place along and around the car. The mesh samples it finely. Normals are smooth, except along lines marked as creases, where the surface is split to keep a crisp edge.

The lower edge of the side follows a circle around each wheel. The arch is thereby part of the body, with a flared lip along it and a dark liner behind.

Two alternatives were considered. Smoothing the present slices would blur the shapes without adding any. Models from files would look best, but would need an artist or licensed models, a loader and downloads, and the project has so far made everything in code.

### Details are placed on the surface by the same function

Panel lines, window frames, vents, grilles and lamps are given in coordinates of the surface, not in space. They are thin strips or shallow insets that follow its curve, so they cannot float or be buried when a shape is adjusted. Free-standing parts such as wing, mirrors and splitter get their feet from the same function.

### Few meshes, shared between cars

All fixed parts with the same material are merged into one mesh per design when it is first needed, and shared by all cars with that body. A car is then fewer than 45 meshes in place of about 60: about ten for the body, and six for each wheel, because every wheel turns and steers by itself. This pays for many more triangles. The limit is 25,000 triangles for a car, wheels included. The rule that shared shapes outlive a single car stays, and its test with it.

### Paint

The paint stays physically based with a clear coat, now over smooth normals, so that reflections glide across it. The lower body uses a darker tone calculated from the chosen paint. It is a second material of the same kind, so no new shader is needed. The accent still colors wing and spokes, and now the brake calipers as well. There is nothing new to choose, and the rules that keep teams apart apply to both tones.

### Light

Everything that glows stays in the team color, apart from white headlights and red tail lights. Headlights become a dim housing with a small bright core. The ring on the wheel gets thinner and sits at the rim's edge, so that spokes and brake disc are seen inside it. Brightness is set by looking at screenshots with bloom at every quality level.

The white glare on the front of the old car did not come from its lamps. It was a lamp of the arena, mirrored in a very smooth clear coat and spread by bloom. The clear coat is therefore a little rougher, so that such highlights stay soft.

### Movement is a small spring model in the renderer

A separate class holds height, roll and pitch of the body, each as a damped spring. It is pushed by the acceleration of the car in its own axes and by the speed at which it lands. It is stepped in fixed small steps of game time, so it looks the same at any frame rate, stands still in a pause and slows down in replays. The acceleration is smoothed over about a thirtieth of a second first. Without that, a knock that lasts one frame would count more at a low frame rate than at a high one. In a hard landing the suspension gives way so far that the tires reach higher than any fender. The body is therefore raised by whatever it lacks, so that it stays clear of the floor and of the wheels at every suspension length. How far a body reaches down is part of its model, because Quill's open suspension hangs lower than the others. A wheel is drawn as pushed in at once and comes back smoothly, so that it never sinks into the ground. Seen from the ground it still dips by up to about 10 cm.

When a car moves further in one frame than it could drive, the springs are reset. This covers kickoffs, respawns, resets and cuts in replays without telling the renderer about each of them.

Putting this into the simulation was the alternative. It would affect every car's state and replays, and could change play, for something that is only seen.

### Wheel spin is drawn from what the car does

Each axle has its own spin speed. Front wheels follow the ground. Rear wheels follow the ground plus slip, which grows with throttle at low speed and with sideways speed while powersliding, and fades quickly when they grip. The existing smoke of a powerslide already comes from the rear wheels, so it fits.

### Vesper first

Shapes, wheels, materials and movement are all built with Vesper, and the other bodies keep their old look until the user has approved it. The user then judges style, proportion, glow and movement on one car. Work stops there until the answer. The other bodies then only need their own curves and details.

## Risks / Trade-offs

- [Shapes made in code look odd to a person, which no test can tell] → Screenshots from many sides while building, and a stop for the user after the first car.
- [Smooth paint looks like plastic or soap in a dark arena] → Creases, a second tone and panel lines give it structure. If needed, the reflections get more contrast, checked on the ball and arena too.
- [More movement makes the car harder to read or feels like worse handling] → The collision box and the camera do not follow the body. The limits stay moderate, and the user tries it while driving.
- [Slower on weak computers] → Frame time and draw calls are compared with the published version at every quality level.
- [Tests rely on how a car is put together, such as lamps being boxes] → They are rewritten to test the same promises: size, visible lamps, no gaps, team colors.
