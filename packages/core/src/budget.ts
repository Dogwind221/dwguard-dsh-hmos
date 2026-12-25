import type { Options } from './config.js';
import type { SharedState } from './model.js';
import { optionalInt } from './tools/args.js';
import { fail } from './result.js';

/** Token accounting split by provenance (1.2.1). */
export interface BudgetUsage {
  readonly rounds: number;
  readonly tokens: number;
  /** Host-reported actual tokens. */
  readonly reported: number;
  /** UTF-8 byte estimates used when the host supplied no counter. */
  readonly estimated: number;
  /** Legacy ledger value whose provenance was never recorded. */
  readonly unknown: number;
  readonly reportedRounds: number;
  readonly estimatedRounds: number;
  readonly unknownRounds: number;
}

/** A charge result also carries the fields persisted by the audit tool. */
export interface BudgetCharge extends BudgetUsage {
  readonly source: 'reported' | 'estimated';
  readonly added: number;
}

export function usage(state: SharedState): BudgetUsage {
  const rounds = state.budgetAudits ?? state.roundAudits ?? 0;
  const tokens = state.auditTokens ?? 0;
  const reported = state.auditTokensReported ?? 0;
  const estimated = state.auditTokensEstimated ?? 0;
  const reportedRounds = state.auditTokenRoundsReported ?? 0;
  const estimatedRounds = state.auditTokenRoundsEstimated ?? 0;
  return {
    rounds,
    tokens,
    reported,
    estimated,
    unknown: Math.max(0, tokens - reported - estimated),
    reportedRounds,
    estimatedRounds,
    unknownRounds: Math.max(0, rounds - reportedRounds - estimatedRounds)
  };
}

export function charge(state: SharedState, args: Record<string, unknown>): BudgetCharge {
  const previous = usage(state);
  // Hosts without a usage meter pay one budget unit per UTF-8 byte of the audit submission.
  const estimated = args.tokensUsed == null;
  const cost = estimated ? Buffer.byteLength(JSON.stringify(args)) :
    optionalInt(args, 'tokensUsed', 0, 'dwguard_audit', 1, Number.MAX_SAFE_INTEGER);
  return {
    ...previous,
    rounds: previous.rounds + 1,
    tokens: previous.tokens + cost,
    reported: previous.reported + (estimated ? 0 : cost),
    estimated: previous.estimated + (estimated ? cost : 0),
    reportedRounds: previous.reportedRounds + (estimated ? 0 : 1),
    estimatedRounds: previous.estimatedRounds + (estimated ? 1 : 0),
    source: estimated ? 'estimated' as const : 'reported' as const,
    added: cost
  };
}

/** State fields written after every charged audit. */
export function budgetStatePatch(value: BudgetUsage): Pick<
  SharedState,
  | 'budgetAudits'
  | 'auditTokens'
  | 'auditTokensReported'
  | 'auditTokensEstimated'
  | 'auditTokenRoundsReported'
  | 'auditTokenRoundsEstimated'
> {
  return {
    budgetAudits: value.rounds,
    auditTokens: value.tokens,
    auditTokensReported: value.reported,
    auditTokensEstimated: value.estimated,
    auditTokenRoundsReported: value.reportedRounds,
    auditTokenRoundsEstimated: value.estimatedRounds
  };
}

/** Reset all provenance fields when a confirmed round starts a new budget. */
export function budgetResetPatch(): Pick<
  SharedState,
  | 'budgetAudits'
  | 'auditTokens'
  | 'auditTokensReported'
  | 'auditTokensEstimated'
  | 'auditTokenRoundsReported'
  | 'auditTokenRoundsEstimated'
> {
  return {
    budgetAudits: 0,
    auditTokens: 0,
    auditTokensReported: 0,
    auditTokensEstimated: 0,
    auditTokenRoundsReported: 0,
    auditTokenRoundsEstimated: 0
  };
}

export function atLimit(value: {rounds: number; tokens: number}, options: Options) {
  return value.rounds >= options.maxAuditRounds || value.tokens >= options.maxAuditTokens;
}

export function budgetStop(state: SharedState, options: Options) {
  const used = usage(state);
  if (!atLimit(used, options)) return;
  return fail(`本轮审计预算已用尽，达到上限（${used.rounds}/${options.maxAuditRounds} 轮，${used.tokens}/${options.maxAuditTokens} tokens；宿主上报 ${used.reported}，估算 ${used.estimated}，未知 ${used.unknown}）。`, {
    next: '停止自动返工，请人工复核任务与证据。必要时由负责人调整预算。'
  });
}
