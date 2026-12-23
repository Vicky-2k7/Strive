import { spawnSync } from 'node:child_process';

const binary = process.env.FREEBUFF_BUN || 'bun';
const result = spawnSync(binary, process.argv.slice(2), { stdio: 'inherit', windowsHide: true });
if (result.error) {
  console.error(`Could not run Bun at ${binary}. Install Bun or set FREEBUFF_BUN to its executable path.`);
  process.exit(1);
}
process.exit(result.status ?? 1);
