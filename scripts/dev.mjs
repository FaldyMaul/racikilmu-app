// Starts the RacikIlmu server (port 5180) and the Vite app (port 5178) together.
// Both are started with node directly (no shell), and the ports are checked first, so a second copy
// of the app gives one clear message instead of a crash and a web app on a surprise port.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import { dirname, join } from 'node:path';

const API = Number(process.env.RACIKILMU_PORT ?? 5180);
const WEB = Number(process.env.RACIKILMU_WEB_PORT ?? 5178);

const inUse = (port) => new Promise((ok) => {
  const s = net.connect({ port, host: '127.0.0.1' });
  s.once('connect', () => { s.destroy(); ok(true); });
  s.once('error', () => ok(false));
});

const busy = [];
if (await inUse(API)) busy.push(`${API} (server)`);
if (await inUse(WEB)) busy.push(`${WEB} (web app)`);
if (busy.length) {
  console.error(`\nRacikIlmu cannot start: port ${busy.join(' and ')} is already in use.`);
  console.error('RacikIlmu is probably already running in another terminal or window.');
  console.error(`- If it is: just open http://localhost:${WEB}`);
  console.error('- To restart it: close the other window (or stop it with Ctrl+C there), then run "npm run dev" again.');
  console.error('- To run a second copy: set RACIKILMU_PORT and RACIKILMU_WEB_PORT to free ports first.\n');
  process.exit(1);
}

const require = createRequire(import.meta.url);
const viteBin = join(dirname(require.resolve('vite/package.json')), 'bin', 'vite.js');
const opts = { stdio: 'inherit' };
const server = spawn(process.execPath, ['--watch-path=server', '--watch-path=shared', 'server/index.ts'], opts);
const web = spawn(process.execPath, [viteBin, '--port', String(WEB), '--strictPort'], opts);
const stop = () => { server.kill(); web.kill(); process.exit(0); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);
server.on('exit', (c) => { if (c) console.error(`server stopped (${c})`); });
web.on('exit', stop);
