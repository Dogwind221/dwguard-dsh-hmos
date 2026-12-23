import type { Options } from './config.js';
import type { SharedState } from './model.js';
import { optionalInt } from './tools/args.js';
import { fail } from './result.js';

export function usage(state: SharedState) {
  return { rounds: state.budgetAudits ?? state.roundAudits ?? 0, tokens: state.auditTokens ?? 0 };
}

export function charge(state: SharedState, args: Record<string, unknown>) {
  const { rounds, tokens } = usage(state);
  // Hosts without a usage meter pay one budget unit per UTF-8 byte of the audit submission.
  const estimated = args.tokensUsed == null;
  const cost = estimated ? Buffer.byteLength(JSON.stringify(args)) :
    optionalInt(args, 'tokensUsed', 0, 'dwguard_audit', 1, Number.MAX_SAFE_INTEGER);
  return { rounds: rounds + 1, tokens: tokens + cost, source: estimated ? 'estimated' as const : 'reported' as const };
}

export function atLimit(value: {rounds: number; tokens: number}, options: Options) {
  return value.rounds >= options.maxAuditRounds || value.tokens >= options.maxAuditTokens;
}

export function budgetStop(state: SharedState, options: Options) {
  const used = usage(state);
  if (!atLimit(used, options)) return;
  return fail(`本轮审计预算已用尽，达到上限（${used.rounds}/${options.maxAuditRounds} 轮，${used.tokens}/${options.maxAuditTokens} tokens）。`, {
    next: '停止自动返工，请人工复核任务与证据。必要时由负责人调整预算。'
  });
}
