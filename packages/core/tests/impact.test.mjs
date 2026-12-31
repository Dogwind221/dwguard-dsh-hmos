import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, realpath, rm, writeFile} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {resolveOptions,resolvePaths} from '../lib/index.js';
import {createScanTool} from './tool-shim.mjs';
import {makePacket} from '../lib/packet.js';
import {scanWorkspace} from '../lib/scan.js';

const cta='entry/src/main/resources/base/element/string.json';
const card='entry/src/main/ets/components/Card.ets';
const page='entry/src/main/ets/pages/Buy.ets';
const strings=value=>JSON.stringify({string:[{name:'buy',value},{name:'other',value:'unrelated'}]});
async function setup(t) {
  const cwd=await realpath(await mkdtemp(join(tmpdir(),'dwguard-plan-')));
  t.after(()=>rm(cwd,{force:true,recursive:true}));
  const put=async(path,text)=>{
    await mkdir(dirname(join(cwd,path)),{recursive:true});
    await writeFile(join(cwd,path),text);
  };
  await put(cta,strings('Save'));
  await put(card,"Button($r('app.string.buy'))");
  await put(page,"import { Card } from '../components/Card';\n@Entry\n@Component\nstruct Buy {}");
  await put('entry/src/main/ets/pages/Else.ets',"Text($r('app.string.other'))");
  const scan=createScanTool(resolveOptions({}));
  const run=async()=>{
    const result=await scan.execute({mode:'impact'},{signal:new AbortController().signal,agent:{session:{header:{cwd}}}});
    assert.equal(result.ok,true,result.summary);
    return JSON.parse(result.detail);
  };
  return {cwd,put,run,paths:resolvePaths(cwd,'.shared')};
}

test('without Git a saved scan baseline finds the exact resource, dependent page and recheck reasons',async t=>{
  const {run,put,cwd}=await setup(t);
  assert.equal((await run()).basis,'initial');
  await put(cta,strings('Delete'));
  await put('build/ignored.ets','const x: any = 1;');
  const plan=await run();
  assert.deepEqual(plan.changes.map(x=>x.file),[cta]);
  assert.deepEqual(plan.changes[0].keys,['string.buy']);
  assert.deepEqual(plan.pages,[page]);
  assert.ok(plan.actions.some(a=>a.id==='a11y' && a.reason));
  assert.ok(plan.actions.some(a=>a.id==='screenshot'));
  assert.match(await readFile(join(cwd,'.shared/artifacts/impact-latest.html'),'utf8'),/Buy\.ets/);
  await rm(join(cwd,card));
  const removed=await run();
  assert.ok(removed.changes.some(c=>c.file===card && c.status==='deleted'));
  assert.deepEqual(removed.pages,[page]);
});

test('Git packets include resource-only changes and untracked media, exclude raw private contents',async t=>{
  const {cwd,paths,put}=await setup(t);
  const git=(...args)=>execFileSync('git',['-c','user.name=test','-c','user.email=test@example.invalid',
    '-c','commit.gpgsign=false',...args],{cwd,windowsHide:true});
  git('init','-q');git('add','entry');git('commit','-qm','base');
  await put(cta,strings('Buy'));
  const pic='entry/src/main/resources/base/media/logo.png';
  await put(pic,Buffer.from('SECRET_RAW_DATA'));
  await put('build-profile.json5','{"signingConfigs":["PRIVATE_KEY"]}');
  const review=async()=> (await makePacket(paths,{specVersion:1},await scanWorkspace(cwd))).packet;
  const packet=await review();
  assert.match(packet.diff,/string\.json/);
  assert.match(packet.diff,/logo\.png/);
  assert.doesNotMatch(JSON.stringify(packet),/SECRET_RAW_DATA|PRIVATE_KEY/);
  assert.deepEqual(packet.buildLogs.impact.pages,[page]);
  assert.ok(packet.buildLogs.impact.actions.some(a=>a.id==='build'));
  await put(page,'@Entry\nstruct Changed {}');
  const mixed=await review();
  assert.match(mixed.diff,/string\.json/);
  assert.match(mixed.diff,/struct Changed/);
});

test('incomplete source coverage cannot be reported as a clean scan',async t=>{
  const {cwd,put}=await setup(t);
  await put('Huge.ets','x'.repeat(512*1024+1));
  const scan=await scanWorkspace(cwd);
  assert.ok(scan.incomplete?.some(message=>message.includes('Huge.ets')));
});

test('a second ordinary full scan distinguishes new and cleared issues, not line number changes',async t=>{
  const {cwd,put}=await setup(t);
  const scan=createScanTool(resolveOptions({}));
  const run=()=>scan.execute({},{signal:new AbortController().signal,agent:{session:{header:{cwd}}}});
  await put(card,'const item: any = 3;');
  await run();
  await put(card,'\nconst item: any = 3;');
  await put('Another.ets','let next: any = 10;');
  await run();
  const load=async id=>JSON.parse(await readFile(join(cwd,'.shared/artifacts/scan-'+id+'.json'),'utf8'));
  const second=await load(2);
  assert.equal(second.comparison.open.filter(i=>i.state==='new').length,1);
  assert.equal(second.comparison.open.filter(i=>i.state==='persistent').length,1);
  await put(card,'const item: number = 3;');
  await run();
  assert.equal((await load(3)).comparison.resolved.length,1);
});

test('repeating impact without edits keeps the previous distinct baseline and does not accumulate old changes',async t=>{
  const {put,run}=await setup(t);
  await run();
  await put(cta,strings('Change'));
  const original=await run();
  const repeat=await run();
  assert.deepEqual(repeat.changes,original.changes);
  assert.deepEqual(repeat.pages,original.pages);
  await put(page,"@Entry\nstruct NewPage {}");
  assert.deepEqual((await run()).changes.map(c=>c.file),[page]);
});

test('scan ignores examples in comments and quoted text but still checks the live tokens on the same line',async t=>{
  const {put,cwd}=await setup(t);
  await put(card, [
    "const help: string = 'type: any'; // @State @Local",
    '/*', "import { task } from '@ohos.task';", '*/',
    "/* kept */ const broken: any = 'example';",
    "import { foo } from '@ohos.foo';"
  ].join('\n'));
  const scan=await scanWorkspace(cwd,false);
  assert.deepEqual(scan.hits.map(h=>[h.ruleId,h.line]),[['ARKTS-ANY-001',5],['ARKTS-IMPORT-KIT',6]]);
  assert.match(scan.hits[0].excerpt,/example/);
});

test('a malformed or overbroad saved summary cannot break the board or expose unrelated fields',async t=>{
  const {readInsights}=await import('../lib/insights.js');
  const {paths,run}=await setup(t);
  await run();
  const file=join(paths.artifactsDir,'insights-latest.json');
  const view=JSON.parse(await readFile(file,'utf8'));
  await writeFile(file,JSON.stringify({...view,time:null}));
  assert.equal(await readInsights(paths),undefined);
  view.raw='SECRET';
  view.impact.actions[0].extra='SECRET';
  await writeFile(file,JSON.stringify(view));
  assert.doesNotMatch(JSON.stringify((await readInsights(paths))??{}),/SECRET/);
});
