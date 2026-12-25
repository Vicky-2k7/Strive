// Start the local API (127.0.0.1:8787) and the Vite dev server (127.0.0.1:5173) together.
// The web app calls /api, and Vite forwards those calls to the API. Running both avoids
// "500" proxy errors when the API is not running.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const bun = process.env.FREEBUFF_BUN || 'bun';
const dbFile = process.env.STRIVE_DB || './.dev-strive.db';
const viteBin = 'node_modules/vite/bin/vite.js';
if (!existsSync(viteBin)) {
  console.error('Vite is not installed. Run npm install first.');
  process.exit(1);
}

const children = [];
let stopping = false;
function stopAll(code) {
  if (stopping) return;
  stopping = true;
  for (const c of children) { try { c.kill(); } catch { /* already stopped */ } }
  process.exit(code);
}

function start(label, cmd, args) {
  const child = spawn(cmd, args, { stdio: 'inherit', windowsHide: true });
  children.push(child);
  child.on('error', (err) => { console.error(`[${label}] could not start: ${err.message}`); stopAll(1); });
  child.on('exit', (code) => {
    if (!stopping) { console.error(`[${label}] stopped (exit ${code ?? 0}).`); stopAll(code ?? 1); }
  });
  return child;
}

start('api', bun, ['scripts/dev-api.mjs', '8787', dbFile]);
start('web', process.execPath, [viteBin, '--host', '127.0.0.1', '--port', '5173', '--strictPort']);

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
process.on('exit', () => { for (const c of children) { try { c.kill(); } catch { /* ignore */ } } });
