import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, realpath, unlink } from 'node:fs/promises';
import { join,parse } from 'node:path';
import { pathToFileURL } from 'node:url';
import { directoryWorkspace, selectWorkspace } from '../src/workspace.mjs';
import { temp } from './support.mjs';

test('directory binding is local, explicit and subordinate to client roots', async t=>{
  const home=await temp(t), target=await temp(t), other=await temp(t);
  const folder=join(home,'.dwguard-hmos'), file=join(folder,'workspace.txt');
  const fallback=()=>directoryWorkspace(home);
  const mock=(...uris)=>({getClientCapabilities:()=>({roots:{}}),listRoots:async()=>({roots:uris.map(uri=>({uri}))})});
  const local=pathToFileURL(other).href;
  await assert.rejects(selectWorkspace(mock(),undefined,fallback));
  await mkdir(folder);
  for(const invalid of ['','relative',home,parse(home).root,target+'\n'+other,'//server/share','file:///not-a-path']){
    await writeFile(file,invalid);
    await assert.rejects(selectWorkspace(mock(),undefined,fallback));
  }
  await writeFile(file,'\ufeff'+target+'\r\n');
  assert.equal(await selectWorkspace(mock(),undefined,fallback),await realpath(target));
  assert.equal(await selectWorkspace(mock(local),undefined,fallback),await realpath(other));
  await assert.rejects(selectWorkspace(mock(local,local),undefined,fallback));
  await assert.rejects(selectWorkspace(mock('https://invalid.example/'),undefined,fallback));
  await unlink(file);
  await assert.rejects(selectWorkspace(mock(),undefined,fallback));
});
