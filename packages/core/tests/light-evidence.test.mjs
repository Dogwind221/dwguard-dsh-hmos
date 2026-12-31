// 1.2.1: light audit must not pass on vague evidence or a wrong actual value.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';

process.env.DSH_HOME = await mkdtemp(join(tmpdir(), 'dwguard-light-home-'));

import { resolveOptions } from '../lib/config.js';
import { deriveEvidenceLevel } from '../lib/lightEvidence.js';
import { createAuditTool, createScanTool } from './tool-shim.mjs';

const dirs = [process.env.DSH_HOME];
after(async () => {
  for (const dir of dirs) await rm(dir, { recursive: true, force: true });
});

const options = resolveOptions({ strictEvidence: false });
const scanTool = createScanTool(options);
const auditTool = createAuditTool(options);
const exec = (cwd) => ({ signal: new AbortController().signal, agent: { session: { header: { cwd } } } });
const scan = { mode: 'light', path: 'Index.ets', requirement: '点击按钮后显示 Welcome。' };

function check(overrides = {}) {
  return {
    criterionId: 'L-01',
    result: 'pass',
    evidence: {
      file: 'Index.ets',
      line: 2,
      quote: "updateLabel('Welcome')",
      expected: 'Welcome',
      actual: 'Welcome',
      source: 'static_analysis',
      ...overrides
    }
  };
}

async function workspace(source = "function updateLabel(value: string): string { return value; }\nconst label = updateLabel('Welcome');\n") {
  const cwd = await mkdtemp(join(tmpdir(), 'dwguard-light-'));
  dirs.push(cwd);
  await writeFile(join(cwd, 'Index.ets'), source);
  return cwd;
}

async function audit(cwd, theCheck) {
  const scanned = await scanTool.execute(scan, exec(cwd));
  assert.equal(scanned.ok, true, scanned.summary);
  const id = Number(/#(\d+)/.exec(scanned.summary)?.[1]);
  const result = await auditTool.execute({ lightScan: id, checks: [theCheck] }, exec(cwd));
  const verdict = JSON.parse(await readFile(join(cwd, '.shared', 'artifacts', `light-verdict-${id}.json`), 'utf8'));
  return { id, result, verdict };
}

test('light audit accepts structured static evidence and records Verified', async () => {
  const cwd = await workspace();
  const { result, verdict } = await audit(cwd, check());
  assert.equal(result.ok, true, result.detail);
  assert.match(result.summary, /Verified/);
  assert.equal(verdict.pass, true);
  assert.equal(verdict.check.evidenceLevel, 'verified');
  assert.equal(verdict.verification.level, 'verified');
});

test('light audit rejects vague string evidence even when it is long enough', async () => {
  const cwd = await workspace();
  const { result, verdict } = await audit(cwd, { ...check(), evidence: 'Looks good.' });
  assert.equal(result.ok, false);
  assert.equal(verdict.pass, false);
  assert.equal(verdict.verification.level, 'unverified');
  assert.match(result.detail, /结构化证据/);
});

test('light audit fails when expected and actual disagree', async () => {
  const cwd = await workspace("function updateLabel(value: string): string { return value; }\nconst label = updateLabel('Goodbye');\n");
  const bad = check({ expected: 'Welcome', actual: 'Goodbye', quote: "updateLabel('Goodbye')" });
  const { result, verdict } = await audit(cwd, bad);
  assert.equal(result.ok, false);
  assert.match(result.summary, /Failed/);
  assert.equal(verdict.verification.level, 'failed');
  assert.match(result.detail, /expected/);
  assert.match(result.detail, /actual/);
});

test('light audit rejects a quote that is not on the claimed source line', async () => {
  const cwd = await workspace();
  const { result, verdict } = await audit(cwd, check({ quote: 'this line is not here' }));
  assert.equal(result.ok, false);
  assert.equal(verdict.verification.level, 'unverified');
  assert.match(result.detail, /不包含 quote/);
});

test('light audit rejects evidence whose optional sha256 belongs to an old source version', async () => {
  const cwd = await workspace();
  const { result, verdict } = await audit(cwd, check({ sha256: '0'.repeat(64) }));
  assert.equal(result.ok, false);
  assert.equal(verdict.verification.level, 'unverified');
  assert.match(result.detail, /sha256/);
});

test('light audit distinguishes Reviewed from Verified for a reviewer judgement', async () => {
  const cwd = await workspace();
  const { result, verdict } = await audit(cwd, check({ source: 'review' }));
  assert.equal(result.ok, true, result.detail);
  assert.match(result.summary, /Reviewed/);
  assert.equal(verdict.check.evidenceLevel, 'reviewed');
  assert.equal(verdict.verification.level, 'reviewed');
});

test('full checks also map to the four evidence states without changing result', () => {
  const base = { criterionId: 'F-01', evidence: 'review notes' };
  assert.equal(deriveEvidenceLevel({ ...base, result: 'pass' }), 'reviewed');
  assert.equal(deriveEvidenceLevel({ ...base, result: 'pass', assertionVerdict: 'pass' }), 'verified');
  assert.equal(deriveEvidenceLevel({ ...base, result: 'unverified' }), 'unverified');
  assert.equal(deriveEvidenceLevel({ ...base, result: 'fail' }), 'failed');
});

test('a static claim cannot use a comment, a string fragment, or another expression as proof', async () => {
  for (const [line, quote] of [
    ["const label = 'Goodbye'; // updateLabel('Welcome')", "updateLabel('Welcome')"],
    ["const label = 'NotWelcome';", "'NotWelcome'"],
    ["const label = 'Goodbye'; const hint = 'Welcome';", "label = 'Goodbye'"],
    ["const s = \"updateLabel('Welcome')\";", "updateLabel('Welcome')"]
  ]) {
    const {result} = await audit(await workspace('// sample\n'+line+'\n'), check({quote}));
    assert.equal(result.ok, false, line);
  }
});

test('a frozen onClick call is checked even if the reviewer changes both expected and actual', async () => {
  const cwd = await workspace();
  const requirement = '按钮点击回调应将字符串 Welcome 传给 updateLabel。';
  for (const [arg, pass] of [['Goodbye',false],['Welcome',true]]) {
    await writeFile(join(cwd,'Index.ets'),"const hint = 'Welcome';\nButton('OK').onClick(() => this.updateLabel('"+arg+"'))\n");
    const scanned = await scanTool.execute({...scan,requirement},exec(cwd));
    const id=Number(/#(\d+)/.exec(scanned.summary)[1]);
    const result=await auditTool.execute({lightScan:id,checks:[check({
      expected:arg,actual:arg,quote:"updateLabel('"+arg+"')"
    })]},exec(cwd));
    assert.equal(result.ok,pass,result.detail);
    if (!pass) assert.match(result.detail,/Welcome.*Goodbye/);
    if (pass) {
      const page = await readFile(join(cwd,'.shared/artifacts/light-verdict-2.html'),'utf8');
      assert.match(page,/Goodbye/);
      assert.match(page,/Welcome/);
      const data=JSON.parse(await readFile(join(cwd,'.shared/artifacts/light-verdict-2.json'),'utf8'));
      assert.equal(data.comparison.resolved.length,1);
      assert.equal(data.comparison.beforeId,1);
    }
  }
});

test('explicit expectedCall fails closed for a different event or indirect argument, even with manual evidence', async () => {
  for (const [click, pass] of [
    [".onFocus(() => this.updateLabel('Welcome'))",false],
    [".onClick(() => this.updateLabel(variable)) // this.updateLabel('Welcome')",false],
    [".onClick(() => this.updateLabel('Welcome'))",true]
  ]) {
    const cwd=await workspace("const hint = 'Welcome';\nButton('OK')"+click+"\n");
    const req={...scan,requirement:'更新问候语',expectedCall:{event:'onClick',callee:'updateLabel',value:'Welcome'}};
    const s=await scanTool.execute(req,exec(cwd));
    assert.equal(s.ok,true,s.summary);
    const a=await auditTool.execute({lightScan:1,checks:[check({quote:'Button',source:'review'})]},exec(cwd));
    assert.equal(a.ok,pass,click);
  }
});

test('reports isolate different requirements and escape untrusted page content',async()=>{
  const cwd=await workspace();
  await audit(cwd,check({actual:'Goodbye'}));
  const next={...scan,requirement:'<img src=x onerror=alert(1)> 检查类型'};
  await scanTool.execute(next,exec(cwd));
  const a=await auditTool.execute({lightScan:2,checks:[check()]},exec(cwd));
  assert.equal(a.ok,true,a.detail);
  const file=join(cwd,'.shared/artifacts/light-verdict-2');
  const summary=JSON.parse(await readFile(file+'.json','utf8'));
  assert.equal(summary.comparison.beforeId,undefined);
  const html=await readFile(file+'.html','utf8');
  assert.doesNotMatch(html,/<img src=x|<script/i);
  assert.match(html,/&lt;img/);
});

test('literal expectations preserve leading and trailing spaces',async()=>{
  const cwd=await workspace();
  const s=await scanTool.execute({...scan,expectedCall:{callee:'updateLabel',value:' Welcome '}},exec(cwd));
  assert.equal(s.ok,true,s.summary);
  const a=await auditTool.execute({lightScan:1,checks:[check()]},exec(cwd));
  assert.equal(a.ok,false,'must not trim the frozen literal');
  const {result}=await audit(cwd,check({expected:' Welcome '}));
  assert.equal(result.ok,false,'must not trim evidence values');
});
