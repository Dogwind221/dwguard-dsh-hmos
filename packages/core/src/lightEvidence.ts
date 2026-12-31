/**
 * Light-audit structured evidence verification (1.2.1).
 *
 * This is deliberately narrower than a semantic test runner. It checks the
 * facts DwGuard can establish from the scanned bytes: the file/line/quote and
 * the expected-vs-actual pair. `static_analysis` can be `verified`; a reviewer
 * judgement remains `reviewed`; missing or mismatched evidence stays visible.
 */
import { grounded } from './sourceFacts.js';
import type { Check, EvidenceLevel, StructuredEvidence } from './model.js';

export interface LightEvidenceInspection {
  readonly level: EvidenceLevel;
  readonly reasons: readonly string[];
  readonly facts: readonly string[];
}

const collapsed = (value: string): string => value.replace(/\s+/g, ' ').trim();
const pathKey = (value: string): string => value.replaceAll('\\', '/').replace(/^\.\//, '');

/** Human-readable form kept in Check.evidence for existing reports. */
export function formatStructuredEvidence(evidence: StructuredEvidence): string {
  return `${evidence.file}:${evidence.line} \`${evidence.quote}\` — expected=${evidence.expected} actual=${evidence.actual} source=${evidence.source}`;
}

/**
 * Check one light-audit result. The source bytes are already the scanned
 * bytes (or the caller should reject a stale scan before calling this).
 */
export function inspectLightEvidence(
  check: Check,
  sourceText: string,
  taskFile: string,
  sourceSha256: string
): LightEvidenceInspection {
  if (check.result === 'fail') {
    return { level: 'failed', reasons: ['审计结论为 failed。'], facts: [] };
  }
  if (check.result === 'unverified') {
    return { level: 'unverified', reasons: ['审计结论为 unverified。'], facts: [] };
  }
  if (check.result !== 'pass') {
    return { level: 'unverified', reasons: [`未知审计结论：${String(check.result)}。`], facts: [] };
  }
  const evidence = check.structuredEvidence;
  if (evidence === undefined) {
    return {
      level: 'unverified',
      reasons: ['轻量审计的 pass 必须附结构化证据对象（file/line/quote/expected/actual/source）。'],
      facts: []
    };
  }
  const reasons: string[] = [];
  const facts: string[] = [];
  const fail = (reason: string): LightEvidenceInspection => ({ level: 'unverified', reasons: [...reasons, reason], facts });
  if (pathKey(evidence.file) !== pathKey(taskFile)) {
    reasons.push(`证据文件 ${evidence.file} 不是本次扫描的 ${taskFile}。`);
  }
  if (evidence.sha256 !== undefined && evidence.sha256.toLowerCase() !== sourceSha256.toLowerCase()) {
    reasons.push('证据 sha256 与当前扫描源码不一致，证据属于旧版本。');
  }
  const lines = sourceText.split(/\r?\n/);
  if (!Number.isInteger(evidence.line) || evidence.line < 1 || evidence.line > lines.length) {
    return fail(`行号 ${String(evidence.line)} 超出当前文件范围（1–${lines.length}）。`);
  }
  const line = lines[evidence.line - 1] ?? '';
  if (collapsed(evidence.quote).length === 0) {
    return fail('证据 quote 不能为空。');
  }
  if (!collapsed(line).includes(collapsed(evidence.quote))) {
    return fail(`第 ${evidence.line} 行不包含 quote「${evidence.quote}」。`);
  }
  if (collapsed(evidence.expected).length === 0 || collapsed(evidence.actual).length === 0) {
    return fail('结构化证据的 expected 和 actual 都不能为空。');
  }
  facts.push(`file=${pathKey(evidence.file)}`, `line=${evidence.line}`, `quote=${evidence.quote}`);
  if (evidence.expected !== evidence.actual) {
    return {
      level: 'failed',
      reasons: [...reasons, `expected「${evidence.expected}」与 actual「${evidence.actual}」不一致。`],
      facts
    };
  }
  if (reasons.length > 0) return fail('结构化证据未通过机器核对。');
  if (evidence.source === 'static_analysis') {
    // A static claim must at least point at source that contains the stated
    // actual value. This still does not prove runtime behaviour on a device.
    if (!grounded(sourceText, evidence.line, evidence.quote, evidence.actual)) {
      return fail(`第 ${evidence.line} 行的代码引用不包含独立的 actual「${evidence.actual}」，不能把 static_analysis 标为 Verified。`);
    }
    return { level: 'verified', reasons: ['文件、行号、quote、expected/actual 均与当前源码核对一致。'], facts };
  }
  if (evidence.source === 'review' || evidence.source === 'manual') {
    return { level: 'reviewed', reasons: ['位置与 expected/actual 已核对；语义判断仍来自审计者。'], facts };
  }
  return {
    level: 'unverified',
    reasons: [`轻量模式不能重放 ${evidence.source} 证据；请用 review/manual，或改走完整流程。`],
    facts
  };
}

/**
 * Four-state label for a full delivery check. A machine-recomputed assertion or
 * a hashed evidence file/observation is `verified`; a pass with only a
 * reviewer statement is `reviewed`. The existing CheckResult stays unchanged
 * for backward compatibility.
 */
export function deriveEvidenceLevel(check: Check): EvidenceLevel {
  if (check.evidenceLevel !== undefined) return check.evidenceLevel;
  if (check.result === 'fail' || check.assertionVerdict === 'fail') return 'failed';
  if (check.result === 'unverified') return 'unverified';
  if (
    check.assertionVerdict === 'pass' ||
    (check.evidenceFiles?.length ?? 0) > 0 ||
    check.measurement?.observationRef !== undefined
  ) {
    return 'verified';
  }
  return 'reviewed';
}
