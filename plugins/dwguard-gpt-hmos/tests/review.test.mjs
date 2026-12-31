import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pack, review, fixture, checks, temp, clientFor } from './support.mjs';

const scan = {path:'Index.ets',requirement:'点击按钮后更新文字为 Welcome，参数使用 string。'};
const lightEvidence = {file:'Index.ets',line:1,quote:'value: string',expected:'string',actual:'string',source:'static_analysis'};
const light = {lightScan:1,checks:[{criterionId:'L-01',result:'pass',evidence:lightEvidence}]};
const fixed = "function updateLabel(value: string): string { return value; }\n";
async function open(t,root,...flags) {
  const m=await clientFor(root,undefined,undefined,flags);
  t.after(m.close);
  return m;
}
test('light stdio only advertises and accepts two operations, with no full workflow writes',async t=>{
  const root=await temp(t), m=await open(t,root,'--light');
  assert.deepEqual((await m.client.listTools()).tools.map(x=>x.name).sort(),['dwguard_audit','dwguard_scan']);
  assert.equal((await m.call('dispatch')).isError,true);
  assert.equal((await m.call('audit',{checks})).isError,true);
  assert.equal((await m.call('scan',{...scan,mode:'review'})).isError,true);
  await writeFile(join(root,scan.path),fixed);
  const result=await m.ok('scan',scan);
  assert.match(result.summary,/#1/);
  assert.ok(JSON.parse(result.detail).diff.includes('value: string'));
  await m.ok('audit',light);
  assert.match((await m.call('audit',light)).structuredContent.summary,/重复/);
  for(const f of ['state.json','tasks/spec.json','artifacts/acceptance-report.md','artifacts/audit-1.json'])
    assert.equal(existsSync(join(root,'.shared',f)),false);
});
test('light rejects missing, empty and out-of-scope source paths',async t=>{
  const root=await temp(t), m=await open(t,root,'--light');
  await writeFile(join(root,scan.path),'');
  for(const path of ['nothing.ets',scan.path,'../Index.ets','demo.md','.'])
    assert.equal((await m.call('scan',{...scan,path})).isError,true,path);
  assert.equal((await m.call('audit',light)).structuredContent.ok,false);
});
test('static error overrides a claimed pass, no automatic rework, subsequent fix needs a fresh scan',async t=>{
  const root=await temp(t), m=await open(t,root);
  await writeFile(join(root,scan.path),fixed.replace('value: string','value: any'));
  await m.ok('scan',{mode:'light',...scan});
  const bad=(await m.call('audit',light)).structuredContent;
  assert.equal(bad.ok,false);
  assert.match(bad.detail,/ARKTS-ANY-001/);
  assert.equal(existsSync(join(root,'.shared/tasks/rework-1.md')),false);
  await writeFile(join(root,scan.path),fixed);
  await m.ok('scan',{mode:'light',...scan});
  await m.ok('audit',{...light,lightScan:2});
});
test('stale light scan and incorrect criterion cannot authorize a full task',async t=>{
  const root=await temp(t), m=await open(t,root);
  await m.ok('spec',pack);
  await writeFile(join(root,scan.path),fixed);
  await m.ok('scan',{...scan,mode:'light'});
  const wrong={lightScan:1,checks:[{...light.checks[0],criterionId:'F-01'}]};
  assert.equal((await m.call('audit',wrong)).structuredContent.ok,false);
  await appendFile(join(root,scan.path),'// changed');
  assert.match((await m.call('audit',light)).structuredContent.summary,/源码已变/);
  assert.equal((await m.call('confirm',{decision:'accept'})).structuredContent.ok,false);
});
test('review-only server exposes task, diff and build logs without the delivery or board',async t=>{
  const root=await temp(t), m=await open(t,root);
  const git=(...args)=>execFileSync('git',args,{cwd:root,windowsHide:true});
  git('init','-q');
  await writeFile(join(root,scan.path),fixed);
  git('add',scan.path);
  git('-c','user.name=Test','-c','user.email=test@example.invalid','-c','commit.gpgSign=false','commit','-qm','base');
  await m.ok('spec',pack);
  await writeFile(join(root,'.shared/outbox-deveco.md'),'AUTHOR_SECRET');
  await writeFile(join(root,'notes.txt'),'AUTHOR_SECRET');
  await appendFile(join(root,scan.path),'// change under review\n');
  const reviewer=await open(t,root,'--review-only');
  assert.deepEqual((await reviewer.client.listTools()).tools.map(t=>t.name),['dwguard_review_packet']);
  for(const n of ['status','board','deveco','dispatch','audit'])
    assert.equal((await reviewer.call(n)).isError,true);
  const response=await reviewer.ok('review_packet');
  const packet=JSON.parse(response.detail);
  assert.deepEqual(Object.keys(packet),['task','diff','buildLogs']);
  assert.match(packet.diff,/change under review/);
  assert.doesNotMatch(JSON.stringify(response),/AUTHOR_SECRET/);
  await appendFile(join(root,scan.path),'// changed again');
  assert.match((await m.call('audit',{checks})).structuredContent.summary,/审计包对应的源码已变化/);
});
test('reported usage stops rework, dispatch and code launch across a spec edit',async t=>{
  const root=await temp(t), m=await open(t,root,'--max-audit-tokens','80');
  await m.ok('spec',pack);await m.ok('prereview',review);await m.ok('dispatch');
  await fixture(root);
  const r=await m.call('audit',{checks,tokensUsed:81});
  assert.equal(r.structuredContent.ok,false);
  assert.equal((await m.board()).phase,'handoff');
  assert.ok(existsSync(join(root,'.shared/artifacts/handoff-1.md')));
  assert.equal(existsSync(join(root,'.shared/tasks/rework-1.md')),false);
  assert.doesNotMatch(await readFile(join(root,'.shared/outbox-dsh.md'),'utf8'),/rework #/);
  for(const [n,args] of [['dispatch',{}],['audit',{checks}],['code',{action:'run'}]])
    assert.match((await m.call(n,args)).structuredContent.summary,/上限/);
  await m.ok('spec',{...pack,title:'改写标题'});
  await m.ok('prereview',review);
  assert.match((await m.call('dispatch')).structuredContent.summary,/上限/);
});
test('last failed audit is handed to a human instead of issuing another dispatch',async t=>{
  const root=await temp(t), m=await open(t,root,'--max-audit-rounds','1');
  await m.ok('spec',pack);await m.ok('prereview',review);await m.ok('dispatch');
  assert.equal((await m.call('audit',{checks,tokensUsed:-1})).isError,true);
  const result=await m.call('audit',{checks:checks.map(({evidenceFiles,...c})=>c)});
  assert.equal(result.structuredContent.ok,false);
  const state=JSON.parse(await readFile(join(root,'.shared/state.json'),'utf8'));
  assert.equal(state.budgetAudits,1);
  assert.ok(state.auditTokens>0);
  assert.equal((await m.board()).phase,'handoff');
});
test('a HarmonyOS project requires local build and lint even with a complete model verdict',async t=>{
  const root=await temp(t), m=await open(t,root);
  await writeFile(join(root,'build-profile.json5'),'{}');
  await m.ok('spec',pack);await m.ok('prereview',review);await m.ok('dispatch');await fixture(root);
  assert.equal((await m.call('audit',{checks})).structuredContent.ok,false);
  const report=JSON.parse(await readFile(join(root,'.shared/artifacts/audit-1.json'),'utf8'));
  assert.equal(report.gate.pass,false);
  assert.match(report.gate.errors.join(' '),/build.*lint/);
});

test('two independent servers racing a light verdict produce exactly one accepted result',async t=>{
  const root=await temp(t);
  const a=await open(t,root,'--light'), b=await open(t,root,'--light');
  await writeFile(join(root,scan.path),fixed);
  await a.ok('scan',scan);
  const results=await Promise.all([a.call('audit',light),b.call('audit',light)]);
  assert.deepEqual(results.map(r=>r.structuredContent.ok).sort(),[false,true]);
  const rejected=results.find(r=>!r.structuredContent.ok);
  assert.match(rejected.structuredContent.summary,/重复/);
});
test('replayed audit is charged once and the exact final token can fund acceptance',async t=>{
  const root=await temp(t), m=await open(t,root,'--max-audit-tokens','100');
  await m.ok('spec',pack);await m.ok('prereview',review);await m.ok('dispatch');
  const first={checks:checks.map(({evidenceFiles,...c})=>c),tokensUsed:60,commandId:'review-1'};
  const previous=await m.call('audit',first);
  assert.equal(previous.structuredContent.ok,false);
  assert.deepEqual((await m.call('audit',first)).structuredContent, previous.structuredContent);
  await m.ok('dispatch');await fixture(root);
  await m.ok('audit',{checks,tokensUsed:40});
  const state=async()=>JSON.parse(await readFile(join(root,'.shared/state.json'),'utf8'));
  assert.equal((await state()).auditTokens,100);
  assert.equal((await state()).budgetAudits,2);
  assert.equal((await m.board()).phase,'accepted');
  await m.ok('confirm',{decision:'new_round'});
  await m.ok('spec',pack);
  assert.equal((await state()).auditTokens,0);
  assert.equal((await state()).budgetAudits,0);
});
test('changing source between audit and confirmation invalidates the accepted evidence',async t=>{
  const root=await temp(t),m=await open(t,root);
  await writeFile(join(root,scan.path),fixed);
  await m.ok('spec',pack);await m.ok('prereview',review);await m.ok('dispatch');
  await fixture(root);await m.ok('audit',{checks});
  await appendFile(join(root,scan.path),'// another revision');
  const response=await m.call('confirm',{decision:'accept'});
  assert.equal(response.structuredContent.ok,false);
  assert.match(response.structuredContent.summary,/重新审计/);
});

test('light results reach the workbench without a task pack; the frozen event survives stdio',async t=>{
  const root=await temp(t), m=await open(t,root,'--light');
  const board=await open(t,root);
  for (const [i,arg] of ['Goodbye','Welcome'].entries()) {
    const quote="updateLabel('"+arg+"')";
    await writeFile(join(root,scan.path),"Button('OK').onClick(() => this."+quote+")");
    await m.ok('scan',{...scan,expectedCall:{callee:'updateLabel',value:'Welcome',event:'onClick'}});
    const a=await m.call('audit',{lightScan:i+1,checks:[{criterionId:'L-01',result:'pass',
      evidence:{...lightEvidence,quote,expected:arg,actual:arg}}]});
    assert.equal(a.structuredContent.ok,i===1);
  }
  const view=await board.board();
  assert.equal(view.phase,'intake');
  assert.equal(view.insights.comparison.counts.resolved,1);
  assert.match(view.insights.comparison.evidence[0].before,/Goodbye/);
  assert.match(view.insights.comparison.evidence[0].detail,/Welcome/);
  const plan=JSON.parse((await board.ok('scan',{mode:'impact'})).detail);
  assert.ok(plan.actions.some(a=>a.id==='scenario'));
});
