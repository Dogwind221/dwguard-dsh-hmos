import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildFallbackTiers, planPipeline, hdcShellArgs, spawnRunner, buildCodeArgs,
  parseCodeEvent, validateImageFile } from 'dwguard-hmos-deveco';

test('standalone toolchain only imports Node builtins and its own modules', async () => {
  for (const file of await readdir('src')) {
    if (!file.endsWith('.ts')) continue;
    const code = await readFile(join('src',file),'utf8');
    assert.doesNotMatch(code, /(?:from |import\()['"](?!node:|\.\/)/);
  }
});

test('pipeline preserves module, device, apply and screenshot paths as separate arguments', () => {
  const steps = planPipeline({module:'entry', device:'sim1', applyFile:'a b.json', shotPath:'out 1.png'});
  assert.deepEqual(steps.map(s=>s.name), ['sign','build','run','screenshot','layout']);
  assert.deepEqual(steps[2].args,['run','--module','entry','--device','sim1','--apply','a b.json']);
  assert.deepEqual(steps[3].args,['ui','screenshot','--path','out 1.png','--device','sim1']);
  assert.deepEqual(hdcShellArgs(['pidof','sample'],'sim1'),['-t','sim1','shell','pidof','sample']);
  const tiers=buildFallbackTiers({step:'build',primaryArgs:['build'],hdcPath:'hdc',hvigorPath:'hvigorw'});
  assert.deepEqual(tiers[0].commands,[{command:'hvigorw',args:['assembleHap']}]);
});

test('local runner preserves argv and captures a nonzero exit without a connected device', async t => {
  const cwd=await mkdtemp(join(tmpdir(),'deveco fixture '));
  t.after(()=>rm(cwd,{recursive:true,force:true}));
  const file=join(cwd,'fake command.mjs');
  await writeFile(file,"console.log(JSON.stringify(process.argv.slice(2)));process.exitCode=7");
  const args=buildCodeArgs({dir:cwd,prompt:'review a b',auto:false});
  const r=await spawnRunner(file,args,cwd);
  assert.equal(r.code,7);
  assert.deepEqual(JSON.parse(r.stdout),args);
  assert.ok(!args.includes('--auto'));
  assert.equal(parseCodeEvent('not json'),undefined);
  assert.equal((await validateImageFile(file)).ok,false);
});
