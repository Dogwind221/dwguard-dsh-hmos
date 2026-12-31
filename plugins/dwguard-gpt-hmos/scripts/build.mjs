import { loadKnowledge, knowledgeFiles } from '../../../scripts/knowledge.mjs';
import { verifyCore, scratch, repo } from './runtime.mjs';
import { build } from 'esbuild';
import { mkdir, readFile, writeFile, copyFile, mkdtemp } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
await verifyCore();
const directory = process.argv.includes('--directory');
const source = '.';
const library = await loadKnowledge();
if (directory) await mkdir(join(scratch,'directory'),{recursive:true});
const plugin = directory ? await mkdtemp(join(scratch,'directory/package-')) : source;
if (directory) {
  for (const path of ['assets/mark.svg','mcp.json']) {
    await mkdir(dirname(join(plugin,path)),{recursive:true});
    await copyFile(join(source,path),join(plugin,path));
  }
  await mkdir(join(plugin,'skills/dwguard-hmos'),{recursive:true});
  await copyFile('directory/SKILL.md',join(plugin,'skills/dwguard-hmos/SKILL.md'));
  const {metadata} = await import('./directory-metadata.mjs');
  const manifest = metadata(JSON.parse(await readFile(source+'/plugin.json','utf8')));
  await writeFile(plugin+'/plugin.json', JSON.stringify(manifest,null,2)+'\n');
}
await mkdir(plugin + '/dist', { recursive: true });
if (directory) await mkdir(plugin + '/knowledge', { recursive: true });
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const manifest = JSON.parse(await readFile(plugin + '/plugin.json', 'utf8'));
if (manifest.version !== pkg.version || manifest.name !== pkg.name) throw Error('Plugin metadata mismatch');
const common = { bundle: true, minify: true, legalComments: 'eof', metafile: true, charset: 'utf8' };
const server = await build({ ...common, entryPoints: ['src/server.mjs'], platform: 'node', format: 'esm',
  define:{'import.meta.dwguardDirectory':String(directory), 'import.meta.dwguardKnowledge': JSON.stringify(library)},
  target: 'node20', outfile: plugin + '/dist/server.mjs',
  banner: { js: "import {createRequire as __createRequire} from 'node:module';const require=__createRequire(import.meta.url);" }
});
const app = await build({ ...common, entryPoints: ['ui/app.mjs'], platform: 'browser', format: 'iife',
  define:{'import.meta.dwguardDirectory':String(directory), 'import.meta.dwguardVersion':JSON.stringify(pkg.version)},
  target: 'es2022', write: false });
const css = await readFile('ui/style.css','utf8');
const body = await readFile('ui/index.html','utf8');
const js = app.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
await writeFile(plugin + '/dist/workbench.html', body.replace('/* STYLE */', () => css).replace('/* APP */', () => js));
if (directory) for (const file of knowledgeFiles) {
  await copyFile(join(repo, 'knowledge', file), plugin + '/knowledge/' + file);
}
if (directory) await copyFile('LICENSE', plugin + '/LICENSE');
const licenses = new Map();
for (const file of Object.keys({ ...server.metafile.inputs, ...app.metafile.inputs })) {
  const match = file.match(/^(.*?node_modules\/(?:@[^/]+\/)?[^/]+)\//);
  if (!match || licenses.has(match[1])) continue;
  const folder = match[1];
  const meta = JSON.parse(await readFile(join(folder,'package.json'),'utf8'));
  if (meta.name === 'dwguard-hmos-core') continue; // Always included below, also for linked development builds.
  let license;
  for (const name of ['LICENSE','LICENSE.md','LICENSE.txt','License','license','license.md','LICENSE-MIT','LICENSE.MIT']) {
    try { license = await readFile(join(folder,name),'utf8'); break; } catch {}
  }
  if (!license) console.warn('Check license for', meta.name);
  licenses.set(folder, meta.name + '@' + meta.version + ' · ' + meta.license + '\n' + (license ?? ''));
}
const core = dirname(dirname(fileURLToPath(import.meta.resolve('dwguard-hmos-core'))));
const localLicenses = await Promise.all([
  ['dwguard-hmos-mcp','mcp-server'], ['dwguard-hmos-core','core'], ['dwguard-hmos-deveco','deveco']
].map(async ([name,dir]) => name + '\n' + await readFile(resolve(core,'..',dir,'LICENSE'),'utf8')));
await writeFile(plugin + '/THIRD-PARTY.txt', [...localLicenses, ...[...licenses.values()].sort()].join('\n\n'));
console.log((directory ? 'Directory' : 'Desktop') + ' bundle ready · ' + pkg.version);
if (directory) await writeFile(join(scratch,'directory/latest.txt'), resolve(plugin));
