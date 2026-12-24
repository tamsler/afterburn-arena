import type { IncomingMessage } from 'node:http';
import { isIP } from 'node:net';
import { dirname } from 'node:path';
import type { Duplex } from 'node:stream';
import { preview } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import { MAX_MESSAGE, PATH, readMessage, type SeatId, type ToPage } from './messages';
import { Room } from './room';

/** The usual port. If it is taken, the next free one is used. */
export const PORT = 4180;
/** Milliseconds between looks at the clock. A step is due every 8.3. */
const TICK = 4;
/** Milliseconds between pings, and how many may go unanswered before a connection counts as lost. */
const PING = 1000;
const MISSED = 4;

export interface HostOptions {
  /** The folder with the built game. */
  page: string;
  /** Tells apart builds, so that a page left open from an older one is not let in. */
  build: string;
  port?: number;
  /** Milliseconds by which the next message is held back in either direction, to imitate a slower network in tests. */
  lag?: () => number;
  /** The same kickoffs every time, and a match of so many seconds, for tests. */
  seed?: number;
  seconds?: number;
  /** Is told when a player has left, with the milliseconds that messages took to their page and back. */
  left?: (seat: SeatId, trips: number[]) => void;
}

export interface Host {
  port: number;
  /** Where the player on this computer finds the game, and where all others do. */
  local: string;
  network: string[];
  close(): Promise<void>;
}

/** Only pages that came from this server may connect. A name could be made to point here by anyone, so only addresses count. */
export function allowed({ headers: { origin, host } }: Pick<IncomingMessage, 'headers'>): boolean {
  if (!origin || !host || !URL.canParse(origin) || !URL.canParse(`http://${host}`)) return false;
  const { hostname } = new URL(`http://${host}`);
  return new URL(origin).host === host && (hostname === 'localhost' || isIP(hostname.replace(/^\[|\]$/g, '')) > 0);
}

/** Hands messages on in the order they came, each held back by some time. */
function delayed<T>(lag: (() => number) | undefined, pass: (message: T) => void): (message: T) => void {
  if (!lag) return pass;
  let last = 0;
  return (message) => {
    const now = performance.now();
    last = Math.max(last, now + lag());
    setTimeout(pass, last - now, message);
  };
}

export async function startHost({ page, build, port = PORT, lag, seed, seconds, left }: HostOptions): Promise<Host> {
  const files = await preview({
    configFile: false, logLevel: 'warn', root: dirname(page), build: { outDir: page }, preview: { host: true, port },
  });
  const local = files.resolvedUrls!.local[0];
  const { network } = files.resolvedUrls!;

  const room = new Room(() => seed ?? Math.floor(Math.random() * 1e9), seconds);
  const seats = new Map<SeatId, WebSocket>();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE });
  const missed = new WeakMap<WebSocket, number>();
  const writers = new WeakMap<WebSocket, (text: string) => void>();

  files.httpServer.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (request.url !== PATH || !allowed(request)) {
      // Whoever is refused may be gone already, which must not end the server.
      socket.on('error', () => {});
      socket.end('HTTP/1.1 403 Forbidden\r\n\r\n', () => socket.destroy());
      return;
    }
    sockets.handleUpgrade(request, socket, head, (ws) => connect(ws));
  });

  function connect(ws: WebSocket): void {
    let seat: SeatId | null = null;
    const trips: number[] = [];
    const write = delayed(lag, (text: string) => { if (ws.readyState === ws.OPEN) ws.send(text); });
    const say = (message: ToPage) => write(JSON.stringify(message));
    writers.set(ws, write);
    missed.set(ws, 0);
    ws.on('pong', () => { if (missed.get(ws)) trips.push(performance.now() - pinged); missed.set(ws, 0); });
    // A damaged or oversized frame ends the connection, which is all there is to do about it.
    ws.on('error', () => {});
    ws.on('close', () => {
      if (seat === null) return;
      left?.(seat, trips);
      if (seats.get(seat) === ws) { seats.delete(seat); room.leave(seat); }
    });
    ws.on('message', delayed(lag, (data: Buffer) => {
      const message = readMessage(data.toString());
      // Its seat may have gone to a newer connection of the same page.
      if (!message || ws.readyState !== ws.OPEN || (seat !== null && seats.get(seat) !== ws)) return;
      if (message.type !== 'join') {
        if (seat === null) return;
        if (message.type === 'controls') room.controls(seat, message);
        if (message.type === 'pause') room.pause(seat);
        if (message.type === 'resume') room.resume();
        if (message.type === 'rematch') room.rematch(seat, message.choices);
        return;
      }
      if (seat !== null) return;
      if (message.build !== build) { say({ type: 'refused', why: 'outdated' }); return; }
      seat = room.join(message.id, message.choices);
      if (seat === null) { say({ type: 'refused', why: 'full' }); return; }
      const before = seats.get(seat);
      seats.set(seat, ws);
      before?.close();
      say({ type: 'joined', seat, addresses: network });
    }));
  }

  let last = performance.now();
  const clock = setInterval(() => {
    const now = performance.now();
    const update = room.advance((now - last) / 1000);
    last = now;
    if (!update || !seats.size) return;
    const text = JSON.stringify(update);
    for (const ws of seats.values()) writers.get(ws)!(text);
  }, TICK);

  let pinged = 0;
  const pings = setInterval(() => {
    pinged = performance.now();
    for (const ws of sockets.clients) {
      const n = missed.get(ws)!;
      if (n >= MISSED) { ws.terminate(); continue; }
      missed.set(ws, n + 1);
      ws.ping();
    }
  }, PING);

  return {
    port: Number(new URL(local).port), local, network,
    async close() {
      clearInterval(clock);
      clearInterval(pings);
      for (const ws of sockets.clients) ws.terminate();
      await files.close();
    },
  };
}
