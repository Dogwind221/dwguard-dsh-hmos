// Optional integration tests use a real DSH checkout, never a mock tool registry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { clientFor, temp, pack, review, checks, fixture } from './support.mjs';
const dsh=process.env.DWG_DSH_DIR ?? resolve('../dwguard-dsh-hmos');
const load = path => import(pathToFileURL(resolve(dsh,'lib',path)).href);
for (const [surface,entry] of [['GPT',undefined],['generic MCP',resolve('../../packages/mcp-server/bin/mcp.mjs')]]) {
test('two-way DSH/'+surface+' handoff · identical strict fail and pass outcomes', async t=>{
  process.env.DSH_HOME=await temp(t);
  const options=(await load('config.js')).resolveOptions({deviceMode:'single'});
  const tools={};
  for (const name of ['spec','prereview','dispatch','status','audit','confirm']) {
    const mod=await load('tools/'+name+'.js');
    tools[name]=mod['create'+name[0].toUpperCase()+name.slice(1)+'Tool'](options);
  }
  const reports=[];
  for (const first of ['dsh','gpt']) {
    const cwd=await temp(t);
    const run=(name,args={})=>tools[name].execute(args,{agent:{session:{header:{cwd}}},signal:new AbortController().signal});
    const m=await clientFor(cwd,null,entry); t.after(m.close);
    const gpt=async(name,args={})=>(await m.call(name,args)).structuredContent;
    const [writer,reader]=first==='dsh'?[run,gpt]:[gpt,run];
    assert.equal((await writer('spec',pack)).ok,true);
    assert.match((await reader('status')).summary,/待派发前预审/);
    assert.equal((await reader('prereview',review)).ok,true);
    assert.equal((await writer('dispatch')).ok,true);
    const gates=[];
    const gate=async n=>JSON.parse(await readFile(join(cwd,'.shared/artifacts/audit-'+n+'.json'),'utf8')).gate;
    assert.equal((await reader('audit',{checks:checks.map(({evidenceFiles,...c})=>c)})).ok,false);
    gates.push(await gate(1));
    assert.match((await writer('status')).summary,/返工/);
    await writer('dispatch');await fixture(cwd);
    assert.equal((await reader('audit',{checks})).ok,true);
    gates.push(await gate(2));
    assert.match((await writer('status')).summary,/验收通过/);
    assert.equal((await writer('confirm',{decision:'accept'})).ok,true);
    if (surface === 'GPT') assert.equal((await m.board()).phase,'confirmed');
    else assert.equal((await gpt('status')).ok,true);
    reports.push(gates);
  }
  assert.deepEqual(reports[0],reports[1]);
});
}
