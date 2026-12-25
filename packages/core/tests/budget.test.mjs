// 1.2.1: budget totals must show whether tokens were reported, estimated or legacy-unknown.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyState } from '../lib/model.js';
import { budgetResetPatch, budgetStatePatch, charge, usage } from '../lib/budget.js';

const now = '2026-12-25T00:00:00.000Z';

test('charge separates host-reported tokens from UTF-8 byte estimates', () => {
  const state = emptyState(now);
  const first = charge(state, { checks: [] });
  assert.equal(first.source, 'estimated');
  assert.ok(first.estimated > 0);
  assert.equal(first.reported, 0);
  const afterEstimate = { ...state, ...budgetStatePatch(first) };
  const second = charge(afterEstimate, { checks: [], tokensUsed: 123 });
  assert.equal(second.source, 'reported');
  assert.equal(second.reported, 123);
  assert.equal(second.estimated, first.estimated);
  assert.equal(second.unknown, 0);
  assert.equal(second.rounds, 2);
  assert.equal(second.reportedRounds, 1);
  assert.equal(second.estimatedRounds, 1);
  assert.equal(usage({ ...afterEstimate, ...budgetStatePatch(second) }).tokens, second.tokens);
});

test('legacy totals without provenance remain explicitly unknown', () => {
  const state = { ...emptyState(now), auditTokens: 500, budgetAudits: 3 };
  assert.deepEqual(usage(state).unknown, 500);
  assert.equal(usage(state).unknownRounds, 3);
  const next = charge(state, { checks: [], tokensUsed: 10 });
  assert.equal(next.reported, 10);
  assert.equal(next.unknown, 500);
  assert.equal(next.rounds, 4);
});

test('budget reset clears all provenance buckets', () => {
  const state = { ...emptyState(now), budgetAudits: 2, auditTokens: 300, auditTokensReported: 100, auditTokensEstimated: 200 };
  const reset = { ...state, ...budgetResetPatch() };
  const used = usage(reset);
  assert.equal(used.tokens, 0);
  assert.equal(used.reported, 0);
  assert.equal(used.estimated, 0);
  assert.equal(used.unknown, 0);
});
