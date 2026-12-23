# Tasks

## 1. Vesper

- [x] 1.1 Split `src/render/car.ts` into parts without changing the picture, and verify with screenshots before and after, and with all existing tests
- [x] 1.2 Add the surface function with creases and wheel arches, and verify with tests that normals point outward, that the mesh is closed where it should be, and that creases stay sharp
- [x] 1.3 Build Vesper's body, windows and details on it, and verify with tests that no part floats or is buried and that its size fits the collision box, and with screenshots from eight sides
- [x] 1.4 Build the new wheels, and verify with close-up screenshots that tread, spokes, brake disc and ring can be told apart, standing and turning
- [x] 1.5 Add the two-tone paint and the new lamps, and verify with screenshots of every paint and accent beside an Orange car, and at every quality level, that teams stay clear and that lamps do not hide the front
- [x] 1.6 Merge fixed parts, and verify with a test that a car stays below 25,000 triangles, and with a browser test that shared shapes, lights and shader programs behave as before when the look changes

## 2. Movement

- [x] 2.1 Add the springs for the body, and verify with tests that it leans, dives, squats and dips the right way, settles, does the same at 30, 60 and 144 frames per second, stands still in a pause and is reset by a sudden change of place
- [x] 2.2 Verify with a test that the body touches neither floor nor wheels in the most extreme position, for every suspension length
- [x] 2.3 Give each axle its own spin, and verify with tests a hard start, steady driving, a powerslide and flight

## 3. First verdict

- [x] 3.1 Have the user look at Vesper and drive it, and adjust style, glow and movement until they approve it as the model for the others

## 4. The other bodies

- [x] 4.1 Build Bruin, and verify it as in 1.3
- [x] 4.2 Build Quill, with open front wheels, and verify it as in 1.3
- [x] 4.3 Build Boulder, and verify it as in 1.3
- [x] 4.4 Verify with screenshots from behind at camera distance that all four outlines are clearly different, and remove the old shapes

## 5. Integration checks

- [x] 5.1 Run all unit tests, and all browser tests in Chrome, Firefox and WebKit, and verify that they pass and that `src/sim`, `src/bots` and `src/practice` are unchanged
- [x] 5.2 Verify that frame time and draw calls in a 2v2 match are no higher than in the published version, at every quality level
- [x] 5.3 Have a different model review the changes against the specs, and verify each finding is fixed or explained
- [x] 5.4 Have the user look at all four cars and play with them, and adjust them until they are happy

## Workflow follow-up

- Verify the implementation against the specs, then archive this change.
