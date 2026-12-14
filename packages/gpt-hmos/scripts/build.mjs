import { build } from 'esbuild';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const plugin = 'plugins/dwguard-gpt-hmos';
await mkdir(plugin + '/dist', { recursive: true });
await mkdir(plugin + '/knowledge', { recursive: true });
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const manifest = JSON.parse(await readFile(plugin + '/plugin.json', 'utf8'));
if (manifest.version !== pkg.version || manifest.name !== pkg.name) throw Error('Plugin metadata mismatch');
const common = { bundle: true, minify: true, legalComments: 'eof', metafile: true, charset: 'utf8' };
const server = await build({ ...common, entryPoints: ['src/server.mjs'], platform: 'node', format: 'esm',
  target: 'node20', outfile: plugin + '/dist/server.mjs',
  banner: { js: "import {createRequire as __createRequire} from 'node:module';const require=__createRequire(import.meta.url);" }
});
const app = await build({ ...common, entryPoints: ['ui/app.mjs'], platform: 'browser', format: 'iife',
  target: 'es2022', write: false });
const css = await readFile('ui/style.css','utf8');
const body = await readFile('ui/index.html','utf8');
const js = app.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
await writeFile(plugin + '/dist/workbench.html', body.replace('/* STYLE */', () => css).replace('/* APP */', () => js));
for (const file of ['engineering.json','sops.json']) {
  await copyFile(new URL(import.meta.resolve('@dwguard/hmos-core/knowledge/' + file)), plugin + '/knowledge/' + file);
}
await copyFile('LICENSE', plugin + '/LICENSE');
const licenses = new Map();
for (const file of Object.keys({ ...server.metafile.inputs, ...app.metafile.inputs })) {
  const match = file.match(/^(.*?node_modules\/(?:@[^/]+\/)?[^/]+)\//);
  if (!match || licenses.has(match[1])) continue;
  const folder = match[1];
  const meta = JSON.parse(await readFile(join(folder,'package.json'),'utf8'));
  let license;
  for (const name of ['LICENSE','LICENSE.md','LICENSE.txt','License','license','license.md','LICENSE-MIT','LICENSE.MIT']) {
    try { license = await readFile(join(folder,name),'utf8'); break; } catch {}
  }
  if (!license) console.warn('Check license for', meta.name);
  licenses.set(folder, meta.name + '@' + meta.version + ' · ' + meta.license + '\n' + (license ?? ''));
}
const core = dirname(dirname(fileURLToPath(import.meta.resolve('@dwguard/hmos-core'))));
const coreLicense = await readFile(resolve(core, 'LICENSE'), 'utf8');
await writeFile(plugin + '/THIRD-PARTY.txt', ['@dwguard/hmos-core\n' + coreLicense, ...[...licenses.values()].sort()].join('\n\n'));
console.log('Desktop bundle ready · ' + pkg.version);
