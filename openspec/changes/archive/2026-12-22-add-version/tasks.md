# Tasks

## 1. Version in the game

- [x] 1.1 Set the version to 1.0.0, pass it and the commit into the build, and verify with a test that the game reports the number in `package.json`
- [x] 1.2 Show the version in the main menu with a link to its notes, and verify with browser tests in Chrome, Firefox and WebKit that it is readable, links to the right place, is absent during play and covers no row in a small window

## 2. Releases

- [x] 2.1 Write `CHANGELOG.md` with an entry for 1.0.0, and verify with a test that the current version has an entry
- [x] 2.2 Add the release job, and verify its script locally for a new version, an existing one and a missing entry, without creating anything on GitHub
- [x] 2.3 Describe versions in `AGENTS.md` and `README.md`

## 3. Checks

- [x] 3.1 Run all unit and browser tests, and have a different model review the changes, including the permissions of the workflow
- [x] 3.2 After the user approves publishing, verify that the live game shows v1.0.0, and that the tag and release point to the published commit

## Workflow follow-up

- Verify the implementation against the specs, then archive this change.
