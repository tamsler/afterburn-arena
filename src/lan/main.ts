import { join } from 'node:path';
import { BUILD } from '../version';
import { startHost } from './host';

/** Runs on the computer of the player who hosts: `pnpm host`. */

// Only for tests: a port, and the least and the most milliseconds by which messages are held back.
const { LAN_PORT, LAN_LAG } = process.env;
const [least, most = least] = (LAN_LAG ?? '').split('-').map(Number);

const host = await startHost({
  page: join(import.meta.dirname, '../page'),
  build: BUILD,
  port: LAN_PORT ? Number(LAN_PORT) : undefined,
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
