/**
 * Independent ArkTS/ArkUI static scan.
 *
 * The audit must not rely on "I read the code": these checks run over the
 * workspace and turn the highest-frequency ArkTS/ArkUI mistakes (LLM写鸿蒙的
 * 老坑) into rule-ID findings with file:line evidence. Deliberately small and
 * dependency-free — the goal is a defensible baseline, not a full linter.
 *
 * @module dwguard-hmos-core/scan
 */

import { readdir, readFile, stat, lstat } from 'node:fs/promises';
import { basename, join, relative, resolve, isAbsolute } from 'node:path';

import { ruleSource } from './sourceFacts.js';
import type { Dimension } from './model.js';

/** Severity of one scan hit. */
export type ScanSeverity = 'must' | 'warn';

/** One rule finding. */
export interface ScanHit {
  readonly ruleId: string;
  readonly dimension: Dimension;
  readonly severity: ScanSeverity;
  /** Path relative to the scan root, POSIX separators. */
  readonly file: string;
  readonly line: number;
  readonly excerpt: string;
  readonly message: string;
  readonly suggestion: string;
}

/** The scan report written to `artifacts/scan-<n>.json`. */
export interface ScanReport {
  readonly schemaVersion: 1;
  readonly scannedAt: string;
  readonly root: string;
  readonly files: number;
  readonly hits: readonly ScanHit[];
  readonly incomplete?: readonly string[];
  readonly counts: { readonly must: number; readonly warn: number };
}

const SKIP_DIRS = new Set([
  'node_modules',
  'oh_modules',
  'build',
  'dist',
  '.git',
  '.shared',
  '.preview',
  '.hvigor',
  'hvigor',
  '.idea'
]);
const MAX_FILES = 600;
const MAX_BYTES = 512 * 1024;
const EXTENSIONS = new Set(['.ets', '.ts']);

const V1_DECORATORS = /@(State|Prop|Link|Provide|Consume|Observed|ObjectLink|Watch)\b/;
const V2_DECORATORS = /@(ObservedV2|Trace|Local|Param|Once|Event|Provider|Consumer)\b/;
const STATE_DECLARATION = /@State\s+(?:private\s+)?([A-Za-z_$][\w$]*)\s*:\s*([^\n=;]+)/g;
const ANY_RULE = /(:\s*any\b|as\s+any\b|<any>)/;
const OHOS_MODULE = /from\s+['"]@ohos\./;
const FAKE_PACKAGE = /from\s+['"]@ohos\/(dayjs|uuid|lodash|moment|rxjs|react|vue|axios2)['"]/;
const LAZY_LIST = /(List|Grid|WaterFlow)\s*\(/;
const TIMER_SET = /setInterval\s*\(/;
const TIMER_CLEAR = /clearInterval\s*\(/;
// `\b` keeps identifiers such as `bottomButton()` from being read as a `Button(`.
const BUTTON_OR_CLICK = /(\bButton\s*\(|\.onClick\s*\()/;
const A11Y_TEXT = /(accessibilityText\s*\(|accessibilityDescription\s*\(|accessibilityGroup\s*\()/;

const RULES = {
  'STATE-NESTED-01': {
    dimension: 'function' as Dimension,
    severity: 'must' as ScanSeverity,
    message: '嵌套属性被直接赋值，状态框架观察不到，不会触发 UI 刷新',
    suggestion:
      '整体替换：对象用 `this.user = { ...this.user, name }`，数组项用 `this.items[i] = { ...this.items[i], name }`；@State 数组本身的 push/pop 是可观察的，不用改。'
  },
  'ARKTS-ANY-001': {
    dimension: 'function' as Dimension,
    severity: 'must' as ScanSeverity,
    message: 'ArkTS 严格模式禁止 any',
    suggestion: '给参数/返回值/字段补精确类型，必要时用 `unknown` + 类型守卫。'
  },
  'ARKTS-IMPORT-KIT': {
    dimension: 'function' as Dimension,
    severity: 'must' as ScanSeverity,
    message: '使用了旧式 `@ohos.*` 模块导入',
    suggestion: '改成 `@kit.*`（如 `import { UIAbility } from \'@kit.AbilityKit\'`）。'
  },
  'ARKTS-V1V2-MIX': {
    dimension: 'function' as Dimension,
    severity: 'must' as ScanSeverity,
    message: '同一文件混用 V1（@State 等）与 V2（@ObservedV2/@Local 等）状态装饰器',
    suggestion: '一个文件二选一；新代码默认 V1，V2 只在明确需要时使用。'
  },
  'OHPM-FAKE-001': {
    dimension: 'function' as Dimension,
    severity: 'must' as ScanSeverity,
    message: '疑似 OHPM 伪包名（该包在 OHPM 上不存在）',
    suggestion: '先在 https://ohpm.openharmony.cn/ 核验包名；不要按 npm 习惯臆造 `@ohos/*`。'
  },
  'PERF-LIST-FOREACH': {
    dimension: 'performance' as Dimension,
    severity: 'warn' as ScanSeverity,
    message: '列表容器内使用 ForEach 且未用 LazyForEach',
    suggestion: '长列表改用 `LazyForEach` + `IDataSource`，避免一次性构建全部子组件。'
  },
  'LIFECYCLE-TIMER': {
    dimension: 'performance' as Dimension,
    severity: 'warn' as ScanSeverity,
    message: '文件里 setInterval 没有配对的 clearInterval',
    suggestion: '在 `aboutToDisappear` 里清理定时器，避免页面销毁后仍在跑。'
  },
  'A11Y-TEXT-001': {
    dimension: 'accessibility' as Dimension,
    severity: 'warn' as ScanSeverity,
    message: '可点击组件没有无障碍文本',
    suggestion: '给按钮/可点击区域补 `.accessibilityText(...)`，图标按钮尤其必要。'
  }
} as const;

type RuleId = keyof typeof RULES;

function hit(ruleId: RuleId, file: string, line: number, excerpt: string): ScanHit {
  const rule = RULES[ruleId];
  return {
    ruleId,
    dimension: rule.dimension,
    severity: rule.severity,
    file,
    line,
    excerpt: excerpt.trim().slice(0, 160),
    message: rule.message,
    suggestion: rule.suggestion
  };
}

function isComment(line: string): boolean {
  const trimmed = line.trimStart();
  return trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
}

async function collectFiles(root: string, incomplete: string[], sinceMs?: number): Promise<string[]> {
  const files: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      incomplete.push('无法列出目录 '+(relative(root,dir)||'.'));
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        await walk(join(dir, entry.name));
        continue;
      }
      if (!entry.isFile()) continue;
      const extension = entry.name.slice(entry.name.lastIndexOf('.'));
      if (!EXTENSIONS.has(extension)) continue;
      const path = join(dir, entry.name);
      try {
        const info = await stat(path);
        if (info.size > MAX_BYTES) {
          incomplete.push('超过 512 KiB，未扫描 '+relative(root,path));
          continue;
        }
        // Incremental mode: only files touched since the last shadow round.
        if (sinceMs !== undefined && info.mtimeMs < sinceMs) continue;
      } catch {
        incomplete.push('无法读取属性 '+relative(root,path));
        continue;
      }
      if (files.length >= MAX_FILES) {
        incomplete.push('超过 '+MAX_FILES+' 个文件，扫描范围不完整。');
        return;
      }
      files.push(path);
    }
  };
  const entry = await lstat(root).catch(() => null);
  if (entry?.isFile() && /\.(ets|ts)$/.test(root) && entry.size <= MAX_BYTES) return [root];
  if (entry?.isDirectory()) await walk(root);
  else incomplete.push('无法扫描 '+basename(root));
  return files;
}

/**
 * Bracket ranges of list-like containers (`List` / `Grid` / `WaterFlow`).
 *
 * The rule used to be file-level: a single `List(` anywhere flagged every
 * `ForEach(` in the file, so a 4-item tab bar inside `Row()` was reported as a
 * long-list problem (found on WindwindLure, 2026-11-22). Only a `ForEach` that
 * actually sits inside a container is a long-list candidate.
 */
function listContainerRanges(lines: string[]): Array<{ start: number; end: number }> {
  const open: Array<{ depth: number; start: number }> = [];
  const ranges: Array<{ start: number; end: number }> = [];
  let depth = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index] ?? '';
    const line = isComment(raw) ? '' : raw;
    const opens = (line.match(/\{/g) ?? []).length;
    const closes = (line.match(/\}/g) ?? []).length;
    if (LAZY_LIST.test(line) && opens > 0) open.push({ depth, start: index });
    depth += opens - closes;
    while (open.length > 0 && depth <= (open[open.length - 1]?.depth ?? 0)) {
      const block = open.pop();
      if (block !== undefined) ranges.push({ start: block.start, end: index });
    }
  }
  for (const block of open) ranges.push({ start: block.start, end: lines.length - 1 });
  return ranges;
}

/**
 * Scan one workspace for ArkTS/ArkUI pitfalls.
 * @param root - absolute directory to scan.
 * @param includeWarnings - include `warn` hits (default true).
 * @param now - ISO timestamp.
 * @param options - `sinceMs`: only files modified at/after this epoch (incremental).
 */
export async function scanWorkspace(
  root: string,
  includeWarnings = true,
  now = new Date().toISOString(),
  options: { sinceMs?: number } = {}
): Promise<ScanReport> {
  const incomplete: string[] = [];
  const files = await collectFiles(root, incomplete, options.sinceMs);
  const hits: ScanHit[] = [];
  let scanned = 0;

  for (const file of files) {
    const rel = file === root ? basename(file) : relative(root, file).replace(/\\/g, '/');
    let text: string;
    try {
      text = await readFile(file, 'utf8');
    } catch {
      incomplete.push('无法读取 '+rel);
      continue;
    }
    scanned += 1;
    const original = text.replace(/\r\n/g, '\n').split('\n');
    text = ruleSource(text);
    const lines = text.replace(/\r\n/g, '\n').split('\n');

    // STATE-NESTED-01: nested property assignment is not observed by the state
    // framework. Array APIs (push/pop/…) ARE observed on current ArkUI, so they
    // are deliberately not flagged.
    for (const match of text.matchAll(STATE_DECLARATION)) {
      const name = match[1];
      if (name === undefined) continue;
      // `(?<![=!<>])=(?!=)` keeps comparisons out of the rule: `this.post.imageColors.length === 0`
      // is a read, not a nested assignment (false positive found on WindwindLure, 2026-11-22).
      const nested = new RegExp(
        `this\\.${name}\\.([A-Za-z_$][\\w$]*)\\.([A-Za-z_$][\\w$]*)\\s*(?<![=!<>])=(?!=)`,
        'g'
      );
      const arrayItem = new RegExp(
        `this\\.${name}\\[[^\\]]+\\]\\.([A-Za-z_$][\\w$]*)\\s*(?<![=!<>])=(?!=)`,
        'g'
      );
      for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index] ?? '';
        if (isComment(line)) continue;
        nested.lastIndex = 0;
        arrayItem.lastIndex = 0;
        if (nested.test(line) || arrayItem.test(line)) {
          hits.push(hit('STATE-NESTED-01', rel, index + 1, original[index] ?? ''));
        }
      }
    }

    // Line-level rules.
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] ?? '';
      if (isComment(line)) continue;
      if (ANY_RULE.test(line)) hits.push(hit('ARKTS-ANY-001', rel, index + 1, original[index] ?? ''));
      if (OHOS_MODULE.test(line)) hits.push(hit('ARKTS-IMPORT-KIT', rel, index + 1, original[index] ?? ''));
      if (FAKE_PACKAGE.test(line)) hits.push(hit('OHPM-FAKE-001', rel, index + 1, original[index] ?? ''));
    }

    // File-level rules.
    if (V1_DECORATORS.test(text) && V2_DECORATORS.test(text)) {
      const line = lines.findIndex((candidate) => V2_DECORATORS.test(candidate));
      hits.push(hit('ARKTS-V1V2-MIX', rel, line >= 0 ? line + 1 : 1, original[line >= 0 ? line : 0] ?? ''));
    }
    if (!/LazyForEach\s*\(/.test(text)) {
      const ranges = listContainerRanges(lines);
      const forEachLine = lines.findIndex(
        (candidate, index) =>
          !isComment(candidate) &&
          /ForEach\s*\(/.test(candidate) &&
          ranges.some((range) => index >= range.start && index <= range.end)
      );
      if (forEachLine >= 0) {
        hits.push(hit('PERF-LIST-FOREACH', rel, forEachLine + 1, original[forEachLine] ?? ''));
      }
    }
    if (TIMER_SET.test(text) && !TIMER_CLEAR.test(text)) {
      const line = lines.findIndex((candidate) => TIMER_SET.test(candidate));
      hits.push(hit('LIFECYCLE-TIMER', rel, line >= 0 ? line + 1 : 1, original[line >= 0 ? line : 0] ?? ''));
    }
    if (BUTTON_OR_CLICK.test(text) && !A11Y_TEXT.test(text)) {
      const line = lines.findIndex((candidate) => BUTTON_OR_CLICK.test(candidate));
      hits.push(hit('A11Y-TEXT-001', rel, line >= 0 ? line + 1 : 1, original[line >= 0 ? line : 0] ?? ''));
    }
  }

  const visible = includeWarnings ? hits : hits.filter((entry) => entry.severity === 'must');
  return {
    schemaVersion: 1,
    scannedAt: now,
    root,
    files: scanned,
    hits: visible,
    ...(incomplete.length ? {incomplete:[...new Set(incomplete)]} : {}),
    counts: {
      must: visible.filter((entry) => entry.severity === 'must').length,
      warn: visible.filter((entry) => entry.severity === 'warn').length
    }
  };
}

/** Resolve and validate a scan path inside the workspace. */
export function resolveScanRoot(workspace: string, requested?: string): string {
  const root = requested === undefined ? workspace : isAbsolute(requested) ? requested : resolve(workspace, requested);
  const rel = relative(workspace, root);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`扫描路径必须位于工作区内：${requested ?? ''}`);
  }
  return root;
}
