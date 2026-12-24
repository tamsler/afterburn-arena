import { join } from 'node:path';
import { BUILD } from '../version';
import { startHost } from './host';

/** Runs on the computer of the player who hosts: `pnpm host`. */

// Only for tests: a port, the least and the most milliseconds by which messages are held back, and a match that is always the same.
const { LAN_PORT, LAN_LAG, LAN_SEED, LAN_SECONDS } = process.env;
const number = (text?: string) => (text ? Number(text) : undefined);
const [least, most = least] = (LAN_LAG ?? '').split('-').map(Number);

const host = await startHost({
  page: join(import.meta.dirname, '../page'),
  build: BUILD,
  port: number(LAN_PORT),
  seed: number(LAN_SEED),
  seconds: number(LAN_SECONDS),
  left(seat, trips) {
    if (trips.length < 5) return;
    trips.sort((a, b) => a - b);
    const [usual, slow, slowest] = [0.5, 0.95, 1].map((share) => Math.round(trips[Math.floor(share * (trips.length - 1))]));
    console.log(`  ${seat ? 'Orange' : 'Blue'} left. Messages there and back: usually ${usual} ms, 1 in 20 more than ${slow} ms, at most ${slowest} ms.`);
  },
  lag: most ? () => least + Math.random() * (most - least) : undefined,
});

const list = (urls: string[]) => urls.map((url) => `    ${url}`).join('\n');
console.log(`
  Afterburn Arena for two players

  On this computer, open:
${list([host.local])}

  On the other computer, in the same network, open:
${host.network.length ? list(host.network) : '    (this computer is not connected to a network)'}

  In the game, both choose "Two players". The first one to do so plays Blue.
  If the other computer cannot open the page, allow incoming connections for Node.js in the firewall of this one.
  Press Ctrl+C to stop.
`);
