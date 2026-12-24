import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { ORIGINAL } from '../src/looks';
import { allowed, startHost, type Host } from '../src/lan/host';
import { PATH, type ToPage, type Update } from '../src/lan/messages';

/** Over real sockets, so these take real time. */
let host: Host;
let page: string;
beforeAll(async () => {
  page = mkdtempSync(join(tmpdir(), 'lan-'));
  writeFileSync(join(page, 'index.html'), '<title>The game</title>');
  host = await startHost({ page, build: 'b1', port: 4280 });
});
afterAll(async () => { await host.close(); rmSync(page, { recursive: true }); });

const address = (h = host) => `127.0.0.1:${h.port}`;

class Page {
  readonly got: ToPage[] = [];
  readonly socket: WebSocket;
  constructor(id: string, build = 'b1', at = address(), autoPong = true) {
    this.socket = new WebSocket(`ws://${at}${PATH}`, { origin: `http://${at}`, autoPong });
    this.socket.on('message', (d) => this.got.push(JSON.parse(String(d))));
    this.socket.on('open', () => this.socket.send(JSON.stringify({
      type: 'join', build, id: `${id}-page`, choices: { look: ORIGINAL, minutes: 5, size: 'standard' },
    })));
  }
  get updates(): Update[] { return this.got.filter((m) => m.type === 'update'); }
  async until<T>(find: () => T | undefined): Promise<T> {
    for (let i = 0; i < 800; i++) {
      const found = find();
      if (found) return found;
      await new Promise((r) => { setTimeout(r, 10); });
    }
    throw new Error(`Never came. Last: ${JSON.stringify(this.got.at(-1))?.slice(0, 200)}`);
  }
  answer = (type: ToPage['type']) => this.until(() => this.got.find((m) => m.type === type));
}

it('gives two pages the same match at 120 steps per second, and refuses a third', async () => {
  const blue = new Page('blue');
  expect(await blue.answer('joined')).toMatchObject({ seat: 0, addresses: host.network });
  const orange = new Page('orange');
  expect(await orange.answer('joined')).toMatchObject({ seat: 1 });
  expect(await new Page('third').answer('refused')).toMatchObject({ why: 'full' });
  expect(await new Page('old', 'b0').answer('refused')).toMatchObject({ why: 'outdated' });

  await blue.until(() => blue.updates.at(-1)?.match);
  const from = { step: blue.updates.at(-1)!.step, at: performance.now() };
  orange.socket.send('{"type":');
  await new Promise((r) => { setTimeout(r, 3000); });
  const to = { step: blue.updates.at(-1)!.step, at: performance.now() };
  expect((to.step - from.step) / ((to.at - from.at) / 1000)).toBeGreaterThan(114);
  expect((to.step - from.step) / ((to.at - from.at) / 1000)).toBeLessThan(126);
  const last = orange.updates.at(-2)!;
  expect(blue.updates.find((u) => u.step === last.step)).toEqual(last);

  // A page whose connection broke comes back before the server has noticed.
  const again = new Page('orange');
  expect(await again.answer('joined')).toMatchObject({ seat: 1 });
  await orange.until(() => orange.socket.readyState === WebSocket.CLOSED);
  const { step } = blue.updates.at(-1)!;
  await blue.until(() => blue.updates.at(-1)!.step > step + 20);

  // More than any page of the game would send ends that connection only.
  again.socket.send('x'.repeat(5000));
  await blue.until(() => !blue.updates.at(-1)!.here[1]);
  blue.socket.close();
});

it('only lets in pages that came from itself', async () => {
  const status = (origin: string | undefined, path: string = PATH) => new Promise((done) => {
    const ws = new WebSocket(`ws://${address()}${path}`, { origin });
    ws.on('open', () => { ws.close(); done('open'); });
    ws.on('unexpected-response', (_, r) => done(r.statusCode));
    ws.on('error', () => done('error'));
  });
  expect(await status(`http://${address()}`)).toBe('open');
  expect(await status('https://example.com')).toBe(403);
  expect(await status(undefined)).toBe(403);
  expect(await status(`http://${address()}`, '/other')).toBe(403);
  // A name that somebody else has pointed at this computer.
  expect(allowed({ headers: { origin: 'http://evil.example:4180', host: 'evil.example:4180' } })).toBe(false);
  expect(allowed({ headers: { origin: 'http://localhost:4180', host: 'localhost:4180' } })).toBe(true);
  expect(allowed({ headers: { origin: 'http://[fe80::1]:4180', host: '[fe80::1]:4180' } })).toBe(true);
});

it('goes on when a connection it refuses is gone already', async () => {
  for (let i = 0; i < 20; i++) await new Promise<void>((done) => {
    const socket = connect(host.port, '127.0.0.1', () => {
      socket.write('GET /other HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n', () => { socket.resetAndDestroy(); });
    });
    socket.on('error', () => {});
    socket.on('close', () => { done(); });
  });
  await new Promise((r) => { setTimeout(r, 100); });
  expect((await fetch(`http://${address()}/`)).status).toBe(200);
});

it('serves the game, and uses another port when the usual one is taken', async () => {
  const second = await startHost({ page, build: 'b1', port: host.port });
  try {
    expect(second.port).not.toBe(host.port);
    for (const url of [second.local, ...second.network]) expect(new URL(url).port).toBe(String(second.port));
    expect(await (await fetch(`http://${address(second)}/`)).text()).toContain('The game');
  } finally { await second.close(); }
});

it('frees the seat of a connection that no longer answers within 5 seconds, but not that of a page that only listens', async () => {
  const own = await startHost({ page, build: 'b1', port: 4290 });
  try {
    const quiet = new Page('quiet', 'b1', address(own));
    await quiet.answer('joined');
    // Answers nothing, like a computer that has disappeared.
    const gone = new Page('gone', 'b1', address(own), false);
    await gone.answer('joined');
    const start = performance.now();
    await quiet.until(() => quiet.updates.at(-1)!.here[1] || undefined);
    await quiet.until(() => !quiet.updates.at(-1)!.here[1] || undefined);
    const took = performance.now() - start;
    expect(took).toBeGreaterThan(3000);
    // Five seconds at most, and some room for a busy computer.
    expect(took).toBeLessThan(6000);
    expect(quiet.updates.at(-1)).toMatchObject({ here: [true, false], rate: 0 });
    expect(quiet.updates.at(-1)!.match).not.toBeNull();
    expect(quiet.socket.readyState).toBe(WebSocket.OPEN);
  } finally { await own.close(); }
});
