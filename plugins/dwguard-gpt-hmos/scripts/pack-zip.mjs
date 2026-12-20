import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { checkMcp, root, repo, scratch, runtimeFiles, runtimePath, market } from './runtime.mjs';

const directory = process.argv.includes('--directory');
const {name, version} = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const prefix = directory ? '' : 'plugins/' + name + '/';
const folder = directory
  ? (await readFile(join(scratch, 'directory/latest.txt'), 'utf8')).trim()
  : root;
await checkMcp(folder);
const files = {};
for (const file of runtimeFiles) files[prefix + file] = await readFile(directory ? join(folder, file) : runtimePath(file));
if (!directory) {
  for (const file of [market, 'Install.ps1', 'Open-DwGuard.url', 'scripts/configure.mjs',
    'scripts/check-desktop.mjs', 'scripts/plugin-files.mjs']) {
    files[file] = await readFile(join(repo, file));
  }
  for (const file of ['LICENSE', 'README.md',
    'docs/desktop.png', 'docs/tools.png', 'docs/panel.png', 'docs/npm.md', 'docs/privacy.md', 'docs/terms.md']) {
    files[file] = await readFile(join(root, file));
    if (file === 'docs/terms.md') {
      files[file] = Buffer.from(files[file].toString('utf8').replace('../THIRD-PARTY.txt', '../plugins/' + name + '/THIRD-PARTY.txt'));
    }
  }
}
const dest = join(scratch, 'zip');
await mkdir(dest, {recursive:true});
const path = join(dest, name + '-' + version + (directory ? '-openai' : '') + '.zip');
await writeFile(path, zipSync(files, {mtime:new Date(2000,0,1)}));
console.log('Created', path);
