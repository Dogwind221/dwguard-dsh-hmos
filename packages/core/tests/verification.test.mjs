import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, rm, readFile, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDevecoTool, resolveOptions, resolvePaths } from '../lib/index.js';
import { verifiedLogs } from '../lib/verification.js';

async function project(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(),'dwguard-checks-')));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await writeFile(join(root,'build-profile.json5'), JSON.stringify({app:{products:[
    {name:'default',compileSdkVersion:'6.0.0(20)',compatibleSdkVersion:'5.0.0(12)'}
  ]}}));
  await writeFile(join(root,'Index.ets'),'const value: string = "hello";');
  const paths=resolvePaths(root,'.shared');
  const logs=()=>verifiedLogs(paths,0);
  async function run(action,stdout='',code=0,extra={}) {
    const tool=createDevecoTool(resolveOptions({}),{workspace:()=>root},
      async()=>({code,stdout,stderr:'',durationMs:3}));
    return tool.execute({action,...extra},{});
  }
  return {root,paths,logs,run};
}
test('build failure, zero coverage and API changes are not a successful acceptance',async t=>{
  const {root,logs,run}=await project(t);
  assert.equal((await logs()).errors.length,3);
  await writeFile(join(root,'Index.ets'),'const value: any = 4;');
  assert.equal((await run('build','10605008',1)).ok,false);
  assert.equal((await run('lint','Errors: 0 | Files checked: 0')).ok,false);
  assert.equal((await run('compat','{"changes":["removed"]}')).ok,true);
  const {errors}=await logs();
  assert.equal(errors.length,3);
  assert.match(errors.join(' '),/build.*lint.*compat/);
});
test('only current whole-project checks count, previous spec and edits invalidate evidence',async t=>{
  const {root,paths,logs,run}=await project(t);
  await run('build','OK',0,{module:'entry'});
  await run('lint','Errors: 0 | Files checked: 1');
  await run('compat','{"changes":[]}',0,{modules:'entry'});
  assert.deepEqual((await logs()).errors,['build 缺少本版证据','compat 缺少本版证据']);
  await run('build','BUILD SUCCESSFUL');
  await run('compat','{"changes":[]}');
  assert.deepEqual((await logs()).errors,[]);
  assert.equal((await verifiedLogs(paths,1)).errors.length,3);
  await writeFile(join(root,'Index.ets'),'const value: number = 1;');
  assert.equal((await logs()).errors.filter(e=>e.includes('已过期')).length,3);
});
test('zero reported files is an explicit warning with a separate clean scan, lint errors still fail',async t=>{
  const {logs,run}=await project(t);
  const clean=await run('lint','Errors: 0 | Files checked: 0');
  assert.match(clean.next,/覆盖未知.*1 个文件/);
  assert.equal((await logs()).warnings.length,1);
  const bad=await run('lint','Errors: 1 | Files checked: 1');
  assert.equal(bad.ok,false);
  assert.match((await logs()).errors.join(','),/lint 错误/);
});
test('a failed launch replaces prior build success with a pending check',async t=>{
  const {root,paths,logs,run}=await project(t);
  await run('build','BUILD SUCCESSFUL');
  const tool=createDevecoTool(resolveOptions({}),{workspace:()=>root},async()=>{throw Error('ENOENT')});
  assert.equal((await tool.execute({action:'build'},{})).ok,false);
  assert.match((await logs()).errors.join(','),/build 未完成/);
  const record=JSON.parse(await readFile(join(paths.artifactsDir,'check-build.json'),'utf8'));
  assert.equal(record.exitCode,null);
});

test('late success cannot overwrite a newer build failure',async t=>{
  const {paths,logs}=await project(t);
  const {startCheck}=await import('../lib/verification.js');
  const first=await startCheck(paths,'build',new Date().toISOString());
  const second=await startCheck(paths,'build',new Date().toISOString());
  await second(1,'build failed');
  const stale=await first(0,'build succeeded');
  assert.match(stale.reason,/更新的检查/);
  const current=await logs();
  assert.equal(current.logs.find(log=>log.action==='build').exitCode,1);
  assert.ok(current.errors.includes('build 命令失败'));
});

test('resource file changes invalidate current build/lint/compat evidence', async t => {
  const {root,logs,run}=await project(t);
  await run('build','BUILD SUCCESSFUL');
  await run('lint','Errors: 0 | Files checked: 1');
  await run('compat','{"changes":[]}');
  assert.deepEqual((await logs()).errors,[]);
  const resources=join(root,'entry','src','main','resources','base','element');
  await mkdir(resources,{recursive:true});
  await writeFile(join(resources,'string.json'), JSON.stringify({string:[{name:'save',value:'Save'}]}));
  const changed=(await logs()).errors;
  assert.equal(changed.filter(e=>e.includes('已过期')).length,3,changed.join('\n'));
});

test('target SDK supplies the compatibility source when compile SDK is missing', async t => {
  const {root,logs,run} = await project(t);
  await writeFile(join(root,'build-profile.json5'), JSON.stringify({app:{products:[
    {name:'default',targetSdkVersion:'6.0.0(20)',compatibleSdkVersion:'5.0.0(12)'}
  ]}}));
  assert.ok((await logs()).errors.includes('compat 缺少本版证据'));
  assert.equal((await run('lint','')).ok,false);
  let args;
  const tool = createDevecoTool(resolveOptions({}),{workspace:()=>root},async(_bin,argv)=>{
    args = argv;
    return {code:0,stdout:'{"changes":[]}',stderr:'',durationMs:1};
  });
  assert.equal((await tool.execute({action:'compat'},{})).ok,true);
  assert.deepEqual(args.slice(-4),['--source-version','6.0.0(20)','--target-version','5.0.0(12)']);
  assert.ok(!(await logs()).errors.some(e=>e.startsWith('compat')));
});
