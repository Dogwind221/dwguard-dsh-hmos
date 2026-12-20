import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import * as core from '../lib/index.js';
import { loadKnowledgeLibrary } from '../lib/sop.js';
import { findRule } from '../lib/rules.js';
import { withFileLock, LockTimeoutError } from '../lib/lockfile.js';

test('all 17 commands instantiate without a host SDK or session',async()=>{
  const options=core.resolveOptions({});
  const factories=Object.entries(core).filter(([name])=>/^create\w+Tool$/.test(name));
  const names=new Set(factories.map(([,create])=>create(options,{workspace:()=>'.'}).name));
  assert.equal(names.size,17);
  assert.equal(options.strictEvidence,true);
  assert.equal(findRule('AGC-RJ-013').id,'DW-AES-07');
  assert.ok(loadKnowledgeLibrary().sops.length>=14);
  for(const file of await readdir('src',{recursive:true})) {
    if(!file.endsWith('.ts')) continue;
    const source=await readFile(join('src',file),'utf8');
    assert.doesNotMatch(source,/(@deepseek-ai\/|@modelcontextprotocol\/|@openai\/|\bPluginContext\b)/);
  }
});
test('plain injected workspace supports status and command idempotency',async t=>{
  const root=await mkdtemp(join(tmpdir(),'dwguard-core-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const host={workspace:()=>root};
  const opts=core.resolveOptions({});
  const exec={signal:new AbortController().signal};
  const status=core.createStatusTool(opts,host);
  assert.match((await status.execute({},exec)).summary,/任务包/);
  assert.equal(await core.readBoard(root,opts,new Date().toISOString()),null);
  const scan=core.withCommandIdempotency(core.createScanTool(opts,host),opts,host);
  const run=()=>scan.execute({commandId:'core-scan'},exec);
  const [a,b]=await Promise.all([run(),run()]);
  assert.deepEqual(a,b);
  assert.equal((await readdir(join(root,'.shared/artifacts'))).filter(n=>/^scan-/.test(n)).length,1);
});
test('a timed-out local waiter never unlocks the owner or blocks later callers', async t=>{
  const root=await mkdtemp(join(tmpdir(),'dwguard-lock-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const path=join(root,'state.lock');
  const order=[];
  let done, entered;
  const ready = new Promise(r=>{entered=r});
  const hold = new Promise(r=>{done=r});
  const first=withFileLock(path,async()=>{order.push(1); entered(); await hold;order.push(2)});
  await ready;
  try {
    const second=withFileLock(path,async()=>order.push('bad'),20);
    const third=withFileLock(path,async()=>order.push(3));
    await assert.rejects(second, LockTimeoutError);
    assert.deepEqual(order,[1]);
    done();
    await Promise.all([first,third]);
    assert.deepEqual(order,[1,2,3]);
  } finally { done(); }
});
