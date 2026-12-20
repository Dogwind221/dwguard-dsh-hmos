// Build an independent, dependency-free npm artifact from the desktop runtime.
import { mkdir, mkdtemp, readFile, copyFile, writeFile, chmod } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';

import { checkMcp, runtimeFiles, runtimePath, root, scratch } from './runtime.mjs';
const dir = join(scratch,'npm');
await mkdir(dir,{recursive:true});
const stage = await mkdtemp(join(dir,'plugin-'));
const {name,version,description,repository,license,engines} = JSON.parse(await readFile(join(root,'package.json'),'utf8'));
const plugin = 'plugins/' + name;
await checkMcp(root);
const bin = 'bin/' + name + '.mjs';
const manifest = JSON.parse(await readFile(join(root,'plugin.json'),'utf8'));
if (manifest.version !== version || manifest.name !== name) throw Error('Runtime version mismatch');
for (const path of ['LICENSE', bin, ...runtimeFiles.map(f=>plugin+'/'+f)]) {
  await mkdir(dirname(join(stage,path)),{recursive:true});
  const input = path.startsWith(plugin + '/') ? runtimePath(path.slice(plugin.length + 1)) : join(root,path);
  await copyFile(input,join(stage,path));
}
await chmod(join(stage,bin),0o755);
const guide = await readFile(join(root, 'docs/npm.md'), 'utf8');
await writeFile(join(stage, 'README.md'), guide.replace(/dwguard-gpt-hmos@\d+\.\d+\.\d+/g, name + '@' + version));
const url = repository.url.replace(/^git\+/, '').replace(/\.git$/, '');
await writeFile(join(stage,'package.json'),JSON.stringify({
  name, version, description, author: 'Dogwind221', license, repository, homepage: url+'#readme',
  bugs: {url:url+'/issues'}, engines, type:'module', bin:{[name]:bin},
  keywords:['mcp','harmonyos','arkts','deveco','codex','dwguard'],
  publishConfig:{access:'public', registry:'https://registry.npmjs.org/'}
},null,2)+'\n');
if (!process.env.npm_execpath) throw Error('Run npm run pack:npm');
execFileSync(process.execPath,[process.env.npm_execpath,'pack','--workspaces=false','--ignore-scripts','--pack-destination',dir],{cwd:stage,stdio:'inherit'});
