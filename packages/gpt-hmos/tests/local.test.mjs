import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { clientFor, temp, pack, review, checks, fixture } from './support.mjs';

test('design ingestion, retrieval, recommendations, profile, baseline and drift',async t=>{
  const root=await temp(t), m=await clientFor(root);t.after(m.close);
  await m.ok('spec',pack);
  await m.ok('design',{action:'library',op:'init'});
  await m.ok('design',{action:'library',op:'ingest',sources:['rules']});
  assert.match((await m.ok('design',{action:'search',query:'卡片'})).detail,/DSG-/);
  await m.ok('design',{action:'recommend',requirement:'卡片 圆角 间距'});
  await m.ok('aesthetic',{action:'profile',op:'write',area:'radius',decision:'卡片圆角 20vp',number:20,unit:'vp',source:'fixture',confidence:0.8});
  const b=await m.board();assert.ok(b.metrics.cards>0);assert.equal(b.metrics.profile,1);
  const bounds='artifacts/bounds.json';
  const write=radius=>writeFile(join(root,'.shared',bounds),JSON.stringify({id:'home',children:[{id:'card',radius,fontSize:14}]}));
  await write(20);
  assert.equal((await m.call('aesthetic',{action:'baseline',op:'save',page:'home',bounds})).structuredContent.ok,false);
  await m.ok('prereview',review);await m.ok('dispatch');await fixture(root);
  await m.ok('audit',{checks});await m.ok('confirm',{decision:'accept'});
  await m.ok('aesthetic',{action:'baseline',op:'save',page:'home',bounds});
  await m.ok('aesthetic',{action:'compare',page:'home',bounds});
  await write(44);
  assert.equal((await m.call('aesthetic',{action:'compare',page:'home',bounds})).structuredContent.ok,false);
});
test('queue lease, completion and evidence-based calibration', async t=>{
  const root=await temp(t),m=await clientFor(root);t.after(m.close);
  await m.ok('spec',pack);await m.ok('prereview',review);await m.ok('dispatch');
  await m.ok('harness',{action:'checkpoint',step:'audit'});
  await m.ok('harness',{action:'enqueue',step:'audit'});
  assert.equal((await m.board()).metrics.queued,1);
  const lease=await m.ok('harness',{action:'claim',owner:'test-runner'});
  const taskId=lease.summary.match(/task-\d+/)[0];
  await m.ok('harness',{action:'complete',taskId,owner:'test-runner'});
  assert.equal((await m.board()).metrics.queued,0);
  assert.equal((await m.call('calibration',{action:'miss',dimension:'function',note:'测试漏检'})).structuredContent.ok,false);
  await fixture(root);await m.ok('audit',{checks});await m.ok('confirm',{decision:'accept'});
  await m.ok('calibration',{action:'miss',dimension:'function',note:'测试反馈：重启后提醒状态未恢复'});
  assert.equal((await m.board()).metrics.misses,1);
  assert.match((await m.ok('calibration',{action:'report'})).detail,/漏检 1 次/);
});
test('DevEco Code lifecycle in separate processes and changing MCP roots',async t=>{
  const root=await temp(t),other=await temp(t);
  const bin=join(root,'code fixture.mjs');
  await writeFile(bin,`
    import assert from 'node:assert/strict';
    const argv=process.argv.slice(2);
    assert.equal(argv[0],'run');assert.equal(argv[2],process.cwd());
    assert.equal(argv.includes('--auto'),false);assert.match(argv.at(-1),/goal-brief.md/);
    console.log(JSON.stringify({sessionID:'fixture-1',part:{type:'text',text:'fixture-done'}}));
  `);
  const roots=[root];
  const m=await clientFor(null,roots,undefined,['--code-bin',bin]);t.after(m.close);
  assert.ok((await m.call('code',{action:'run',dir:'..'})).isError);
  await m.ok('spec',pack);
  assert.equal((await m.call('code',{action:'run'})).structuredContent.ok,false);
  await m.ok('prereview',review);await m.ok('dispatch');
  await m.ok('code',{action:'run',commandId:'job-1'});
  let job;
  for(let i=0;i<80;i++){
    await pause(100);
    job=await m.ok('code',{action:'status',id:'code-1'});
    if(!job.summary.includes('running')) break;
  }
  assert.match(job.summary,/completed/);assert.match(job.detail,/fixture-done/);
  roots[0]=other;
  assert.doesNotMatch((await m.ok('code',{action:'list'})).detail??'',/code-1/);
  assert.equal((await m.call('code',{action:'status',id:'code-1'})).structuredContent.ok,false);
});
test('CLI test double · invalid captures rejected, real files and hashes checked, device tagged',async t=>{
  const root=await temp(t),bin=join(root,'fake dev tool.mjs');
  await writeFile(bin,`
    import {writeFileSync} from 'node:fs';
    const args=process.argv.slice(2);
    if(args.includes('offline')) {console.log('No active devices.');process.exit(0);}
    if(args.includes('screenshot')) writeFileSync(args[args.indexOf('--path')+1],Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
    if(args.includes('layout')) console.log(JSON.stringify({id:'fixture-page',children:[{id:'button'}]}));
  `);
  const m=await clientFor(root,null,undefined,['--deveco-bin',bin]);t.after(m.close);
  await m.ok('spec',pack);
  for(const action of ['screenshot','layout']){
    assert.equal((await m.call('deveco',{action,device:'offline'})).structuredContent.ok,false);
    const r=await m.ok('deveco',{action,device:'fixture-123'});
    const id=r.detail.match(/obs-[a-zA-Z0-9_-]+/)[0];
    const obs=JSON.parse(await readFile(join(root,'.shared/observations',id+'.json'),'utf8'));
    assert.equal(obs.device,'fixture-123');assert.equal(obs.action,action);assert.equal(obs.specVersion,1);
    assert.equal(obs.files.length,1);
    const data=await readFile(obs.files[0].path);
    assert.equal(obs.files[0].sha256,createHash('sha256').update(data).digest('hex'));
  }
  assert.equal((await readdir(join(root,'.shared/observations'))).length,2);
  assert.equal((await m.board()).metrics.observations,2);
  for(const args of [{action:'file',op:'recv',dst:'../out.txt',src:'/data/a.txt'},{action:'attach',file:'../outside'},{action:'app',op:'install',hap:'../outside.hap'},{action:'project',path:'..'}]) {
    assert.equal((await m.call('deveco',args)).isError,true);
  }
});
