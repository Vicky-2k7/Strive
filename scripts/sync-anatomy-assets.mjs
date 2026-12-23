import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const packageRoot = dirname(require.resolve('open-anatomy-3d/package.json'));
const source = join(packageRoot, 'models');
const output = resolve('public/assets/anatomy');
mkdirSync(output, { recursive: true });

for (const [from, to] of [
  ['anatomy-male.glb', 'male.glb'],
  ['anatomy-female.glb', 'female.glb'],
]) copyFileSync(join(source, from), join(output, to));

for (const file of ['catalog.json', 'ATTRIBUTION.md', 'LICENSE-MODELS.md']) {
  copyFileSync(join(packageRoot, file), join(output, file));
}

console.log('Copied the male and female CC BY 4.0 model assets and attribution files.');
