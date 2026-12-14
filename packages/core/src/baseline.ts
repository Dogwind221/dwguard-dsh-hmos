/**
 * Visual baselines: snapshot a measured layout into `artifacts/visual-baseline/`
 * and compare a later dump against it.
 *
 * The comparison is deliberately numeric, not pixel-based: spacing/radius allow
 * ±2vp, font size has zero tolerance, colours are compared exactly. Screenshots
 * are stored for human review, never auto-verdicted.
 *
 * @module dwguard-hmos-core/baseline
 */

import { createHash } from 'node:crypto';
import { basename, join } from 'node:path';

import type { ImageDiffResult } from './imageDiff.js';

import { displayPath } from './paths.js';
import type { SharedPaths } from './paths.js';
import { copyFileTo, ensureDir, listDir, readTextOrNull, sha256File, writeTextAtomic } from './util/fs.js';
import { table } from './util/md.js';

/** One measured layout value. */
export type BaselineMetricValue =
  | { readonly kind: 'number'; readonly value: number; readonly unit: string }
  | { readonly kind: 'color'; readonly value: string };

/** Node key → field → measured value. */
export type MetricMap = Map<string, Map<string, BaselineMetricValue>>;

/** One saved baseline entry. */
export interface BaselineEntry {
  readonly page: string;
  readonly state: string;
  /** File name inside the baseline directory. */
  readonly boundsFile: string;
  readonly screenshotFile?: string;
  readonly boundsSha256: string;
  readonly screenshotSha256?: string;
  readonly savedAt: string;
  readonly auditId: number;
  readonly confirmationId: number;
}

/** `<specVersion>/index.json`. */
export interface BaselineIndex {
  readonly schemaVersion: 1;
  readonly specVersion: number;
  readonly entries: readonly BaselineEntry[];
}

/** One diff row for the compare table and the acceptance report. */
export interface BaselineDiffRow {
  readonly node: string;
  readonly field: string;
  readonly baseline: string;
  readonly current: string;
  readonly delta: string;
  readonly verdict: 'pass' | 'fail';
  readonly reason?: string;
}

/** The persisted compare result (`artifacts/aesthetic/compare-latest.json`). */
export interface BaselineCompareResult {
  readonly schemaVersion: 1;
  readonly at: string;
  readonly specVersion: number;
  readonly page: string;
  readonly state: string;
  readonly toleranceVp: number;
  readonly pass: boolean;
  readonly rows: readonly BaselineDiffRow[];
  readonly missingNodes: readonly string[];
  readonly addedNodes: number;
  readonly boundsSha256: string;
  readonly baselineBoundsSha256: string;
  /** Screenshot diff when the compare call supplied a current screenshot (1.0.5). */
  readonly imageDiff?: ImageDiffResult;
  readonly imageDiffFile?: string;
}

const METRIC_FIELDS = [
  'fontSize',
  'radius',
  'borderRadius',
  'cornerRadius',
  'padding',
  'margin',
  'backgroundColor',
  'color',
  'fontColor'
] as const;

const EDGE_FIELDS = new Set(['padding', 'margin']);

/** Values that are compared exactly instead of with the vp tolerance. */
const EXACT_FIELDS = new Set(['fontSize', 'backgroundColor', 'color', 'fontColor']);

/** Directory holding one task-pack version's baselines. */
export function baselineDir(paths: SharedPaths, specVersion: number): string {
  return join(paths.visualBaselineDir, String(specVersion));
}

function indexFile(paths: SharedPaths, specVersion: number): string {
  return join(baselineDir(paths, specVersion), 'index.json');
}

/** Read one version's index, tolerating a missing or corrupt file. */
export async function readBaselineIndex(paths: SharedPaths, specVersion: number): Promise<BaselineIndex> {
  const raw = await readTextOrNull(indexFile(paths, specVersion));
  if (raw === null) return { schemaVersion: 1, specVersion, entries: [] };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return { schemaVersion: 1, specVersion, entries: [] };
    const entries = (parsed as Record<string, unknown>)['entries'];
    if (!Array.isArray(entries)) return { schemaVersion: 1, specVersion, entries: [] };
    const valid: BaselineEntry[] = [];
    for (const item of entries) {
      if (typeof item !== 'object' || item === null) continue;
      const record = item as Record<string, unknown>;
      if (typeof record['page'] !== 'string' || typeof record['boundsFile'] !== 'string') continue;
      // The index is rewritten by the tool, but a hand-edited one must not be
      // able to point the reader outside the baseline directory.
      const boundsFile = record['boundsFile'];
      if (!/^[A-Za-z0-9_.-]+$/.test(boundsFile) || /^\.+$/.test(boundsFile)) continue;
      const screenshotFile =
        typeof record['screenshotFile'] === 'string' &&
        /^[A-Za-z0-9_.-]+$/.test(record['screenshotFile']) &&
        !/^\.+$/.test(record['screenshotFile'])
          ? record['screenshotFile']
          : undefined;
      valid.push({
        page: record['page'],
        state: typeof record['state'] === 'string' ? record['state'] : 'default',
        boundsFile,
        ...(screenshotFile === undefined ? {} : { screenshotFile }),
        boundsSha256: typeof record['boundsSha256'] === 'string' ? record['boundsSha256'] : '',
        ...(typeof record['screenshotSha256'] === 'string' ? { screenshotSha256: record['screenshotSha256'] } : {}),
        savedAt: typeof record['savedAt'] === 'string' ? record['savedAt'] : '',
        auditId: typeof record['auditId'] === 'number' ? record['auditId'] : 0,
        confirmationId: typeof record['confirmationId'] === 'number' ? record['confirmationId'] : 0
      });
    }
    return { schemaVersion: 1, specVersion, entries: valid };
  } catch {
    return { schemaVersion: 1, specVersion, entries: [] };
  }
}

/** Write one version's index. */
export async function writeBaselineIndex(
  paths: SharedPaths,
  specVersion: number,
  index: BaselineIndex
): Promise<void> {
  await ensureDir(baselineDir(paths, specVersion));
  await writeTextAtomic(indexFile(paths, specVersion), `${JSON.stringify(index, null, 2)}\n`);
}

/** Find the saved entry for a page/state pair. */
export function findBaselineEntry(
  index: BaselineIndex,
  page: string,
  state: string
): BaselineEntry | undefined {
  return index.entries.find((entry) => entry.page === page && entry.state === state);
}

/** Sanitize a page/state name into a file stem. */
export function sanitizeBaselineKey(raw: string, fallback: string): string {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 48) : fallback;
}

/**
 * File stem for a page/state pair. The short hash keeps `a.b` and `a_b` (which
 * sanitize to the same text) from overwriting each other's baseline bytes.
 */
export function baselineFileStem(page: string, state: string): string {
  const hash = createHash('sha1').update(`${page}\u0000${state}`).digest('hex').slice(0, 8);
  return `${sanitizeBaselineKey(page, 'page')}.${hash}.${sanitizeBaselineKey(state, 'default')}`;
}

/** Parse a measured number with an optional unit. */
function parseMetricNumber(raw: unknown): { value: number; unit: string } | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return { value: raw, unit: '' };
  if (typeof raw === 'string') {
    const match = /^(-?\d+(?:\.\d+)?)\s*(vp|dp|px|pt|fp|%)?$/.exec(raw.trim());
    if (match !== null && match[1] !== undefined) return { value: Number(match[1]), unit: match[2] ?? '' };
  }
  return null;
}

function parseMetricColor(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const match = /^#([0-9A-Fa-f]{6}(?:[0-9A-Fa-f]{2})?)$/.exec(raw.trim());
  if (match === null || match[1] === undefined) return null;
  return `#${match[1].toUpperCase()}`;
}

function flattenEdges(field: string, raw: unknown, out: Map<string, BaselineMetricValue>): void {
  const direct = parseMetricNumber(raw);
  if (direct !== null) {
    out.set(field, { kind: 'number', ...direct });
    return;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return;
  for (const edge of ['top', 'right', 'bottom', 'left']) {
    const parsed = parseMetricNumber((raw as Record<string, unknown>)[edge]);
    if (parsed !== null) out.set(`${field}.${edge}`, { kind: 'number', ...parsed });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Walk a layout-tree dump and collect the measurable fields per node.
 *
 * Nodes are keyed by their `id` when present (the stable name in a layout dump)
 * and by their path otherwise. Field names stay stable so a later dump compares
 * like for like.
 */
export function extractMetrics(root: unknown): MetricMap {
  const out: MetricMap = new Map();
  const seen = new Map<string, number>();
  const walk = (node: unknown, path: string): void => {
    if (Array.isArray(node)) {
      node.forEach((child, index) => walk(child, `${path}/${index}`));
      return;
    }
    if (!isRecord(node)) return;
    const id = typeof node['id'] === 'string' && node['id'].trim().length > 0 ? node['id'].trim() : undefined;
    let nodeKey = id ?? path;
    if (seen.has(nodeKey)) {
      const count = (seen.get(nodeKey) ?? 1) + 1;
      seen.set(nodeKey, count);
      nodeKey = `${nodeKey}#${count}`;
    } else {
      seen.set(nodeKey, 1);
    }
    const fields = new Map<string, BaselineMetricValue>();
    for (const field of METRIC_FIELDS) {
      const raw = node[field];
      if (raw === undefined || raw === null) continue;
      if (EDGE_FIELDS.has(field)) {
        flattenEdges(field, raw, fields);
      } else if (field === 'backgroundColor' || field === 'color' || field === 'fontColor') {
        const color = parseMetricColor(raw);
        if (color !== null) fields.set(field, { kind: 'color', value: color });
      } else {
        const parsed = parseMetricNumber(raw);
        if (parsed !== null) fields.set(field, { kind: 'number', ...parsed });
      }
    }
    if (fields.size > 0) out.set(nodeKey, fields);
    if (Array.isArray(node['children'])) walk(node['children'], `${nodeKey}/children`);
  };
  walk(root, 'root');
  return out;
}

/** Render one metric for display (missing → `—`). */
export function metricLabel(metric: BaselineMetricValue | undefined): string {
  if (metric === undefined) return '—';
  return metric.kind === 'number' ? `${metric.value}${metric.unit}` : metric.value;
}

/**
 * Compare two measured trees.
 * @param baseline - metrics captured when the baseline was saved.
 * @param current - metrics from the current layout dump.
 * @param meta - identity/timestamps for the persisted result.
 */
export function compareMetrics(
  baseline: MetricMap,
  current: MetricMap,
  meta: {
    readonly at: string;
    readonly specVersion: number;
    readonly page: string;
    readonly state: string;
    readonly toleranceVp?: number;
    readonly boundsSha256?: string;
    readonly baselineBoundsSha256?: string;
  }
): BaselineCompareResult {
  const toleranceVp = meta.toleranceVp ?? 2;
  const rows: BaselineDiffRow[] = [];
  const missingNodes: string[] = [];
  for (const [nodeKey, fields] of baseline) {
    const currentNode = current.get(nodeKey);
    if (currentNode === undefined) {
      missingNodes.push(nodeKey);
      for (const [field, value] of fields) {
        rows.push({
          node: nodeKey,
          field,
          baseline: metricLabel(value),
          current: '—',
          delta: '—',
          verdict: 'fail',
          reason: '当前布局树里找不到该节点'
        });
      }
      continue;
    }
    for (const [field, baselineValue] of fields) {
      const currentValue = currentNode.get(field);
      const tolerance = EXACT_FIELDS.has(field) ? 0 : toleranceVp;
      if (currentValue === undefined) {
        rows.push({
          node: nodeKey,
          field,
          baseline: metricLabel(baselineValue),
          current: '—',
          delta: '—',
          verdict: 'fail',
          reason: '当前布局树里缺少该字段'
        });
        continue;
      }
      if (baselineValue.kind === 'color' || currentValue.kind === 'color') {
        const same = baselineValue.kind === 'color' && currentValue.kind === 'color' && baselineValue.value === currentValue.value;
        rows.push({
          node: nodeKey,
          field,
          baseline: metricLabel(baselineValue),
          current: metricLabel(currentValue),
          delta: same ? '0' : '—',
          verdict: same ? 'pass' : 'fail',
          ...(same ? {} : { reason: '颜色必须完全一致' })
        });
        continue;
      }
      // Units are part of the measurement: 16px vs 16vp is not a match even
      // though the numbers agree. vp and dp are the same density-independent
      // unit; everything else (including fp for font size) must match exactly.
      if (
        baselineValue.unit.length > 0 &&
        currentValue.unit.length > 0 &&
        !unitsCompatible(baselineValue.unit, currentValue.unit)
      ) {
        rows.push({
          node: nodeKey,
          field,
          baseline: metricLabel(baselineValue),
          current: metricLabel(currentValue),
          delta: '—',
          verdict: 'fail',
          reason: `单位不一致（${baselineValue.unit} vs ${currentValue.unit}）`
        });
        continue;
      }
      const delta = currentValue.value - baselineValue.value;
      const within = Math.abs(delta) <= tolerance;
      rows.push({
        node: nodeKey,
        field,
        baseline: metricLabel(baselineValue),
        current: metricLabel(currentValue),
        delta: `${delta > 0 ? '+' : ''}${delta}${baselineValue.unit || currentValue.unit}`,
        verdict: within ? 'pass' : 'fail',
        ...(within ? {} : { reason: `超出容差 ±${tolerance}${baselineValue.unit || currentValue.unit}` })
      });
    }
  }
  let addedNodes = 0;
  for (const key of current.keys()) if (!baseline.has(key)) addedNodes += 1;
  // A baseline with no measurable field must not read as "identical": an empty
  // row set would otherwise satisfy every() and pass the whole comparison.
  if (rows.length === 0) {
    rows.push({
      node: '（整个布局树）',
      field: '—',
      baseline: '—',
      current: '—',
      delta: '—',
      verdict: 'fail',
      reason: '基线没有可测量字段（fontSize/radius/padding/color 等），无法比较'
    });
  }
  rows.sort((left, right) => (left.node === right.node ? left.field.localeCompare(right.field) : left.node.localeCompare(right.node)));
  const pass = rows.every((row) => row.verdict === 'pass') && missingNodes.length === 0;
  return {
    schemaVersion: 1,
    at: meta.at,
    specVersion: meta.specVersion,
    page: meta.page,
    state: meta.state,
    toleranceVp,
    pass,
    rows,
    missingNodes,
    addedNodes,
    boundsSha256: meta.boundsSha256 ?? '',
    baselineBoundsSha256: meta.baselineBoundsSha256 ?? ''
  };
}

const LENGTH_UNITS = new Set(['vp', 'dp']);

function unitsCompatible(left: string, right: string): boolean {
  if (left === right) return true;
  return LENGTH_UNITS.has(left) && LENGTH_UNITS.has(right);
}

/** Persist one comparison per page/state plus the latest copy. */
export async function writeCompareResult(paths: SharedPaths, result: BaselineCompareResult): Promise<string> {
  await ensureDir(paths.aestheticDir);
  const body = `${JSON.stringify(result, null, 2)}\n`;
  await writeTextAtomic(join(paths.aestheticDir, `compare-${baselineFileStem(result.page, result.state)}.json`), body);
  await writeTextAtomic(paths.aestheticCompare, body);
  return paths.aestheticCompare;
}

/** Read every comparison recorded for one pack version, validated for shape. */
export async function readCompareResults(
  paths: SharedPaths,
  specVersion: number
): Promise<BaselineCompareResult[]> {
  const entries = await listDir(paths.aestheticDir);
  const results = new Map<string, BaselineCompareResult>();
  for (const entry of entries) {
    if (!/^compare-.*\.json$/.test(entry)) continue;
    const raw = await readTextOrNull(join(paths.aestheticDir, entry));
    if (raw === null) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        !isRecord(parsed) ||
        parsed['specVersion'] !== specVersion ||
        typeof parsed['pass'] !== 'boolean' ||
        typeof parsed['page'] !== 'string' ||
        typeof parsed['state'] !== 'string' ||
        !Array.isArray(parsed['rows'])
      ) {
        continue;
      }
      const result = parsed as unknown as BaselineCompareResult;
      results.set(`${result.page}/${result.state}`, result);
    } catch {
      // A corrupt compare file is skipped; the audit still runs.
    }
  }
  return [...results.values()].sort((left, right) =>
    `${left.page}/${left.state}`.localeCompare(`${right.page}/${right.state}`)
  );
}

/** Read a bounds JSON file as parsed data. */
export async function readBoundsJson(file: string): Promise<{ value: unknown } | { error: string }> {
  const raw = await readTextOrNull(file);
  if (raw === null) return { error: `找不到布局树文件：${file}` };
  try {
    return { value: JSON.parse(raw) };
  } catch (error) {
    return { error: `布局树不是合法 JSON：${(error as Error).message}` };
  }
}

/** Copy a bounds/screenshot pair into the baseline directory and record hashes. */
export async function saveBaselineFiles(
  paths: SharedPaths,
  specVersion: number,
  input: {
    readonly page: string;
    readonly state: string;
    readonly boundsSource: string;
    readonly screenshotSource?: string;
    readonly auditId: number;
    readonly confirmationId: number;
    readonly now: string;
  }
): Promise<BaselineEntry> {
  const dir = baselineDir(paths, specVersion);
  await ensureDir(dir);
  const key = baselineFileStem(input.page, input.state);
  const boundsFile = `${key}.bounds.json`;
  await copyFileTo(input.boundsSource, join(dir, boundsFile));
  const boundsSha256 = await sha256File(join(dir, boundsFile));
  let screenshotFile: string | undefined;
  let screenshotSha256: string | undefined;
  if (input.screenshotSource !== undefined) {
    screenshotFile = `${key}.png`;
    await copyFileTo(input.screenshotSource, join(dir, screenshotFile));
    screenshotSha256 = await sha256File(join(dir, screenshotFile));
  }
  return {
    page: input.page,
    state: input.state,
    boundsFile,
    ...(screenshotFile === undefined ? {} : { screenshotFile }),
    boundsSha256,
    ...(screenshotSha256 === undefined ? {} : { screenshotSha256 }),
    savedAt: input.now,
    auditId: input.auditId,
    confirmationId: input.confirmationId
  };
}

/** Render the compare result as a markdown section. */
export function renderCompareMarkdown(
  result: BaselineCompareResult,
  headingLevel = '##',
  includeTitle = true
): string {
  const failed = result.rows.filter((row) => row.verdict === 'fail');
  const lines = [
    ...(includeTitle ? [`${headingLevel} 审美基线差异`] : []),
    ...(includeTitle ? [''] : []),
    `> ${result.page} · ${result.state} · 任务包 v${result.specVersion} · ${result.pass ? '**通过**' : '**未通过**'} · 容差 ±${result.toleranceVp}vp（字号/颜色 0 容差；vp/dp 等价）`,
    ''
  ];
  if (result.rows.length === 0) {
    lines.push('（没有可比对的测量字段）');
    return lines.join('\n');
  }
  lines.push(
    table(
      ['节点', '字段', '基线', '当前', '差值', '结论'],
      result.rows.map((row) => [
        row.node,
        row.field,
        row.baseline,
        row.current,
        row.delta,
        row.verdict === 'pass' ? '✓' : `✗ ${row.reason ?? ''}`
      ])
    )
  );
  if (failed.length > 0) lines.push('', `未通过 ${failed.length} 项；其余节点数：缺失 ${result.missingNodes.length}，新增 ${result.addedNodes}。`);
  if (result.imageDiff !== undefined) {
    const image = result.imageDiff;
    lines.push(
      '',
      `${headingLevel === '##' ? '###' : `${headingLevel}#`} 截图差异`,
      '',
      `> 尺寸 ${String(image.width)}×${String(image.height)} · pHash 距离 ${String(image.phashDistance)} · 变化像素 ${(
        image.changedRatio * 100
      ).toFixed(2)}% · 平均亮度差 ${String(image.meanAbsDiff)} · ${image.pass ? '**通过**' : '**未通过**'}`,
      '',
      image.dimensionMismatch
        ? '基线与当前截图尺寸不一致，未计算像素差异。'
        : `阈值：像素差 > ${String(image.pixelThreshold)} 记为变化；容差 ${(image.passRatio * 100).toFixed(2)}%。`
    );
    if (image.regions.length > 0) {
      lines.push(
        '',
        table(
          ['区域 x', '区域 y', '宽', '高', '变化比例'],
          image.regions.map((region) => [
            String(region.x),
            String(region.y),
            String(region.width),
            String(region.height),
            `${(region.changedRatio * 100).toFixed(2)}%`
          ])
        )
      );
    }
    if (result.imageDiffFile !== undefined) lines.push('', `差异图：\`${result.imageDiffFile}\``);
  }
  return lines.join('\n');
}

/** List all baseline versions present on disk. */
export async function listBaselineVersions(paths: SharedPaths): Promise<number[]> {
  const entries = await listDir(paths.visualBaselineDir);
  const versions: number[] = [];
  for (const entry of entries) {
    const value = Number.parseInt(entry, 10);
    if (Number.isFinite(value)) versions.push(value);
  }
  return versions.sort((left, right) => left - right);
}

/** Display path for one baseline entry's bounds file. */
export function baselineDisplayPath(paths: SharedPaths, specVersion: number, entry: BaselineEntry): string {
  return displayPath(paths, join(baselineDir(paths, specVersion), entry.boundsFile));
}

/** Basename of a source file, used for error messages. */
export function sourceName(file: string): string {
  return basename(file);
}
