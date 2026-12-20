import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import Ajv from 'ajv';
import { clientFor, temp, pack, review, checks, fixture } from './support.mjs';

test('installed stdio protocol · all schemas compile · board registered for both surfaces', async t=>{
  const root=await temp(t);
  const {client,call,ok,board,close}=await clientFor(root);t.after(close);
  const {tools}=await client.listTools();
  assert.equal(tools.length,18);
  const ajv=new Ajv({strict:false});
  for(const d of tools){ajv.compile(d.inputSchema); if(d.outputSchema)ajv.compile(d.outputSchema);}
  const entry=tools.find(d=>d.name==='dwguard_board');
  assert.deepEqual(entry._meta['openai/ui'].entrypoints,[{type:'global'},{type:'thread'}]);
  const {resources}=await client.listResources();
  assert.equal(resources[0].uri,entry._meta.ui.resourceUri);
  const {contents}=await client.readResource({uri:resources[0].uri});
  assert.match(contents[0].mimeType,/profile=mcp-app/);
  assert.match(contents[0].text,/DwGuard HMOS/);
  assert.equal((await board()).phase,'intake');
  assert.equal(existsSync(join(root,'.shared')),false);
  const rules=await ok('rules',{action:'get',ruleId:'AGC-RJ-013'});
  assert.match(rules.summary,/DW-AES-07/);
  assert.match((await ok('knowledge',{action:'sops'})).summary,/14/);
  for(const [n,a] of [['spec',{}],['spec',{...pack,criteria:[{id:'x'}]}],['status',{workspaceRoot:'..'}],['scan',{path:'..'}],['code',{}],['status',{commandId:'constructor'}]]) {
    assert.equal((await call(n,a)).isError,true,n);
  }
  assert.equal(existsSync(join(root,'.shared')),false);
});
test('real round · version, idempotency, refused dispatch, evidence, rework, confirmation',async t=>{
  const root=await temp(t);const {call,ok,board,close}=await clientFor(root);t.after(close);
  await Promise.all([1,2].map(()=>ok('spec',{...pack,commandId:'freeze-1'})));
  const spec=JSON.parse(await readFile(join(root,'.shared/tasks/spec.json'),'utf8'));
  assert.equal(spec.specVersion,1);
  assert.equal((await board()).phase,'prereview');
  assert.equal((await call('dispatch')).structuredContent.ok,false);
  await ok('prereview',review);await ok('dispatch');
  assert.equal((await board()).phase,'dispatched');
  await ok('shadow',{autoUiTree:false});
  await ok('audit_dimension',{dimension:'function',passed:2,failed:0});
  assert.equal((await board()).dimensions[0].passed,2);
  const missing=await call('audit',{checks:checks.map(({evidenceFiles,...c})=>c)});
  assert.equal(missing.structuredContent.ok,false);
  assert.equal((await board()).phase,'rework');
  assert.equal((await call('confirm',{decision:'accept'})).structuredContent.ok,false);
  await ok('dispatch');await fixture(root);await ok('audit',{checks});
  const b=await board();assert.equal(b.phase,'accepted'); assert.equal(b.criteria.mustPassed,8);
  assert.equal(b.files.report,true);
  await ok('confirm',{decision:'accept'});assert.equal((await board()).phase,'confirmed');
  await ok('spec',{...pack,title:'到站提醒 · 二次验收'});
  assert.equal((await board()).audit,null);
  assert.equal((await board()).phase,'prereview');
  await ok('scan');
  assert.equal((await call('shadow',{autoUiTree:false})).structuredContent.ok,false);
  await ok('status');
});
test('MCP roots · single allowed, missing and ambiguous never write',async t=>{
  const a=await temp(t),b=await temp(t);
  for (const roots of [undefined,[],[a,b],[a]]) {
    const m=await clientFor(null,roots);
    try {
      if (roots?.length===1) await m.ok('spec',pack);
      else {
        assert.equal((await m.board()).phase,'unbound');
        assert.equal((await m.call('spec',pack)).isError,true);
        assert.equal(existsSync(join(a,'.shared')),false);
      }
    } finally {await m.close();}
  }
  assert.ok(existsSync(join(a,'.shared/tasks/spec.json')));
  assert.ok(!existsSync(join(b,'.shared')));
});
test('a linked protocol or scan root cannot redirect into an unrelated workspace',async t=>{
  const a=await temp(t),b=await temp(t);
  const m=await clientFor(a);t.after(m.close);
  const type=process.platform==='win32'?'junction':'dir';
  await symlink(b,join(a,'link'),type);
  assert.equal((await m.call('scan',{path:'link'})).isError,true);
  await mkdir(join(a,'.shared'));await symlink(b,join(a,'.shared/tasks'),type);
  assert.equal((await m.call('spec',pack)).isError,true);
  assert.ok(!existsSync(join(b,'spec.json')));
});
