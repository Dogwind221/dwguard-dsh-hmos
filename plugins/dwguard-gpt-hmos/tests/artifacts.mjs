// Smoke test the shipped archives in fresh directories, outside the workspace.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { unzipSync } from 'fflate';
import { checkMcp, root, scratch, runtimeFiles, runtimePath } from '../scripts/runtime.mjs';
import { clientFor } from './support.mjs';

const json = async file => JSON.parse(await readFile(file, 'utf8'));
const {name,version} = await json(join(root,'package.json'));
const prefix = name + '-' + version;
const tmp = await mkdtemp(join(tmpdir(), 'dwguard-artifacts-'));
const plugin = 'plugins/' + name;
const dirSource = (await readFile(join(scratch,'directory/latest.txt'),'utf8')).trim();
async function check(folder, source, directory, entry = join(folder,'dist/server.mjs')) {
  await checkMcp(folder);
  for (const f of runtimeFiles) {
    const actual = await readFile(join(folder, f));
    assert.ok(actual.equals(await readFile(directory ? join(source,f) : runtimePath(f))), 'Mismatched ' + f);
  }
  const manifest = await json(join(folder, 'plugin.json'));
  assert.equal(manifest.version, version);
  assert.equal(manifest.name, name);
  const review = manifest.extensions['com.openai'].review;
  if (directory) {
    assert.equal(review.test_cases.positive.length, 5);
    assert.equal(review.test_cases.negative.length, 3);
  } else assert.equal(review, undefined);
  const project = await mkdtemp(join(tmp, 'workspace-'));
  const m = await clientFor(project, null, entry);
  try {
    const {tools} = await m.client.listTools();
    assert.equal(tools.length, directory ? 129 : 18);
    assert.equal((await m.board()).phase,'intake');
    await m.ok('status',{});
    if (!directory) assert.match((await m.ok('knowledge',{action:'sops'})).summary,/SOP/);
  } finally { await m.close(); }
}
try {
  for (const directory of [false,true]) {
    const file = prefix + (directory ? '-openai' : '') + '.zip';
    const files = unzipSync(await readFile(join(scratch,'zip',file)));
    const out = join(tmp,file+'-extracted');
    if (directory) assert.deepEqual(Object.keys(files).sort(), [...runtimeFiles].sort());
    else assert.ok(files['.agents/plugins/marketplace.json'] && files['Install.ps1']);
    for (const [path,data] of Object.entries(files)) {
      assert.ok(!/[:\\]|(^|\/)\.\.(\/|$)|^\//.test(path));
      const target = join(out,path);
      await mkdir(dirname(target),{recursive:true});
      await writeFile(target,data);
    }
    await check(directory ? out : join(out,plugin),directory ? dirSource : root,directory);
    if (!directory) {
      const terms = await readFile(join(out,'docs/terms.md'),'utf8');
      assert.ok(terms.includes('../' + plugin + '/THIRD-PARTY.txt'));
      const project = await mkdtemp(join(tmp, 'bound project '));
      execFileSync(process.execPath,[join(out,'scripts/configure.mjs'),project],{cwd:out});
      const local = join(out,'.scratch/local');
      const market = await json(join(local,'.agents/plugins/marketplace.json'));
      assert.equal(market.name,'dwguard-local');
      assert.equal(market.plugins[0].source.path,'./'+plugin);
      const bound = join(local,plugin);
      const mcp = await json(join(bound,'mcp.json'));
      const [entry, ...flags] = mcp.mcpServers['dwguard-hmos'].args;
      assert.deepEqual(flags,['--workspace', await realpath(project)]);
      await checkMcp(join(out,plugin));
      const m = await clientFor(null,null,entry.replace('${PLUGIN_ROOT}',bound),flags);
      try { assert.equal((await m.board()).name,basename(project)); } finally { await m.close(); }
    }
    console.log(file, 'OK');
  }
  const tgz = join(scratch,'npm',prefix+'.tgz');
  const cwd = join(tmp,'npm');
  await mkdir(cwd);
  await writeFile(join(cwd,'package.json'),'{"private":true}');
  execFileSync(process.execPath,[process.env.npm_execpath,'install','--offline','--no-audit','--no-fund',
    '--ignore-scripts','--workspaces=false','--no-save',tgz],{cwd,stdio:'inherit'});
  const pkg = join(cwd,'node_modules',name);
  const meta = await json(join(pkg,'package.json'));
  assert.equal(meta.dependencies,undefined);
  assert.ok((await readFile(join(pkg,'README.md'),'utf8')).includes(name+'@'+version));
  const bin = join(pkg,meta.bin[name]);
  assert.equal(execFileSync(process.execPath,[bin,'--version'],{encoding:'utf8'}).trim(),version);
  await check(join(pkg,plugin),root,false,bin);
  console.log(prefix+'.tgz', 'OK');
} finally {
  await rm(tmp,{recursive:true,force:true,maxRetries:3});
}
