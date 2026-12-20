import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm, copyFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { repo, market, plugin, runtimeFiles, runtimePath } from '../scripts/plugin-files.mjs';
import { loadKnowledge, knowledgeFiles } from '../scripts/knowledge.mjs';
import { clientFor } from '../plugins/dwguard-gpt-hmos/tests/support.mjs';

const json = async path => JSON.parse(await readFile(path,'utf8'));

test('root marketplace resolves the GPT workspace and preserves host identities',async()=>{
  const catalog = await json(join(repo,market));
  assert.equal(catalog.name,'dwguard');
  const entry = catalog.plugins.find(p=>p.name==='dwguard-gpt-hmos');
  assert.deepEqual(entry.source,{source:'local',path:'./'+plugin});
  const manifest = await json(join(repo,entry.source.path,'plugin.json'));
  assert.equal(manifest.name,entry.name);
  assert.equal(manifest.version,(await json(join(repo,plugin,'package.json'))).version);
  for (const name of ['dwguard-dsh-hmos','dwguard-gpt-hmos']) {
    assert.equal(await realpath(join(repo,'node_modules',name)), await realpath(join(repo,'plugins',name)));
  }
});

test('core and DSH package data match the validated root library',async()=>{
  await loadKnowledge();
  for (const name of knowledgeFiles) {
    const original = await readFile(join(repo,'knowledge',name));
    for (const dir of ['packages/core','plugins/dwguard-dsh-hmos']) {
      assert.ok(original.equals(await readFile(join(repo,dir,'knowledge',name))),dir+' '+name);
    }
  }
});

test('self-contained marketplace runtime can read SOPs without a build or JSON copies',async t=>{
  const tmp=await mkdtemp(join(tmpdir(),'dwguard-layout-'));
  t.after(()=>rm(tmp,{recursive:true,force:true,maxRetries:3}));
  for (const file of runtimeFiles.filter(f=>!f.startsWith('knowledge/'))) {
    const target=join(tmp,plugin,file);
    await mkdir(dirname(target),{recursive:true});
    await copyFile(runtimePath(file),target);
  }
  const root=join(tmp,'Demo');
  await mkdir(root);
  const m=await clientFor(root,null,join(tmp,plugin,'dist/server.mjs'));
  try {
    const {sops}=await loadKnowledge();
    for (const sop of sops) {
      const result=await m.ok('knowledge',{action:'sop',sopId:sop.id});
      assert.ok(result.detail.includes(sop.title),sop.id);
    }
  } finally {await m.close();}
});

test('private binding copies only runtime files and leaves repository config intact',async t=>{
  const tmp=await mkdtemp(join(tmpdir(),'dwguard-local-'));
  t.after(()=>rm(tmp,{recursive:true,force:true,maxRetries:3}));
  const files=[market,'scripts/configure.mjs','scripts/plugin-files.mjs','scripts/knowledge.mjs',
    ...runtimeFiles.map(f=>f.startsWith('knowledge/')?f:join(plugin,f)),join(plugin,'package.json')];
  for(const file of files){
    await mkdir(dirname(join(tmp,file)),{recursive:true});
    await copyFile(join(repo,file),join(tmp,file));
  }
  const project=join(tmp,'example project');
  await mkdir(project);
  execFileSync(process.execPath,[join(tmp,'scripts/configure.mjs'),project]);
  const bound=join(tmp,'.scratch/local',plugin);
  assert.equal((await json(join(bound,'mcp.json'))).mcpServers['dwguard-hmos'].args.at(-1),await realpath(project));
  assert.equal((await json(join(tmp,plugin,'mcp.json'))).mcpServers['dwguard-hmos'].args.length,1);
  await assert.rejects(readFile(join(bound,'package.json')), {code:'ENOENT'});
  for(const file of knowledgeFiles) {
    assert.ok((await readFile(join(bound,'knowledge',file))).equals(await readFile(join(repo,'knowledge',file))));
  }
});
