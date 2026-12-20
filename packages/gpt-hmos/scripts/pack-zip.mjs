import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { checkMcp, root, runtimeFiles } from './runtime.mjs';

const directory = process.argv.includes('--directory');
const {name, version} = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const prefix = directory ? '' : 'plugins/' + name + '/';
const folder = directory
  ? (await readFile(join(root, '.scratch/directory/latest.txt'), 'utf8')).trim()
  : join(root, prefix);
await checkMcp(folder);
const files = {};
for (const file of runtimeFiles) files[prefix + file] = await readFile(join(folder, file));
if (!directory) {
  for (const file of ['.agents/plugins/marketplace.json', 'Install.ps1', 'Open-DwGuard.url',
    'scripts/configure.mjs', 'scripts/check-desktop.mjs', 'LICENSE', 'README.md',
    'docs/desktop.png', 'docs/tools.png', 'docs/panel.png', 'docs/npm.md', 'docs/privacy.md', 'docs/terms.md']) {
    files[file] = await readFile(join(root, file));
  }
}
const dest = join(root, '.scratch', 'zip');
await mkdir(dest, {recursive:true});
const path = join(dest, name + '-' + version + (directory ? '-openai' : '') + '.zip');
await writeFile(path, zipSync(files, {mtime:new Date(2000,0,1)}));
console.log('Created', path);
