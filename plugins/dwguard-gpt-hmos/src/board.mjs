import { basename } from 'node:path';
import { collectSnapshot, readBoard, resolvePaths } from 'dwguard-hmos-core';
import { RULES } from 'dwguard-hmos-core/rules.js';
import { DIMENSION_LABELS } from 'dwguard-hmos-core/model.js';
import { readDesignManifest } from 'dwguard-hmos-core/design.js';
import { readProfileDocument } from 'dwguard-hmos-core/aesthetic.js';
import { readHarnessQueue } from 'dwguard-hmos-core/harness.js';
import { readCalibration } from 'dwguard-hmos-core/calibration.js';
import { readInsights } from 'dwguard-hmos-core/insights.js';
import { listDir } from 'dwguard-hmos-core/util/fs.js';

export const catalog = {
  labels: DIMENSION_LABELS,
  rules: RULES.map(({ id, title, dimension, verify, severity, aliases, source }) =>
    ({ id, title, dimension, verify, severity, aliases, source }))
};

export async function dashboard(root, options) {
  const now = new Date().toISOString();
  const paths = resolvePaths(root, options.sharedDir);
  const snapshot = await collectSnapshot(paths, options, now);
  const { state, phase, spec, audit, prereview } = snapshot;
  // Never probe devices, run a job, or create protocol files simply by opening a panel.
  const [manifest, profile, queue, ledger, artifacts, observations] = await Promise.all([
    readDesignManifest(paths).catch(() => undefined), readProfileDocument(paths).catch(() => null),
    readHarnessQueue(paths, now), readCalibration(paths), listDir(paths.artifactsDir),
    listDir(paths.shared + '/observations')
  ]);
  const metrics = {
    cards: manifest === undefined ? null : manifest?.cards?.length ?? 0,
    profile: !profile || profile.status === 'invalid' ? null : profile.profile.entries.filter(e=>e.status==='active').length,
    queued: queue.tasks.filter(t=>t?.status==='queued').length,
    misses: ledger.filter(r=>r.kind==='miss').length,
    jobs: artifacts.filter(f=>/^code-\d+$/.test(f)).length,
    observations: observations.filter(f=>/^obs-.*\.json$/.test(f)).length
  };
  const round = { name: basename(root), revision: state.revision ?? 0, iteration: state.iteration, ...catalog, metrics };
  if (!spec || phase === 'intake') return { ...round, phase, next: snapshot.nextAction, insights: await readInsights(paths) };
  const { workspace, ...board } = await readBoard(root, options, now, snapshot);
  return {
    ...round, ...board,
    issues: [
      ...(snapshot.validation?.errors.map(e => e.message) ?? []),
      ...(prereview?.value.gate.errors ?? []), ...(audit?.value.gate.errors ?? [])
    ],
    items: spec.criteria.map(({ id, dimension, statement, verify, ruleId, weight }) => ({
      id, dimension, statement, verify, ruleId, weight,
      checks: (audit?.value.checks ?? []).filter(c => c.criterionId === id)
        .map(({ result, family, evidence, evidenceFiles }) => ({ result, family, evidence, evidenceFiles }))
    }))
  };
}
