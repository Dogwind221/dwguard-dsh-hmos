/**
 * Vocabulary shared by every stage: the four acceptance dimensions, the task
 * pack, review findings, checks, and the persisted protocol state.
 *
 * @module dwguard-hmos-core/model
 */

/** The four acceptance dimensions the workflow gates on. */
export const DIMENSIONS = ['function', 'aesthetic', 'performance', 'accessibility'] as const;

/** One acceptance dimension. */
export type Dimension = (typeof DIMENSIONS)[number];

/** Chinese labels used by every generated document. */
export const DIMENSION_LABELS: Record<Dimension, string> = {
  function: '功能',
  aesthetic: '审美',
  performance: '性能',
  accessibility: '无障碍'
};

/** Recommended criterion-id prefix per dimension (`F-01`, `A-01`, ...). */
export const DIMENSION_PREFIX: Record<Dimension, string> = {
  function: 'F',
  aesthetic: 'A',
  performance: 'P',
  accessibility: 'X'
};

/** What a criterion in each dimension must be able to name. */
export const DIMENSION_EVIDENCE: Record<Dimension, string> = {
  function: '可复现的操作步骤 + 截图 / UI 布局树 / 日志',
  aesthetic: '截图 + 规则 ID + 可度量的间距/字号/对比度数值',
  performance: '启动/帧率/耗时数据 + 设备日志或构建产物',
  accessibility: '对比度数值 / 目标尺寸 / 焦点截图 / 可访问名称'
};

/** Whether a criterion must be verified before acceptance. */
export type CriterionWeight = 'must' | 'should';

/** Huawei screen families the multi-device matrix verifies against. */
export const SCREEN_FAMILIES = ['phone', 'widefold', 'foldable', 'triplefold'] as const;

/** One screen family (bar phone / wide fold / dual fold / triple fold). */
export type ScreenFamily = (typeof SCREEN_FAMILIES)[number];

/** Chinese labels used by generated documents. */
export const SCREEN_FAMILY_LABELS: Record<ScreenFamily, string> = {
  phone: '直板机',
  widefold: '阔折叠',
  foldable: '双折叠',
  triplefold: '三折叠'
};

/** One device in the configured pool. */
export interface DeviceEntry {
  readonly sn: string;
  readonly family: ScreenFamily;
  readonly apiLevel?: number;
  readonly kind: 'emulator' | 'real';
}

/** Whether a string is one of the screen families. */
export function isScreenFamily(value: unknown): value is ScreenFamily {
  return typeof value === 'string' && (SCREEN_FAMILIES as readonly string[]).includes(value);
}

/** Matchers a criterion assertion can use. */
export const ASSERTION_MATCHERS = ['equals', 'contains', 'regex', 'range', 'gte', 'lte', 'oneOf', 'present'] as const;

/** How a criterion assertion compares the measured value. */
export type AssertionMatcher = (typeof ASSERTION_MATCHERS)[number];

/**
 * Optional machine-checkable expectation on a criterion.
 *
 * A criterion without an assertion is judged by the auditor's evidence alone;
 * one with an assertion must also carry the measured `actual` value in the
 * delivery audit, and the gate recomputes pass/fail from it.
 */
export interface CriterionAssertion {
  readonly matcher: AssertionMatcher;
  /** Expected scalar, or the list for `oneOf` (absent for `present`/`range`). */
  readonly expected?: string | number | readonly (string | number)[];
  /** Inclusive lower bound (`range`). */
  readonly min?: number;
  /** Inclusive upper bound (`range`). */
  readonly max?: number;
  /** Unit expected for structured measurements; a mismatch is a gate error. */
  readonly unit?: string;
  /** Where the auditor should measure the value from. */
  readonly source?: string;
}

/** Evidence media a criterion can require (0.9.6). */
export const EVIDENCE_KINDS = [
  'screenshot',
  'screenshot_before',
  'screenshot_after',
  'layout_tree',
  'hilog',
  'measurement',
  'video',
  'a11y_tree',
  'text'
] as const;

/** One allowed evidence media type. */
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/** Typed evidence attached to a check; the file must also be in `evidenceFiles`. */
export interface EvidenceRef {
  readonly path: string;
  readonly kind: EvidenceKind;
  readonly description?: string;
}

/**
 * The four levels shown to a user for one acceptance result (1.2.1).
 * `verified` means DwGuard recomputed a machine-checkable fact; `reviewed`
 * means an independent reviewer supplied a checkable location but the
 * semantic judgement is still theirs. Neither is a production guarantee.
 */
export const EVIDENCE_LEVELS = ['verified', 'reviewed', 'unverified', 'failed'] as const;

/** One displayed evidence level. */
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];

/** Where a structured light-audit fact came from. */
export const EVIDENCE_SOURCES = ['static_analysis', 'review', 'manual', 'runtime', 'test'] as const;

/** One supported source label for structured evidence. */
export type EvidenceSource = (typeof EVIDENCE_SOURCES)[number];

/**
 * A light-audit evidence fact with a source location (1.2.1).
 *
 * `file` is checked against the scanned file, `line` and `quote` are checked
 * against the current source bytes, and `expected`/`actual` are compared by
 * DwGuard. `static_analysis` can be verified; `review` and `manual` remain
 * reviewer judgements. The object never replaces the evidence bundle for a
 * runtime or screenshot claim.
 */
export interface StructuredEvidence {
  readonly file: string;
  readonly line: number;
  readonly quote: string;
  readonly expected: string;
  readonly actual: string;
  readonly source: EvidenceSource;
  /** Optional digest of the scanned source bytes; if present it must match. */
  readonly sha256?: string;
}

/** One falsifiable acceptance criterion. */
export interface Criterion {
  /** Stable id, unique inside the pack (e.g. `F-01`). */
  readonly id: string;
  readonly dimension: Dimension;
  /** Observable statement that can fail. */
  readonly statement: string;
  /** How an independent auditor verifies it. */
  readonly verify: string;
  readonly weight: CriterionWeight;
  /** Catalog rule this criterion implements (`DW-A11Y-02`, `STATE-002`…). */
  readonly ruleId?: string;
  /** Optional declarative expectation the audit gate can recompute. */
  readonly assertion?: CriterionAssertion;
  /** Optional evidence media this criterion requires (0.9.6). */
  readonly requiredEvidence?: readonly EvidenceKind[];
  /** Aesthetic-profile entry this criterion follows (`AES-RADIUS-01`, 0.6.1). */
  readonly profileRef?: string;
  /** Design-library cards this criterion follows (`DSG-0007`, 0.6.2). */
  readonly designRefs?: readonly string[];
  /** Anti-pattern cards this criterion must not violate (`AP-0001`, 0.6.4). */
  readonly antiPatternRefs?: readonly string[];
  /** Principle cards this criterion uses as direction/contrast (`PR-0001`, 0.6.7). */
  readonly principleRefs?: readonly string[];
}

/** The frozen task pack DSH hands to the executor agent. */
export interface TaskPack {
  readonly schemaVersion: 1;
  /** Executor chosen for this pack; `auto` = IDE-first with CLI only where it wins. */
  readonly executor?: 'auto' | 'ide' | 'cli';
  readonly title: string;
  readonly requirement: string;
  readonly spec: string;
  readonly constraints: readonly string[];
  readonly criteria: readonly Criterion[];
  readonly iteration: number;
  readonly specVersion: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Severity of a review finding. */
export type Severity = 'blocker' | 'major' | 'minor';

/** Review dimension: the four acceptance dimensions plus architecture. */
export type ReviewDimension = Dimension | 'architecture';

/** One review finding. */
export interface Finding {
  readonly id: string;
  readonly dimension: ReviewDimension;
  readonly severity: Severity;
  readonly title: string;
  /** Independent evidence: screenshot path, log excerpt, measurement. */
  readonly evidence: string;
  readonly ruleId?: string;
  readonly criterionId?: string;
  readonly suggestion?: string;
  /** Pre-review only: the author's own attempt to refute the finding. */
  readonly rebuttal?: string;
  readonly status?: 'open' | 'dismissed' | 'fixed';
}

/** Result of verifying one criterion. */
export type CheckResult = 'pass' | 'fail' | 'unverified';

/** Allowed aggregation for a multi-sample measurement. */
export const ACTUAL_AGGREGATIONS = ['max', 'p95', 'mean'] as const;

/** How a multi-sample measurement is reduced to one value. */
export type ActualAggregation = (typeof ACTUAL_AGGREGATIONS)[number];

/** Structured measurement supplied for a criterion with an assertion. */
export interface MeasurementActual {
  /** Scalar value; ignored when `samples` and `aggregation` are present. */
  readonly value: string | number;
  /** Unit of the measurement (`ms`, `vp`, `ratio`…). */
  readonly unit?: string;
  /** Raw samples, e.g. cold-start times. */
  readonly samples?: readonly number[];
  /** Required when `samples` has more than one entry. */
  readonly aggregation?: ActualAggregation;
  /** Collector observation that produced this measurement. */
  readonly observationRef?: string;
}

/** Accepted `actual` input: structured (preferred) or legacy text. */
export type ActualInput = string | MeasurementActual;

/** One criterion verification with independent evidence. */
export interface Check {
  readonly criterionId: string;
  readonly result: CheckResult;
  readonly evidence: string;
  /** Structured evidence supplied by a light-audit caller (1.2.1). */
  readonly structuredEvidence?: StructuredEvidence;
  /** Derived four-state label for the check, when a verifier computed it. */
  readonly evidenceLevel?: EvidenceLevel;
  readonly note?: string;
  /** Files backing this check, relative to `.shared/`; copied into the audit bundle. */
  readonly evidenceFiles?: readonly string[];
  /** Optional typed view over `evidenceFiles` (0.9.6). */
  readonly evidenceRefs?: readonly EvidenceRef[];
  /** Measured value for a criterion that carries an `assertion` (display form). */
  readonly actual?: string;
  /** Structured measurement behind `actual` (0.8.5). */
  readonly measurement?: MeasurementActual;
  /** Machine verdict recomputed from `assertion` + `measurement` by the audit gate. */
  readonly assertionVerdict?: 'pass' | 'fail';
  /** Device serial the evidence was taken on (matrix mode requires it). */
  readonly device?: string;
  /** Screen family the device belongs to (matrix mode requires it). */
  readonly family?: ScreenFamily;
  /** Aesthetic-profile entry this check measured against (0.6.1). */
  readonly profileRef?: string;
  /** Design-library cards this check compared against (0.6.2). */
  readonly designRefs?: readonly string[];
  /** Anti-pattern cards this check verified as absent (0.6.4). */
  readonly antiPatternRefs?: readonly string[];
  /** Principle cards this check used as direction/contrast (0.6.7). */
  readonly principleRefs?: readonly string[];
}

/** One device recorded in an audit report. */
export interface DeviceEvidence {
  readonly sn: string;
  readonly family: ScreenFamily;
  readonly apiLevel?: number;
  readonly kind?: 'emulator' | 'real';
  readonly fontScale?: number;
  readonly theme?: string;
}

/** Persisted workflow counters and cursor. */
export interface SharedState {
  readonly schemaVersion: 1;
  readonly iteration: number;
  readonly specVersion: number;
  readonly prereviews: number;
  readonly dispatches: number;
  readonly audits: number;
  /** Dispatches that belong to the current task-pack version. */
  readonly roundDispatches?: number;
  /** Audits that belong to the current task-pack version. */
  readonly roundAudits?: number;
  /** Persist across spec revisions until the user confirms the delivery. */
  readonly budgetAudits?: number;
  readonly auditTokens?: number;
  /** Token provenance split (1.2.1); absent fields mark legacy unknown values. */
  readonly auditTokensReported?: number;
  readonly auditTokensEstimated?: number;
  readonly auditTokenRoundsReported?: number;
  readonly auditTokenRoundsEstimated?: number;
  /** Design-library searches performed in this round (0.6.3 budget). */
  readonly roundDesignSearches?: number;
  /** Total design-library searches (cumulative). */
  readonly designSearches?: number;
  /** Number of DevEco outbox entries already consumed by `dwguard_status`. */
  readonly inboxCursor: number;
  /** Shadow-review rounds recorded during execution. */
  readonly shadowRuns?: number;
  /** ISO time of the last shadow review (staleness nudge in status). */
  readonly lastShadowAt?: string;
  /** ISO time of the last `devecocli` evidence run. */
  readonly lastDevecoAt?: string;
  /** How many times the user confirmed an acceptance report. */
  readonly confirmations?: number;
  /** ISO time of the latest user confirmation. */
  readonly confirmedAt?: string;
  /** Pack version the latest confirmation belongs to. */
  readonly confirmedSpecVersion?: number;
  /** Monotonic revision for optimistic concurrency (0.8.5). */
  readonly revision?: number;
  /** Last phase written by a tool; `dwguard_status` re-derives it from artifacts. */
  readonly phase: string;
  readonly updatedAt: string;
}

/** Whether a string is one of the four dimensions. */
export function isDimension(value: unknown): value is Dimension {
  return typeof value === 'string' && (DIMENSIONS as readonly string[]).includes(value);
}

/** Whether a string is a review dimension. */
export function isReviewDimension(value: unknown): value is ReviewDimension {
  return isDimension(value) || value === 'architecture';
}

/** A fresh state document. */
export function emptyState(now: string): SharedState {
  return {
    schemaVersion: 1,
    iteration: 1,
    specVersion: 0,
    prereviews: 0,
    dispatches: 0,
    audits: 0,
    roundDesignSearches: 0,
    designSearches: 0,
    inboxCursor: 0,
    shadowRuns: 0,
    confirmations: 0,
    revision: 0,
    phase: 'intake',
    updatedAt: now
  };
}
