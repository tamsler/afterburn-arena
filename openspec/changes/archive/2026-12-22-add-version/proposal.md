# Proposal

## Why

The game changes often, and nobody can tell which version they are playing. Players cannot say where they saw a problem, and there is no list of what changed when. The repository has no tags or releases, and `package.json` still says 0.1.0.

## What Changes

- Give the game a version number in three parts, starting at 1.0.0. `package.json` holds it, and nothing else repeats it.
- Show the version in a corner of the main menu, with a link to what is new.
- Add `CHANGELOG.md`, written for players.
- After a new version is published to the site, GitHub tags that commit, for example `v1.1.0`, and creates a release with the matching section of the changelog.
- Describe in `AGENTS.md` when the number goes up.

### Out of scope

- Tags for work published before 1.0.0. The changelog sums it up in one section.
- Telling players in an open tab that a new version is out.
- Choosing or playing older versions.
- Downloads attached to releases.

## Capabilities

### New Capabilities

- `releases`: how versions are numbered, tagged and described.

### Modified Capabilities

- `game-ui`: the main menu shows the version.

## Impact

- `package.json`, `vite.config.ts`, a small `src/version.ts`, `src/ui/menu.ts`, `src/ui/style.css`.
- `.github/workflows/deploy.yml`: one more job after the deployment. Only that job may write to the repository.
- New `CHANGELOG.md`. `README.md` and `AGENTS.md` get a short section each.
- No new dependencies and no new GitHub Actions.
