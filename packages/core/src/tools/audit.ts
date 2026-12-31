import { withFileLock } from '../lockfile.js';
import { charge, atLimit, budgetStop, budgetStatePatch } from '../budget.js';
import { analyzeImpact, saveBaseline } from '../impact.js';
import { brief, writeInsights } from '../insights.js';
import { scanWorkspace } from '../scan.js';
import { lightAudit } from '../packet.js';
import { requiredInt, requiredLiteral } from './args.js';
import { verifiedLogs, sourceStamp } from '../verification.js';
/**
 * `dwguard_audit` — the independent delivery audit and its two exits.
 *
 * Pass, request rework, or stop for human review once the budget is exhausted.
 *
 * @module dwguard-hmos-core/tools/audit
 */

import type { ToolDefinition, ToolRunContext } from '../contract.js';
import { resolve } from 'node:path';

import type { Options } from '../config.js';
import type { HostServices } from '../contract.js';
import type { SharedPaths } from '../paths.js';
import type { AestheticProfile } from '../aesthetic.js';
import { AREA_LABELS, findProfileEntry, readProfile, valueLabel } from '../aesthetic.js';
import { readCompareResults } from '../baseline.js';
import { DesignLibraryError, designCardTokenSummary, inheritedAntiPatterns, readDesignManifest } from '../design.js';
import type { DesignCard, DesignReworkSuggestion } from '../design.js';
import { clearDesignReworkQueue, writeDesignReworkQueue } from '../design.js';
import { appendOutboxDsh } from '../dispatch.js';
import { appendCalibration, dimensionVerdicts } from '../calibration.js';
import { parseActualInput } from '../actual.js';
import { collectDeviceEvidence } from '../device.js';
import { readObservation } from '../observation.js';
import { EvidenceError, missingEvidence, writeEvidenceBundle } from '../evidence.js';
import { DIMENSIONS, DIMENSION_LABELS, EVIDENCE_KINDS, EVIDENCE_SOURCES, SCREEN_FAMILIES } from '../model.js';
import type { Check, EvidenceRef, StructuredEvidence, TaskPack } from '../model.js';
import { deriveEvidenceLevel, formatStructuredEvidence } from '../lightEvidence.js';
import { displayPath } from '../paths.js';
import { readTextOrNull } from '../util/fs.js';
import { clearAuditProgress } from '../progress.js';
import { fail, ok, presentCall, renderResult, RESULT_SCHEMA, type ToolResult } from '../result.js';
import type {
  AestheticAuditRef,
  AestheticAuditSummary,
  AuditReport,
  CheckInput,
  DesignAntiPatternAuditRef,
  DesignAuditRef,
  DesignAuditSummary,
  DesignPrincipleAuditRef,
  FindingInput
} from '../review.js';
import {
  applyAssertionVerdicts,
  applyRequiredEvidenceVerdicts,
  gateDelivery,
  normalizeChecks,
  normalizeFindings,
  renderAcceptanceMarkdown,
  renderAuditMarkdown,
  renderReworkMarkdown,
  summarizeCoverage,
  summarizeDimensions
} from '../review.js';
import { ensureShared } from '../scaffold.js';
import { nextIndex, readState, updateState } from '../state.js';
import { writeTextAtomic } from '../util/fs.js';
import { nowIso, table } from '../util/md.js';
import { inline, truncate } from '../util/md.js';
import {
  arrayOfRecords,
  asRecord,
  optionalEnum,
  optionalString,
  optionalStringArray,
  requiredEnum,
  requiredString
} from './args.js';
import { pathsOf, requireSpec } from './common.js';

const TOOL = 'dwguard_audit';
const RESULTS = ['pass', 'fail', 'unverified'] as const;
const SEVERITIES = ['blocker', 'major', 'minor'] as const;
const REVIEW_DIMENSIONS = [...DIMENSIONS, 'architecture'] as const;
const FINDING_STATUSES = ['open', 'dismissed', 'fixed'] as const;

function parseStructuredEvidence(item: Record<string, unknown>, label: string): StructuredEvidence {
  const file = requiredString(item, 'file', label, 300);
  const line = requiredInt(item, 'line', label, 1_000_000);
  if (line < 1) throw new Error(`${label}: \`line\` 必须是正整数。`);
  const quote = requiredString(item, 'quote', label, 500);
  const expected = requiredLiteral(item, 'expected', label, 500);
  const actual = requiredLiteral(item, 'actual', label, 500);
  const source = requiredEnum(item, 'source', EVIDENCE_SOURCES, label);
  const sha256 = optionalString(item, 'sha256', label, 64);
  if (sha256 !== undefined && !/^[a-f0-9]{64}$/i.test(sha256)) {
    throw new Error(`${label}: \`sha256\` 必须是 64 位十六进制摘要。`);
  }
  return {
    file,
    line,
    quote,
    expected,
    actual,
    source,
    ...(sha256 === undefined ? {} : { sha256 })
  };
}

function parseEvidenceRefs(item: Record<string, unknown>, label: string): EvidenceRef[] | undefined {
  if (item['evidenceRefs'] === undefined || item['evidenceRefs'] === null) return undefined;
  const rows = arrayOfRecords(item, 'evidenceRefs', label, 16);
  return rows.map((row, index) => ({
    path: requiredString(row, 'path', `${label}.evidenceRefs[${index}]`, 300),
    kind: requiredEnum(row, 'kind', EVIDENCE_KINDS, `${label}.evidenceRefs[${index}]`),
    ...(optionalString(row, 'description', `${label}.evidenceRefs[${index}]`, 300) === undefined
      ? {}
      : { description: optionalString(row, 'description', `${label}.evidenceRefs[${index}]`, 300) })
  }));
}

function parseChecks(raw: Record<string, unknown>): CheckInput[] {
  const rows = arrayOfRecords(raw, 'checks', TOOL, 128);
  if (rows.length === 0) {
    throw new Error(`${TOOL}: \`checks\` 不能为空；每条 must 判据都需要一条检查记录。`);
  }
  return rows.map((item, index) => {
    const label = `${TOOL}.checks[${index}]`;
    let parsedActual;
    try {
      parsedActual = parseActualInput(item['actual']);
    } catch (error) {
      throw new Error(`${label}.actual：${error instanceof Error ? error.message : String(error)}`);
    }
    let evidence = '';
    let structuredEvidence: StructuredEvidence | undefined;
    const rawEvidence = item['evidence'];
    if (typeof rawEvidence === 'string') {
      evidence = optionalString(item, 'evidence', label, 2000) ?? '';
    } else if (rawEvidence !== undefined && rawEvidence !== null) {
      structuredEvidence = parseStructuredEvidence(asRecord(rawEvidence, label), `${label}.evidence`);
      evidence = formatStructuredEvidence(structuredEvidence);
    } else if (rawEvidence === null) {
      evidence = '';
    }
    return {
      criterionId: requiredString(item, 'criterionId', label, 40),
      result: requiredEnum(item, 'result', RESULTS, label),
      evidence,
      ...(structuredEvidence === undefined ? {} : { structuredEvidence }),
      note: optionalString(item, 'note', label, 600),
      evidenceFiles: optionalStringArray(item, 'evidenceFiles', label, 8),
      evidenceRefs: parseEvidenceRefs(item, label),
      ...parsedActual,
      device: optionalString(item, 'device', label, 200),
      family: optionalEnum(item, 'family', SCREEN_FAMILIES, label),
      profileRef: optionalString(item, 'profileRef', label, 40),
      designRefs: optionalStringArray(item, 'designRefs', label, 8),
      antiPatternRefs: optionalStringArray(item, 'antiPatternRefs', label, 8),
      principleRefs: optionalStringArray(item, 'principleRefs', label, 8)
    };
  });
}

/** Validate a uiassert evidence file; null means "the assertion passed". */
async function validateUiAssertEvidence(_paths: SharedPaths, file: string): Promise<string | null> {
  const raw = await readTextOrNull(file);
  if (raw === null) return '文件不存在或不可读';
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    if (Array.isArray(value['results'])) {
      const rows = value['results'].filter((row): row is Record<string, unknown> => typeof row === 'object' && row !== null);
      const failed = rows.filter((row) => row['passed'] !== true);
      if (failed.length > 0) return `matrix 中有 ${String(failed.length)} 台未通过`;
      if (value['passed'] !== true) return 'matrix 的 passed 不为 true';
      return null;
    }
    if (value['passed'] === true) return null;
    return 'passed 不为 true（断言未通过）';
  } catch {
    return '不是合法 JSON';
  }
}

function parseFindings(raw: Record<string, unknown>): FindingInput[] {  if (raw['findings'] === undefined || raw['findings'] === null) return [];
  const rows = arrayOfRecords(raw, 'findings', TOOL, 48);
  return rows.map((item, index) => {
    const label = `${TOOL}.findings[${index}]`;
    return {
      id: optionalString(item, 'id', label, 40),
      dimension: requiredEnum(item, 'dimension', REVIEW_DIMENSIONS, label),
      severity: requiredEnum(item, 'severity', SEVERITIES, label),
      title: requiredString(item, 'title', label, 200),
      evidence: requiredString(item, 'evidence', label, 2000),
      ruleId: optionalString(item, 'ruleId', label, 60),
      criterionId: optionalString(item, 'criterionId', label, 40),
      suggestion: optionalString(item, 'suggestion', label, 600),
      status: optionalEnum(item, 'status', FINDING_STATUSES, label)
    };
  });
}

function coverageLine(coverage: ReturnType<typeof summarizeCoverage>): string {
  const parts = [`must 判据 ${coverage.passed}/${coverage.total} 通过`];
  if (coverage.failed > 0) parts.push(`${coverage.failed} 未通过`);
  if (coverage.unverified > 0) parts.push(`${coverage.unverified} 未验证`);
  if (coverage.missing.length > 0) parts.push(`${coverage.missing.length} 未覆盖`);
  if (coverage.evidence !== undefined) {
    parts.push(`证据类型 ${coverage.evidence.satisfied}/${coverage.evidence.required}`);
  }
  return parts.join(' · ');
}

/** Resolve every `profileRef` named by the pack/checks into a report entry. */
function collectAestheticRefs(
  pack: TaskPack,
  checks: readonly Check[],
  profile: AestheticProfile
): AestheticAuditRef[] {
  const refs = new Map<string, AestheticAuditRef>();
  const add = (criterionId: string, profileRef: string): void => {
    if (refs.has(profileRef)) return;
    const entry = findProfileEntry(profile, profileRef);
    refs.set(profileRef, {
      criterionId,
      profileRef,
      status: entry === undefined ? 'missing' : entry.status,
      ...(entry === undefined
        ? {}
        : { decision: entry.decision, area: AREA_LABELS[entry.area], value: valueLabel(entry.value) })
    });
  };
  for (const criterion of pack.criteria) {
    if (criterion.profileRef !== undefined && criterion.profileRef.length > 0) add(criterion.id, criterion.profileRef);
  }
  for (const check of checks) {
    if (check.profileRef !== undefined && check.profileRef.length > 0) add(check.criterionId, check.profileRef);
  }
  return [...refs.values()];
}

/** Resolve every `designRef` named by the pack/checks into a report entry. */
function collectDesignRefs(
  pack: TaskPack,
  checks: readonly Check[],
  design: ReadonlyMap<string, DesignCard> | undefined
): DesignAuditRef[] {
  const refs = new Map<string, DesignAuditRef>();
  const add = (criterionId: string, designRef: string): void => {
    if (refs.has(designRef)) return;
    const card = design?.get(designRef);
    refs.set(designRef, {
      criterionId,
      designRef,
      status: card === undefined ? 'missing' : card.status,
      ...(card === undefined
        ? {}
        : {
            title: card.title,
            license: card.source.license,
            tokens: designCardTokenSummary(card)
          })
    });
  };
  for (const criterion of pack.criteria) {
    for (const ref of criterion.designRefs ?? []) add(criterion.id, ref);
  }
  for (const check of checks) {
    for (const ref of check.designRefs ?? []) add(check.criterionId, ref);
  }
  return [...refs.values()];
}

/** Resolve every effective anti-pattern ref into a report entry (0.6.4/0.6.5). */
function collectAntiPatternRefs(
  pack: TaskPack,
  checks: readonly Check[],
  design: ReadonlyMap<string, DesignCard> | undefined
): DesignAntiPatternAuditRef[] {
  const refs = new Map<string, DesignAntiPatternAuditRef>();
  const add = (
    criterionId: string,
    antiPatternRef: string,
    source: 'explicit' | 'inherited',
    inheritedFrom?: string
  ): void => {
    const current = refs.get(antiPatternRef);
    if (current?.source === 'explicit' && source === 'inherited') return;
    const card = design?.get(antiPatternRef);
    refs.set(antiPatternRef, {
      criterionId,
      antiPatternRef,
      status: card === undefined ? 'missing' : card.status,
      ...(card === undefined ? {} : { title: card.title }),
      source,
      ...(inheritedFrom === undefined ? {} : { inheritedFrom })
    });
  };
  for (const criterion of pack.criteria) {
    for (const ref of criterion.antiPatternRefs ?? []) add(criterion.id, ref, 'explicit');
    for (const designRef of criterion.designRefs ?? []) {
      for (const ref of inheritedAntiPatterns(design?.get(designRef))) add(criterion.id, ref, 'inherited', designRef);
    }
  }
  for (const check of checks) {
    for (const ref of check.antiPatternRefs ?? []) add(check.criterionId, ref, 'explicit');
    for (const designRef of check.designRefs ?? []) {
      for (const ref of inheritedAntiPatterns(design?.get(designRef))) add(check.criterionId, ref, 'inherited', designRef);
    }
  }
  return [...refs.values()];
}

/** Resolve every `principleRef` named by the pack/checks into a report entry (0.6.7). */
function collectPrincipleRefs(
  pack: TaskPack,
  checks: readonly Check[],
  design: ReadonlyMap<string, DesignCard> | undefined
): DesignPrincipleAuditRef[] {
  const refs = new Map<string, DesignPrincipleAuditRef>();
  const add = (criterionId: string, principleRef: string): void => {
    if (refs.has(principleRef)) return;
    const card = design?.get(principleRef);
    refs.set(principleRef, {
      criterionId,
      principleRef,
      status: card === undefined ? 'missing' : card.status,
      ...(card === undefined
        ? {}
        : {
            title: card.title,
            ...((card.proxies?.length ?? 0) === 0 ? {} : { proxies: card.proxies?.slice(0, 2).join('；') })
          })
    });
  };
  for (const criterion of pack.criteria) {
    for (const ref of criterion.principleRefs ?? []) add(criterion.id, ref);
  }
  for (const check of checks) {
    for (const ref of check.principleRefs ?? []) add(check.criterionId, ref);
  }
  return [...refs.values()];
}

/**
 * Targeted retrieval suggestions for the next brief: one per failed aesthetic
 * criterion (0.6.3 F). This is what turns B's rejection into A's next query.
 */
function buildReworkSuggestions(pack: TaskPack, checks: readonly Check[]): DesignReworkSuggestion[] {
  const suggestions: DesignReworkSuggestion[] = [];
  for (const criterion of pack.criteria) {
    if (criterion.dimension !== 'aesthetic') continue;
    const own = checks.filter((check) => check.criterionId === criterion.id);
    const failed = own.length === 0 || own.some((check) => check.result !== 'pass');
    if (!failed) continue;
    suggestions.push({
      criterionId: criterion.id,
      query: truncate(inline(criterion.statement), 60),
      refs: criterion.designRefs ?? []
    });
    if (suggestions.length >= 3) break;
  }
  return suggestions;
}

/**
 * Create the `dwguard_audit` tool.
 * @param options - resolved plugin options.
 * @param ctx - injected host services.
 */
export function createAuditTool(options: Options, ctx: HostServices): ToolDefinition<unknown, ToolResult> {
  return {
    name: 'dwguard_audit',
    description:
      'Record the external delivery audit: one check per acceptance criterion with the evidence you gathered yourself (screenshot path, layout tree, log excerpt, measurement) plus any extra findings. ' +
      'The gate needs every must criterion checked, all four dimensions assessed, and no open blocker/major finding. ' +
      'Use a fresh reviewer with only the review packet. On budget exhaustion, stop and ask a human. For a lightScan use one L-01 check. ' +
      '绝不把 DevEco Code 的自验证结论当作唯一依据。',
    parameters: {
      lightScan: {type:'integer', minimum:1, description:'轻量扫描编号。只审计一次 L-01，不修改完整任务状态。'},
      tokensUsed: {type:'integer', minimum:1, description:'自上次审计以来执行及审计消耗的增量 token 数。缺省按审计提交 UTF-8 字节数估算。'},
      checks: {
        type: 'array',
        required: true,
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            criterionId: { type: 'string', required: true, description: '任务包里的判据 ID。' },
            result: {
              type: 'string',
              required: true,
              enum: [...RESULTS],
              description: 'pass / fail / unverified（unverified 不能用于 must 判据）。'
            },
            evidence: {
              required: true,
              description:
                '你独立取得的证据。普通审计可写命令输出/截图路径/布局树/测量；轻量审计必须用结构化对象，' +
                '包含 file、line、quote、expected、actual、source。空泛的 "Looks good" 不能作为 pass 依据。',
              oneOf: [
                { type: 'string' },
                {
                  type: 'object',
                  additionalProperties: false,
                  properties: {
                    file: { type: 'string', required: true, description: '相对工作区的源文件。' },
                    line: { type: 'integer', required: true, minimum: 1, description: '1-based 行号。' },
                    quote: { type: 'string', required: true, description: '该行中可核对的原始引用文本。' },
                    expected: { type: 'string', required: true, description: '任务要求的值。' },
                    actual: { type: 'string', required: true, description: '当前源码中的实际值。' },
                    source: {
                      type: 'string',
                      required: true,
                      enum: [...EVIDENCE_SOURCES],
                      description: 'static_analysis 可由工具重算；review/manual 只算 Reviewed；runtime/test 需要完整流程。'
                    },
                    sha256: { type: 'string', description: '可选：扫描时的源码 sha256，必须与当前扫描一致。' }
                  }
                }
              ]
            },
            actual: {
              description:
                '实测值（可选但带 assertion 的判据必须给）。优先结构化：{ value, unit?, samples?, aggregation? }；' +
                '性能给 samples + max/p95/mean，禁止从自由文本提取第一个数字。字符串只用于文本断言。',
              oneOf: [
                { type: 'string' },
                {
                  type: 'object',
                  properties: {
                    value: { oneOf: [{ type: 'string' }, { type: 'number' }] },
                    unit: { type: 'string' },
                    samples: { type: 'array', items: { type: 'number' } },
                    aggregation: { type: 'string', enum: ['max', 'p95', 'mean'] },
                    observationRef: { type: 'string' }
                  },
                  additionalProperties: false
                }
              ]
            },
            device: { type: 'string', description: '取证设备序列号（matrix 模式必填）。' },
            family: {
              type: 'string',
              enum: [...SCREEN_FAMILIES],
              description: '屏幕族：phone / widefold / foldable / triplefold（matrix 模式必填）。'
            },
            profileRef: {
              type: 'string',
              description:
                '审美档案 ID（如 `AES-RADIUS-01`，0.6.1）。引用不存在或已 superseded 的档案会被闸门拒绝；档案值会渲染进审计与验收报告。'
            },
            designRefs: {
              type: 'array',
              items: { type: 'string' },
              description:
                '设计参考卡 ID（0.6.2，如 `DSG-0007`）。引用不存在或已 block 的卡片会被闸门拒绝；报告渲染「参考对照」。'
            },
            antiPatternRefs: {
              type: 'array',
              items: { type: 'string' },
              description:
                '反模式卡 ID（0.6.4，如 `AP-0001`）。引用不存在或已 block 的反模式会被闸门拒绝；报告渲染「反模式对照」。'
            },
            principleRefs: {
              type: 'array',
              items: { type: 'string' },
              description:
                '设计原则卡 ID（0.6.7，如 `PR-0001`）。只做方向/对照；引用不存在或已 block 的原则会被拒绝，报告渲染「原则对照」。'
            },
            evidenceFiles: {
              type: 'array',
              items: { type: 'string' },
              description:
                '支撑这条结论的文件，写相对 `.shared/` 的路径（截图 / 布局树 / 日志）。工具会校验存在、复制进 artifacts/audit-<n>/evidence/ 并记 sha256；文件缺失时整次审计不落盘。'
            },
            evidenceRefs: {
              type: 'array',
              description:
                '可选：给 evidenceFiles 里的文件标类型（0.9.6）。requiredEvidence 只认这里声明的类型；路径必须同时在 evidenceFiles 中。',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  path: { type: 'string', required: true, description: '相对 `.shared/` 的证据路径，必须同时出现在 evidenceFiles。' },
                  kind: {
                    type: 'string',
                    required: true,
                    enum: [...EVIDENCE_KINDS],
                    description: '证据类型；screenshot_before/after 只用于有视觉变更的判据。'
                  },
                  description: { type: 'string', description: '这条证据证明了什么（可选）。' }
                }
              }
            },
            note: { type: 'string', description: '补充说明（可选）。' }
          }
        },
        description: '逐条判据的检查记录。'
      },
      findings: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            id: { type: 'string', description: '如 `R-01`。' },
            dimension: { type: 'string', required: true, enum: [...REVIEW_DIMENSIONS] },
            severity: { type: 'string', required: true, enum: [...SEVERITIES] },
            title: { type: 'string', required: true },
            evidence: { type: 'string', required: true },
            ruleId: { type: 'string', description: '如 `DW-A11Y-01`。' },
            criterionId: { type: 'string' },
            suggestion: { type: 'string' },
            status: {
              type: 'string',
              enum: [...FINDING_STATUSES],
              description: '默认 open；只有确实复核过才可置 fixed/dismissed。'
            }
          }
        },
        description: '判据之外的问题（可选）。'
      },
      note: { type: 'string', description: '审计说明：覆盖了哪些状态/机型/字体档。' }
    },
    output: { schema: RESULT_SCHEMA, render: renderResult },
    async execute(rawArgs: unknown, exec: ToolRunContext): Promise<ToolResult> {
      const args = asRecord(rawArgs, TOOL);
      const paths = await pathsOf(exec, { options, ctx }, TOOL);
      return withFileLock(paths.shared + '/.audit.lock', async () => {
        if (args.lightScan !== undefined) {
          return lightAudit(paths, requiredInt(args, 'lightScan', TOOL, Number.MAX_SAFE_INTEGER),
            normalizeChecks(parseChecks(args)), normalizeFindings(parseFindings(args)));
        }
        const pack = await requireSpec(paths, options, TOOL);
        const policy = options.device;
        const profile = await readProfile(paths);
        const compares = await readCompareResults(paths, pack.specVersion);
        let designCards: Map<string, DesignCard> | undefined;
        try {
          const designManifest = await readDesignManifest(paths);
          if (designManifest !== null) {
            designCards = new Map(designManifest.cards.map((card) => [card.id, card]));
          }
        } catch (error) {
          if (!(error instanceof DesignLibraryError)) throw error;
        }
        const checks = applyRequiredEvidenceVerdicts(
          pack,
          applyAssertionVerdicts(pack, normalizeChecks(parseChecks(args)))
        ).map((check) => ({ ...check, evidenceLevel: deriveEvidenceLevel(check) }));
        const findings = normalizeFindings(parseFindings(args));
        const note = optionalString(args, 'note', TOOL, 2000) ?? '';
        const now = nowIso();
        // 0.6.3 C: hard stop when the round's audit budget is exhausted.
        const budgetState = await readState(paths, now);
        const stop = budgetStop(budgetState, options);
        if (stop) return stop;
        const budget = charge(budgetState, args);
        const verified = await verifiedLogs(paths, pack.specVersion);
        const reviewPacket = await readTextOrNull(paths.artifactsDir + '/review-v' + pack.specVersion + '.json');
        if (reviewPacket && JSON.parse(reviewPacket)?.buildLogs?.stamp !== verified.stamp) {
          return fail('审计包对应的源码已变化，请重新生成独立审计包。');
        }
        const liveScan = await scanWorkspace(paths.workspace);
        const data=await analyzeImpact(paths);
        if (data.impact.stamp!==verified.stamp) return fail('分析期间工程发生变化，请重新扫描。');
        const blockers = [
          ...liveScan.hits.filter(h=>h.severity==='must').map(h=>h.ruleId+' '+h.file+':'+h.line+' '+h.message),
          ...(liveScan.incomplete ?? [])
        ];
        const id = await nextIndex(paths.artifactsDir, 'audit');
        const devices = collectDeviceEvidence(checks).map((device) => {
          const pooled = policy.pool.find((entry) => entry.sn === device.sn);
          return {
            sn: device.sn,
            family: device.family,
            ...(pooled?.apiLevel === undefined ? {} : { apiLevel: pooled.apiLevel }),
            ...(pooled?.kind === undefined ? {} : { kind: pooled.kind })
          };
        });

        // Evidence first: a check that names a file must prove the file exists,
        // and the bundle is written before any verdict can be recorded.
        try {
          const observationErrors: string[] = [];
          for (const check of checks) {
            const ref = check.measurement?.observationRef;
            if (ref === undefined) continue;
            const observation = await readObservation(paths, ref);
            if (observation === null) {
              observationErrors.push(`\`${check.criterionId}\` 的 observationRef \`${ref}\` 不存在或格式不正确。`);
              continue;
            }
            if (check.device !== undefined && observation.device !== undefined && observation.device !== check.device) {
              observationErrors.push(
                `\`${check.criterionId}\` 的 observationRef 属于设备 \`${observation.device}\`，不是声明的 \`${check.device}\`。`
              );
            }
            if (observation.specVersion !== undefined && observation.specVersion !== pack.specVersion) {
              observationErrors.push(
                `\`${check.criterionId}\` 的 observationRef 属于 spec v${observation.specVersion}，不是当前 v${pack.specVersion}。`
              );
            }
            if (observation.action === 'uiassert') {
              const uiFile = observation.files
                .map((file) => file.path)
                .find((file) => /(?:^|\/)uiassert(?:-matrix|-\d+-[^/]+)?\.json$/.test(file));
              if (uiFile === undefined) {
                observationErrors.push(`\`${check.criterionId}\` 的 uiassert observation 没有 uiassert.json。`);
              } else {
                const uiError = await validateUiAssertEvidence(paths, uiFile);
                if (uiError !== null) {
                  observationErrors.push(`\`${check.criterionId}\` 的 uiassert 断言：${uiError}。`);
                }
              }
            }
          }
          if (observationErrors.length > 0) {
            return fail('Observation 校验失败。', {
              detail: observationErrors.map((error) => `- ${error}`).join('\n'),
              next: '重新用采集器（dwguard_deveco screenshot/layout）生成 observation，或改交 evidenceFiles。'
            });
          }
          const missing = await missingEvidence(paths, checks);
          if (missing.length > 0) {
            return fail(`证据文件不存在：${missing.join('、')}。本次审计未记录。`, {
              detail: missing.map((file) => `- \`${file}\``).join('\n'),
              next: '先把证据取到 `.shared/` 下，再重新调用 `dwguard_audit`。'
            });
          }
          const uiAssertErrors: string[] = [];
          for (const check of checks) {
            for (const file of check.evidenceFiles ?? []) {
              if (!/(?:^|\/)uiassert(?:-matrix|-\d+-[^/]+)?\.json$/.test(file)) continue;
              const uiError = await validateUiAssertEvidence(paths, resolve(paths.shared, file));
              if (uiError !== null) uiAssertErrors.push(`\`${check.criterionId}\` 的 \`${file}\`：${uiError}`);
            }
          }
          if (uiAssertErrors.length > 0) {
            return fail('uiassert 证据校验失败。', {
              detail: uiAssertErrors.map((error) => `- ${error}`).join('\n'),
              next: '重新运行失败的 uiassert；只有 passed=true 的 uiassert.json 才能作为通过证据。'
            });
          }
          await writeEvidenceBundle(paths, id, pack.specVersion, checks, now);
        } catch (error) {
          if (error instanceof EvidenceError) return fail(`证据路径非法：${error.message}`);
          throw error;
        }

        if (await sourceStamp(paths) !== verified.stamp || (await readState(paths,now)).specVersion !== pack.specVersion)
          return fail('审计期间工程或任务包发生变化，请重新取证。');
        const manual = gateDelivery(pack, checks, findings, policy, profile, designCards, options.strictEvidence);
        const errors = [...manual.errors, ...verified.errors, ...blockers];
        if (budget.tokens > options.maxAuditTokens) errors.push('审计 token 预算已超出上限。');
        const baseGate = {...manual, pass: manual.pass && errors.length === 0, errors, warnings:[...manual.warnings,...verified.warnings]};
        const failedCompares = compares.filter((compare) => !compare.pass);
        const gate =
          failedCompares.length === 0
            ? baseGate
            : {
                ...baseGate,
                warnings: [
                  ...baseGate.warnings,
                  ...failedCompares.map(
                    (compare) =>
                      `审美基线 compare 未通过（${compare.page} · ${compare.state}，${compare.rows.filter((row) => row.verdict === 'fail').length} 项超差）：若这是用户要求的新设计，需在用户确认后重建基线；否则按回归记为 finding。`
                  )
                ]
              };
        const coverage = summarizeCoverage(pack, checks, policy);
        const dimensions = summarizeDimensions(pack, checks);
        const aestheticRefs = collectAestheticRefs(pack, checks, profile);
        const aesthetic: AestheticAuditSummary = {
          profileRefs: aestheticRefs,
          ...(compares.length === 0 ? {} : { compares })
        };
        const designRefs = collectDesignRefs(pack, checks, designCards);
        const antiPatternRefs = collectAntiPatternRefs(pack, checks, designCards);
        const principleRefs = collectPrincipleRefs(pack, checks, designCards);
        const design: DesignAuditSummary | undefined =
          designRefs.length === 0 && antiPatternRefs.length === 0 && principleRefs.length === 0
            ? undefined
            : {
                refs: designRefs,
                ...(antiPatternRefs.length === 0 ? {} : { antiPatterns: antiPatternRefs }),
                ...(principleRefs.length === 0 ? {} : { principles: principleRefs })
              };
        const {comparison,html,info}=await writeInsights(paths,{kind:'audit',id,scope:pack.specVersion,
          specVersion:pack.specVersion,title:pack.title,time:now,passed:gate.pass,report:liveScan,
          sourceIndex:data.index,impact:data.impact,checks,findings,errors:gate.errors.filter(e=>!blockers.includes(e)),warnings:gate.warnings});
        const recap='\n\n## 问题变化与重验建议\n\n'+brief(info)+'\n';
        const report = {
          comparison,
          impact:data.impact,
          id,
          stage: 'delivery',
          budget,
          deterministic: [...verified.errors, ...blockers],
          sourceStamp: verified.stamp,
          createdAt: now,
          specVersion: pack.specVersion,
          note,
          checks,
          findings,
          gate,
          coverage,
          dimensions,
          devices,
          aesthetic,
          ...(design === undefined ? {} : { design })
        } satisfies AuditReport;
        await saveBaseline(paths,data);

        await ensureShared(paths);
        await writeTextAtomic(
          `${paths.artifactsDir}/audit-${id}.md`,
          renderAuditMarkdown(report, pack, paths, policy, profile, designCards)+recap
        );
        await writeTextAtomic(`${paths.artifactsDir}/audit-${id}.json`, `${JSON.stringify(report, null, 2)}\n`);
        // Calibration ledger: every gate verdict is a data point.
        await appendCalibration(paths, {
          kind: 'audit',
          at: now,
          specVersion: pack.specVersion,
          round: pack.iteration,
          auditId: id,
          pass: gate.pass,
          dimensions: dimensionVerdicts(pack, checks)
        });

        const dimTable = table(
          ['维度', '判据', '已取证', '通过'],
          dimensions.map((row) => [
            DIMENSION_LABELS[row.dimension],
            String(row.criteria),
            String(row.assessed),
            String(row.passed)
          ])
        );
        const files = [
          displayPath(paths, `${paths.artifactsDir}/audit-${id}.md`),
          displayPath(paths, `${paths.artifactsDir}/audit-${id}.json`),
          displayPath(paths, `${paths.artifactsDir}/audit-${id}/manifest.json`),
          displayPath(paths,html)
        ];
        const deviceLine =
          policy.mode === 'matrix'
            ? `设备矩阵：${policy.matrix.length} 族（${policy.matrix.join(' / ')}）· 并发上限 ${policy.maxConcurrency} · 本轮设备 ${devices.length} 台`
            : `设备：单机验证（主机内存 ${policy.hostMemoryGb}GB，< ${policy.matrixMinMemoryGb}GB 不启用矩阵）`;

        if (gate.pass) {
          const acceptance = renderAcceptanceMarkdown(report, pack, paths, policy, profile, designCards)+recap;
          await writeTextAtomic(`${paths.artifactsDir}/acceptance-report.md`, acceptance);
          await clearDesignReworkQueue(paths);
          await clearAuditProgress(paths, pack.specVersion);
          await updateState(paths, now, (current) => ({
            ...current,
            audits: current.audits + 1,
            roundAudits: (current.roundAudits ?? 0) + 1,
            ...budgetStatePatch(budget),
            phase: 'accepted'
          }));
          return ok(`审计 #${id} 通过：${coverageLine(coverage)}。`, {
            detail: [dimTable, '', deviceLine, '', acceptance].join('\n'),
            files: [...files, displayPath(paths, `${paths.artifactsDir}/acceptance-report.md`)],
            next: '把验收报告交给用户确认；确认后用 `dwguard_knowledge` 沉淀本轮经验，再开始下一轮需求。'
          });
        }

        if (atLimit(budget, options)) {
          const handoff = paths.artifactsDir + '/handoff-' + id + '.md';
          const text = ['# 返工单已停止，等待人工复核', '', '任务包 v' + pack.specVersion,
            '累计 ' + budget.rounds + ' 轮，' + budget.tokens + ' tokens（宿主上报 ' + budget.reported +
              ' / UTF-8 估算 ' + budget.estimated + ' / 来源未知 ' + budget.unknown + '）', ...gate.errors].join('\n');
          await writeTextAtomic(handoff, text);
          await clearDesignReworkQueue(paths);
          await clearAuditProgress(paths, pack.specVersion);
          await updateState(paths, now, current => ({
            ...current, audits: current.audits + 1, roundAudits:(current.roundAudits ?? 0) + 1,
            ...budgetStatePatch(budget), phase:'handoff'
          }));
          return fail('审计未通过，预算已达上限，停止自动返工。', {
            files:[...files,displayPath(paths,handoff)], detail:text, next:'交给人工复核，禁止自动派发。'
          });
        }
        const reworkPath = `${paths.tasksDir}/rework-${id}.md`;
        const suggestions = buildReworkSuggestions(pack, checks);
        if (suggestions.length === 0) {
          await clearDesignReworkQueue(paths);
        } else {
          await writeDesignReworkQueue(paths, {
            schemaVersion: 1,
            specVersion: pack.specVersion,
            auditId: id,
            createdAt: now,
            suggestions
          });
        }
        const rework = renderReworkMarkdown(report, pack, paths, designCards, suggestions)+recap;
        await writeTextAtomic(reworkPath, rework);
        await appendOutboxDsh(
          paths,
          `rework #${id} · 审计未通过`,
          [
            `${gate.errors.map((error) => `- ${error}`).join('\n')}`,
            '',
            `返工单：\`${displayPath(paths, reworkPath)}\``,
            ...(suggestions.length === 0
              ? []
              : ['', '**下一轮设计检索建议**', ...suggestions.map((suggestion) => `- \`${suggestion.criterionId}\`：\`${suggestion.query}\``)]),
            ...(suggestions.length === 0 ? [] : ['', `参考队列：\`${displayPath(paths, paths.designReworkQueue)}\`（下一轮 brief 自动带入）`])
          ].join('\n'),
          now,
          { kind: 'rework', id: `r-${id}`, from: 'dsh', to: 'deveco' }
        );
        await clearAuditProgress(paths, pack.specVersion);
        await updateState(paths, now, (current) => ({
          ...current,
          audits: current.audits + 1,
          roundAudits: (current.roundAudits ?? 0) + 1,
          ...budgetStatePatch(budget),
          phase: 'rework'
        }));
        return fail(`审计 #${id} 未通过：${gate.errors.length} 条闸门问题。`, {
          detail: [dimTable, '', deviceLine, '', rework].join('\n'),
          files: [...files, displayPath(paths, reworkPath)],
          next: '把返工单交给 DevEco Code（或让它在 Goal 模式读该文件），修完再 `dwguard_audit`。'
        });
      }, 30000, 300000);
    },
    presentCall(args) {
      return presentCall('Audit · 外部验收', 'other', args);
    }
  };
}
