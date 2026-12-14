import { basename } from 'node:path';
import { collectSnapshot, readBoard, resolvePaths } from '@dwguard/hmos-core';
import { RULES } from '@dwguard/hmos-core/rules.js';
import { DIMENSION_LABELS } from '@dwguard/hmos-core/model.js';

export const catalog = {
  labels: DIMENSION_LABELS,
  rules: RULES.map(({ id, title, dimension, verify, severity, aliases, source }) =>
    ({ id, title, dimension, verify, severity, aliases, source }))
};

export async function dashboard(root, options) {
  const now = new Date().toISOString();
  const snapshot = await collectSnapshot(resolvePaths(root, options.sharedDir), options, now);
  const { state, phase, spec, audit, prereview } = snapshot;
  const round = { name: basename(root), revision: state.revision ?? 0, iteration: state.iteration, ...catalog };
  if (!spec || phase === 'intake') return { ...round, phase, next: snapshot.nextAction };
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
