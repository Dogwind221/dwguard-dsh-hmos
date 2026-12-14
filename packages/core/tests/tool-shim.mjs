// Test-only core HostServices helper. The production adapters inject their
// own host (DSH session cwd / GPT roots); core tests use the DSH-shaped exec
// the original tests already build.
export const testHost = {
  workspace(exec) {
    const cwd = exec?.agent?.session?.header?.cwd;
    if (typeof cwd !== 'string' || cwd.length === 0) {
      throw new Error('test host: exec.agent.session.header.cwd is missing');
    }
    return cwd;
  },
  captureUiTree: async () => null
};

import { createAestheticTool as coreAesthetic } from '../lib/tools/aesthetic.js';
import { createAuditTool as coreAudit } from '../lib/tools/audit.js';
import { createAuditDimensionTool as coreAuditDimension } from '../lib/tools/auditDimension.js';
import { createCalibrationTool as coreCalibration } from '../lib/tools/calibration.js';
import { createCodeTool as coreCode } from '../lib/tools/code.js';
import { createConfirmTool as coreConfirm } from '../lib/tools/confirm.js';
import { createDesignTool as coreDesign } from '../lib/tools/design.js';
import { createDevecoTool as coreDeveco } from '../lib/tools/deveco.js';
import { createDispatchTool as coreDispatch } from '../lib/tools/dispatch.js';
import { createHarnessTool as coreHarness } from '../lib/tools/harness.js';
import { createKnowledgeTool as coreKnowledge } from '../lib/tools/knowledge.js';
import { createPrereviewTool as corePrereview } from '../lib/tools/prereview.js';
import { createRulesTool as coreRules } from '../lib/tools/rules.js';
import { createScanTool as coreScan } from '../lib/tools/scan.js';
import { createShadowTool as coreShadow } from '../lib/tools/shadow.js';
import { createSpecTool as coreSpec } from '../lib/tools/spec.js';
import { createStatusTool as coreStatus } from '../lib/tools/status.js';

export function createAestheticTool(options, ctx = testHost) { return coreAesthetic(options, ctx); }
export function createAuditTool(options, ctx = testHost) { return coreAudit(options, ctx); }
export function createAuditDimensionTool(options, ctx = testHost) { return coreAuditDimension(options, ctx); }
export function createCalibrationTool(options, ctx = testHost) { return coreCalibration(options, ctx); }
export function createCodeTool(options, ctx = testHost, deps = {}) { return coreCode(options, ctx, deps); }
export function createConfirmTool(options, ctx = testHost) { return coreConfirm(options, ctx); }
export function createDesignTool(options, ctx = testHost) { return coreDesign(options, ctx); }
export function createDevecoTool(options, ctx = testHost, runner, background = {}) { return coreDeveco(options, ctx, runner, background); }
export function createDispatchTool(options, ctx = testHost) { return coreDispatch(options, ctx); }
export function createHarnessTool(options, ctx = testHost) { return coreHarness(options, ctx); }
export function createKnowledgeTool(options, ctx = testHost) { return coreKnowledge(options, ctx); }
export function createPrereviewTool(options, ctx = testHost) { return corePrereview(options, ctx); }
export function createRulesTool(options, ctx = testHost) { return coreRules(options, ctx); }
export function createScanTool(options, ctx = testHost) { return coreScan(options, ctx); }
export function createShadowTool(options, ctx = testHost) { return coreShadow(options, ctx); }
export function createSpecTool(options, ctx = testHost) { return coreSpec(options, ctx); }
export function createStatusTool(options, ctx = testHost) { return coreStatus(options, ctx); }

export { buildCodeArgs, createFileTail, defaultSpawn, parseCodeEvent, resolveCodeBinary } from '../lib/tools/code.js';
export { quoteShellArg } from '../lib/tools/deveco.js';
