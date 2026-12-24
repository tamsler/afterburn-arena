# Afterburn Arena

Car soccer in the browser. Play 1v1 or 2v2 with bots: boost, dodge, fly, drive on the walls, and put the ball in the other goal. Practice alone in free play, or work on shooting, aerials and saves in training. Everything runs in your browser. Two people on the same home network can also play each other, with a small server on one of their computers.

**[Play it in your browser](https://tamsler.github.io/afterburn-arena/)** (desktop, with a keyboard or gamepad)

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer (24 or 26 also work) and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

Open the address it prints (usually http://localhost:5173). Use a desktop browser with WebGL 2.

## Play against another person

Two people on the same home network can play 1v1. One of them needs this project, as described above, and the other one only a browser.

1. On the first computer, run `pnpm host`. It builds the game, starts a server and prints two addresses.
2. On the same computer, open the first address and choose **Two players**.
3. On the other computer, open the second address and choose **Two players**. The match starts.

- The first player is Blue, and their match length and arena size count. The second is Orange, in the color of the team whatever paint they have chosen.
- Either player can pause and resume for both. Switching to another window lets go of the controls but does not pause.
- If someone leaves or reloads the page, the match waits. They can come back with **Two players**, or someone else can take their place.
- There are no replays and no bots in these matches.

If the other computer cannot open the page, allow incoming connections for Node.js in the firewall of the first one, and check that both are in the same network. Guest networks often keep computers apart.

Firefox allows gamepads only on secure pages, and the address for the other computer is not one. Use Chrome there to play with a gamepad. The computer that runs the server is not affected.

The server runs until you press Ctrl+C. Anyone in your network can open the game meanwhile, but nothing else on your computer.

## Controls

| Action | Keyboard | Gamepad |
|---|---|---|
| Drive and reverse | W / S | RT / LT |
| Steer | A / D | Left stick |
| Jump, double jump | Space | A |
| Dodge | Direction + Space in the air | Stick + A in the air |
| Boost | J or left mouse | B |
| Powerslide | K | X |
| Nose down / up in the air | W / S | Left stick |
| Air roll | Q / E | LB / RB, or hold X |
| Ball camera | L | Y |
| Sound on or off | M | View |
| Pause | Esc or P | Menu |
| Practice: reset, or restart a shot | R | D-pad down |
| Practice: bring the ball, or skip a shot | F | D-pad up |

If your car lands on its roof, press jump to flip it over.

These are the defaults. Choose **Controls** in the main menu or the pause menu to change them: select a key or button, then press the new one. If it is already in use, the two actions swap. The arrow keys also drive, the left mouse button also boosts, and Esc always pauses.

## Practice

- **Free play:** you and the ball, with no clock or score. Boost is unlimited unless you change it in the pause menu.
- **Training:** three packs of 8 shots. A shot starts when you move, and repeats until you make it or skip it. Only shots made on the first try count toward the result.

## Arenas

Choose **Arena** in the settings, also during a paused match: **Neon** (a stadium at night), **Daylight** (turf under a blue sky), **Dunes** (sand in the evening) or **Aurora** (snow under northern lights). Each has its own goals, which react to shots and put on a show when someone scores. Arenas only look and sound different: grip, boost pads and bots are the same.

**Arena size** is a setting of its own and works with all of them: **Standard** (80 × 102 m) or **Large** (96 × 122 m, with more boost pads). Goals, ceiling and cars stay the same. A new size applies from the next match or free play, and training always uses Standard.

## Your car

Choose **Your car** in the main menu to pick a body, paint, accent color, boost trail and goal explosion, with a live preview. The look is saved in your browser and only changes appearance: every car drives the same.

How the four bodies have changed since the first version:

![Vesper, Bruin, Quill and Boulder, each in the first version and in December 2026](docs/car-evolution.jpg)

## Test and build

```sh
pnpm test          # simulation, bots, input, replay and cameras (about 15 seconds)
pnpm test:browser  # the built game in Chrome (Chrome must be installed)
pnpm build         # type-checks, then writes static files to dist/
pnpm preview       # serves dist/ locally
```

The contents of `dist/` can be hosted on any static file server.

Every push to `main` runs the tests, builds the game and publishes it to GitHub Pages. See `.github/workflows/deploy.yml`. Pull requests get the same tests, plus a check for packages with known vulnerabilities.

## How the code is organized

| Folder | What it does |
|---|---|
| `src/sim` | The game itself: arena shape, ball, cars, contacts, match rules. All tuning numbers are in `constants.ts`, and the arena sizes with their boost pads in `sizes.ts`. |
| `src/bots` | Computer players. They read the match state and return the same controls a person would. Difficulty levels are in `skill.ts`. |
| `src/practice` | Rules of free play and training. The shots are plain numbers in `shots.ts`. |
| `src/input` | Keyboard and gamepad, and which control does what. |
| `src/lan` | Matches between two people: the room that runs a match, the server around it (`pnpm host`), and the browser's side of the connection. |
| `src/replay` | Recording and playing back goals. |
| `src/render` | Three.js scene, effects and cameras. The goals of each arena are in `goals`. |
| `src/looks.ts` | What a player can choose for their car, as plain data. The bodies are drawn in `src/render/car`, the trails in `effects.ts` and the explosions in `blasts.ts`. |
| `src/audio` | All sound, made in code. Loudness is set in `LEVEL`, `CAR_LEVEL` and `CROWD_LEVEL`, what each ground sounds like in `grit.ts`, and what is heard after a goal in `shows.ts`. |
| `src/ui` | Menus and in-match display. |
| `scripts` | What GitHub runs to release a version. |
| `openspec` | Specs and change plans. |

`src/sim`, `src/bots` and `src/practice` do not use the browser or Three.js, so they can also run on a server. A test enforces this.

To hear each sound on its own, run `pnpm dev` and open `/dev/`.

Add `?debug` to the address of a built game to reach the running game as `window.game` in the console.

## Versions

The main menu shows the version. [CHANGELOG.md](CHANGELOG.md) and the [releases](https://github.com/tamsler/afterburn-arena/releases) say what is new in each.

## Planning changes

The project uses [OpenSpec](https://github.com/Fission-AI/OpenSpec). `openspec list` shows changes in progress.

## Security

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
