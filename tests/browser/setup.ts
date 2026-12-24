import { execSync } from 'node:child_process';

/** The game with matches between two people, and the server for them. Each test starts one of its own. */
export default function setup(): void { execSync('pnpm host:build', { stdio: 'ignore' }); }
