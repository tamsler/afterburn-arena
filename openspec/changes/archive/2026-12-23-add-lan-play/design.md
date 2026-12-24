# Design

## Context

- `src/sim` and `src/bots` run without a browser. `MatchState` is plain data. A trial sent it as JSON after every second step and went on from the copy. After 90 seconds it was identical to a match that had never been copied, at both arena sizes.
- A step of a 1v1 match takes about 11 µs, and one is due every 8333 µs. The state is 4 to 6.5 KB of JSON.
- A trial server in Node ran 120.0 steps per second and sent the state 60 times per second, about 2.3 Mbit/s per player. On the same computer, updates arrived 13 to 20 ms apart, and at most 25 ms. There are no measurements over Wi-Fi yet.
- `src/game.ts` treats the player as car 0 throughout, steps the match itself, and calls `endReplay` when a replay is over. HUD, sound and results already take the number of the player's car.
- Slow motion after a goal slows down the steps of the simulation, so it is part of what both players have to share.
- The published site uses HTTPS. A page there cannot simply connect to a computer at home, which has no certificate.

## Goals / Non-Goals

**Goals:**

- One way for both players: the host's page is a client like the other one.
- The rules of a shared match can be tested without a browser, sockets or waiting.
- Matches against bots, free play and training run exactly the code they run today.
- Prediction, bots and replays can be added later without changing how the server works.

**Non-Goals:**

- Protection against a cheating player beyond checking what arrives. The two know each other.
- Small messages. The network at home has room for plain JSON.

## Decisions

### The server runs the match

A Node process steps the match and sends the state to both players. They send only their controls.

- *Running it in the host's page* would need no separate match loop, but a browser stops drawing and slows down timers in a hidden tab, and the match would stop for both. A page also cannot accept connections, so a server would be needed anyway.
- *Both pages simulating with exchanged controls* needs exactly the same result in both browsers. The simulation uses `Math.sin`, `Math.exp` and others, whose last digits may differ between browsers.

### WebSocket and the package `ws`

Node has no WebSocket server of its own. `ws` is small and has no dependencies. It is a development dependency, like Vite, because the published game does not contain it.

WebRTC can send without waiting for lost packets, which helps on a bad network. But it needs a native package in Node and more steps to connect. On a home network, lost packets are rare enough to start without it.

### The host serves its own build of the game

`pnpm host` builds the game and the server with Vite, both in the mode `lan`, into `node_modules/.cache/lan`, and starts the server with Node. Each build took less than a second in a trial. The server uses Vite's preview server for the files and accepts WebSocket connections at `/lan` on the same port.

- The mode decides at build time whether the menu offers "Two players". In the public build that code is left out, so the page never looks for a server.
- Because game and server are built together, both speak the same version. A page that was left open from an older version is told to reload, by a version number in its first message.
- Loading the simulation from a Vite config file also works, but Vite warns that it will stop supporting that for imports without file extensions, which this project uses throughout.
- The page is served over plain HTTP. The keyboard, sound, storage and WebGL do not need HTTPS. Gamepads do in some browsers, see the risks.

### Code in `src/lan`

| File | What it does |
|---|---|
| `messages.ts` | Types and version of the messages, and checks for what arrives. |
| `room.ts` | Seats, match, pauses, rematch. It is told the time and the seed, and has no sockets, timers or clock. |
| `host.ts` | Files, sockets, timer and printed addresses, for Node only. |
| `main.ts` | What `pnpm host` runs: starts the server and prints the addresses. |
| `timeline.ts` | Which moment a page draws, and which events it shows. Like the room, it is told how much time has passed. |
| `client.ts` | The connection in the browser. |

`tests/purity.test.ts` checks whole folders and allows imports only from the same folder and `src/sim`. It gets an entry for `messages.ts` and `room.ts` alone, which may also import `src/loop.ts`, `src/looks.ts`, `src/settings.ts` and `src/input/latch.ts`. The settings are only used for their lists of valid choices.

### Controls are sent as they are, jumps as a count

After each frame, a page sends its current controls and how often jump was pressed since it joined. The server keeps the last controls of each seat and gives every new press to a `PressLatch`, as the page does today. A short tap then counts exactly once, and direction and jump arrive together, which a dodge needs.

Sending one entry per step would need a queue on the server, which adds delay and has to be kept from growing when the clocks of two computers differ. When a page loses focus or is hidden, it sends the release of all controls at once, because a hidden page draws no more frames. The server also releases them when a connection ends.

### The whole state, 60 times per second

After every second step, and after every single one in slow motion, the server sends the state, the events since the last message with the step of each, the number of steps since the room was opened, and the rate of slow motion. While the match waits or is paused, it sends once per second.

Sending the whole state makes joining, reloading and recovering from a gap the same as any other update. It is also what prediction would need later. Sending only what changed would save bandwidth that is not short.

### Drawing slightly in the past

A page draws the moment six steps, or 50 ms at normal speed, before the newest step it expects the server to have reached, and blends the updates on both sides of it with `blendFrames`. The newest update can already be 17 ms old when the next one is due, so this leaves room for updates that are about 33 ms late.

Time on a page is counted in the steps of the room, and it advances at the rate the server sends. Counting in seconds would not work: after a goal the match runs at 28% of its speed, a step then takes 30 ms, and 50 ms leave too little room for a late update. The tick of the match would not work either, because it starts again with a rematch, and effects expect time that never goes back.

- When it is not at the right distance, the page draws up to half as fast again or half as slow until it is, so that time neither jumps nor runs backward.
- What counts for the estimate is when an update arrives, and not the frame after that. In a trial, going by frames alone was wrong by up to a frame.
- Events happen when their step is drawn, not when they arrive, so that sound and effects fit the picture.
- After a gap of more than a quarter of a second, the page goes straight to the newest update and drops the events in between. A hidden page goes on receiving updates and keeps only the newest.
- An update that contains a kickoff is not blended with the one before. A respawn needs no rule, because `blendFrames` does not blend a car that has just come back.
- Whatever must not be missed, such as the score, the result and a pause, is read from the state and not from events.

With 10 ms to the host and back, it takes 63 to 78 ms on average from a key to a drawn frame, measured in Chrome, Firefox and WebKit with two pages on one computer. In a match against bots it takes 9 to 11 ms. The screen itself comes on top of both. In the first playtest over Wi-Fi, messages to Orange and back usually took 9 ms and at most 19 ms, a gamepad worked on the second computer, and driving was good enough to go on without prediction. In the last playtest, one stretch had 1 in 20 messages take more than 73 ms, and the match still looked smooth. Sending every step would allow a delay of about 42 ms for twice the bandwidth.

### Slow motion comes from the server

The function that slows down time after a goal moves from `src/game.ts` to `src/loop.ts`. The server applies it to its own steps. A page uses the rate of the newest update, for its own time as well as for sound and effects. It therefore slows down up to six steps, less than 0.2 seconds, before the ball is seen crossing the line. The server tells of a goal at once and not with the next update that is due, because a page that learns of it late runs ahead and then has to wait.

### Noticing a lost connection

The server sends a WebSocket ping every second and frees the seat when there has been no answer for 4 seconds. Browsers answer pings by themselves, also in a hidden tab. A page that sends no controls is therefore not taken for a lost one. In the other direction, a visible page that has received nothing for 4 seconds says that the connection was lost.

### Seats

Whoever joins first gets Blue, the next Orange. A page keeps a random number in the storage of its tab and sends it when it joins. If a seat already belongs to that number, the new connection takes the place of the old one. Without this, a player who tries again before the server has noticed the loss would find their own seat taken.

A seat whose connection has ended is free for anyone. The state is complete, so a newcomer needs nothing else to go on. A third person could take the place of someone who has just left, which is acceptable at home.

Blue sends match length and arena size with its look. They are read at a start and at a rematch.

### The player's car is a number of the session

The constant `PLAYER` in `src/game.ts` becomes the seat of the running session, 0 everywhere except for Orange. Local matches and matches from a server differ only in where the next frame and its events come from. Everything after that, such as effects, camera, sound and HUD, stays shared.

### Paint for Orange

All paints are shades of blue or close to it. For an Orange car, the server's side of the match replaces the paint by the original one, which is the team color. Showing every player as Blue on their own screen would keep the paints, but two people in the same room would then talk about different colors. Paints for Orange can be added later.

### Tests start their own server

A room holds one match, and the browser tests run in parallel. The tests therefore build once and then start a server on a port of its own for each test. For tests, the server can hold back messages by a fixed and a varying time, to imitate Wi-Fi.

## Risks / Trade-offs

- [Driving feels late] → Two people play over Wi-Fi as soon as the first version can be driven, before menus and pauses are built. If it is not good enough, sending every step with a shorter delay is tried first, and prediction is planned as its own change.
- [Wi-Fi pauses for longer than the page holds back] → The car stops for a moment and goes on from the current state. The server measures how long its pings take to each page and back, and prints it when a player leaves. The first playtest records that.
- [Orange cannot use a gamepad] → Firefox allows gamepads only on secure pages, and an address at home without a certificate is not one. The page says so when gamepads are not available. Chrome still offers gamepads there. That has been seen without a real gamepad, and Safari is unknown, so both are tried. The host's own page at `localhost` is not affected.
- [The firewall of the host blocks the connection] → README and the waiting screen say to allow it. Some guest networks keep computers apart, which the game cannot change.
- [Several addresses] → A computer with VPN or two networks has more than one. All are shown.
- [The game changes for those who play alone] → The seat replaces a constant, and matches against bots keep their own path. All existing tests must pass with unchanged expectations.
- [Open to the home network] → The server runs only while the command runs, serves only the built game, checks sizes and values of messages, and compares the origin of a connection with its own address.
- [The host's computer is slow or goes to sleep] → The match slows down or stops for both, and never skips ahead.

## Migration Plan

Nothing changes for players of the public site. It can be published at any time, and undone by reverting the change.
