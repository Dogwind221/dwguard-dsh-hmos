// PR-2: the DSH adapter must expose the core's 17 tools and keep the
// schemastery schema defaults in lockstep with the core's resolveOptions.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { Config, resolveOptions } from '../lib/config.js';

const TOOLS = {
  aesthetic: 'createAestheticTool',
  audit: 'createAuditTool',
  auditDimension: 'createAuditDimensionTool',
  calibration: 'createCalibrationTool',
  code: 'createCodeTool',
  confirm: 'createConfirmTool',
  design: 'createDesignTool',
  deveco: 'createDevecoTool',
  dispatch: 'createDispatchTool',
  harness: 'createHarnessTool',
  knowledge: 'createKnowledgeTool',
  prereview: 'createPrereviewTool',
  rules: 'createRulesTool',
  scan: 'createScanTool',
  shadow: 'createShadowTool',
  spec: 'createSpecTool',
  status: 'createStatusTool'
};

test('config schema defaults agree with core resolveOptions', () => {
  assert.deepEqual(resolveOptions(Config({})), resolveOptions({}));
});

test('adapter exposes all 17 core tool factories', async () => {
  const options = resolveOptions({});
  const names = [];
  for (const [file, factory] of Object.entries(TOOLS)) {
    const mod = await import(`../lib/tools/${file}.js`);
    assert.equal(typeof mod[factory], 'function', `${file}: missing ${factory}`);
    const tool = mod[factory](options, undefined);
    assert.equal(typeof tool.name, 'string');
    names.push(tool.name);
  }
  assert.equal(new Set(names).size, 17);
});
