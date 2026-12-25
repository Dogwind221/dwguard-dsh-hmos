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
