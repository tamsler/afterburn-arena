# Design

## Context

- Every push to `main` runs the tests, builds the game and publishes it. There are no tags or releases yet.
- Immutable releases are on: once a release is published, its tag cannot be moved.
- Workflows may only read the repository unless a job asks for more, and only GitHub's own actions and pnpm's may run.
- Changes are pushed straight to `main`, so GitHub's generated release notes, which list pull requests, would be almost empty.

## Goals / Non-Goals

**Goals:**

- One place to change the number.
- A tag exists only for what has really been published.
- Two builds with the same number can still be told apart.

**Non-Goals:**

- Working out the number from commit messages.

## Decisions

### The number means something to players

- The last part goes up for fixes, the middle part for anything new that players notice, and the first part for a change that makes saved settings or results useless, or that changes the game fundamentally.
- Changes to documentation, tests or the workflow do not need a new version.

### `package.json` is the source

Vite reads the version and the short commit when it builds, and puts both into the game as constants. `src/version.ts` is the only file that reads them. The menu shows `v1.1.0`. The commit is in the tooltip of the version, so that a build without a new number, such as an update of a dependency, can still be identified.

Asking GitHub for the newest tag while the game runs was the alternative. It would need the network, reveal every player's visit to another service, and could name a version other than the one being played.

### The tag comes last

The new job runs after the deployment. It reads the version from `package.json`. If a release with that tag exists, it does nothing. Otherwise it creates the tag and the release on the published commit in one step, with GitHub's own command-line tool. The other order could leave a tag, which cannot be moved, on something that never went live.

The notes are the section of `CHANGELOG.md` for that version. A unit test checks that the section exists, so a forgotten entry stops the build before anything is published.

### Permission to write

Only this job gets `contents: write`. It installs no packages and runs no code from them, so a bad dependency cannot reach that permission.

## Risks / Trade-offs

- [A change is published without a new number] → `AGENTS.md` asks for it, and the commit in the tooltip still tells builds apart.
- [The site is live but creating the release fails] → The job can be run again by itself, because it only acts when the release is missing. GitHub refuses if a later push has changed the workflow files in the meantime. Then the next version gets the next release, or the owner creates the missing one by hand.
- [The build differs between computers because it contains the commit] → It is the commit that was built, so a local build of the same commit still matches the live one.
