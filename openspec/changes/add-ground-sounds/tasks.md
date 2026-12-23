# Tasks

## 1. Tires

- [x] 1.1 Pass on how hard each car tears the ground, and verify with tests that it is zero whenever no marks are made, and the same in a replay
- [x] 1.2 Add tearing and pattering to the car's voice, keep the squeal for walls, and verify by measurement that both follow the slip, are silent in gentle driving, and stop with pause, demolition and the end of a match

## 2. Impacts

- [x] 2.1 Give landings and bounces a sound for turf and one for glass, and verify by measurement that they differ and grow with strength
- [x] 2.2 Add the flame at the ground and falling soil after explosions, and verify that neither is heard high above the floor

## 3. Checks

- [x] 3.1 Add every new sound to the listening page, and verify that nothing distorts when all of them are heard with everything else
- [ ] 3.2 Run all unit tests, and all browser tests in Chrome, Firefox and WebKit, and compare frame time with the published version
- [ ] 3.3 Have a different model review the changes against the spec, and verify each finding is fixed or explained
- [ ] 3.4 Have the user listen while playing, and adjust until they approve the sound

## Workflow follow-up

- Verify the implementation against the spec, then archive this change.
