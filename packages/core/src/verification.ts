import { scanWorkspace } from './scan.js';
import { withFileLock } from './lockfile.js';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, readdir, lstat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { readProjectInfo, type ProjectApiVersions } from './harmonyProject.js';
import type { SharedPaths } from './paths.js';
import { readTextOrNull, writeTextAtomic } from './util/fs.js';
import { readState } from './state.js';

const skip = new Set(['.git', '.idea', '.hvigor', '.shared', '.preview', 'build', 'oh_modules', 'node_modules', 'dist']);
const inputs = /(?:\.(?:ets|ts)|^(?:build-profile|oh-package(?:-lock)?|module|app|code-linter)\.json5)$/i;

export function trackedInput(path: string): boolean {
  const parts=path.split('/');
  return !parts.some(name=>skip.has(name)) &&
    (inputs.test(parts.at(-1)!) || /(?:^|\/)resources\//i.test(path));
}

// Hash code, build inputs and every resource file. Resource files (string.json,
// colors, floats, media, module profiles, page registration) change the UI and
// must invalidate old build/lint/audit evidence. Never copy signing config.
export async function sourceStamp(paths: SharedPaths, visit?: (file:string, data:Buffer)=>void) {
  const hash = createHash('sha256');
  const walk = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries.sort((a,b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const path = join(dir, entry.name);
      if (skip.has(entry.name) || path === paths.shared) continue;
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) {
        const relativePath = relative(paths.workspace, path).replaceAll('\\', '/');
        if (!trackedInput(relativePath)) continue;
        const bytes = await readFile(path);
        visit?.(relativePath, bytes);
        hash.update(JSON.stringify([relativePath, bytes.length])).update(bytes);
      }
    }
  };
  await walk(paths.workspace);
  return hash.digest('hex');
}

/** Keep CLI arguments and acceptance requirements aligned, even without compileSdkVersion. */
export function compatibilityRange(sdk: ProjectApiVersions) {
  return {
    source: sdk.compileSdkVersion ?? sdk.targetSdkVersion ?? sdk.compatibleSdkVersion,
    target: sdk.compatibleSdkVersion ?? sdk.targetSdkVersion
  };
}

type Action = 'build' | 'lint' | 'compat';
export interface CheckLog {
  id: string;
  action: Action;
  specVersion: number;
  stamp: string;
  exitCode: number | null;
  reason: string;
  warning?: string;
  log: string;
}

const location = (paths: SharedPaths, action: Action) => join(paths.artifactsDir, 'check-' + action + '.json');

export async function startCheck(paths: SharedPaths, action: Action, now: string) {
  const specVersion = (await readState(paths, now)).specVersion;
  const stamp = await sourceStamp(paths);
  const pending: CheckLog = {id:randomUUID(), action, specVersion, stamp, exitCode: null, reason: '未完成', log: ''};
  const save = (record: CheckLog) => writeTextAtomic(location(paths, action), JSON.stringify(record, null, 2) + '\n');
  const lock = location(paths, action) + '.lock';
  await withFileLock(lock, () => save(pending));
  return async (code: number | null, output: string, changes?: number | null) => {
    const clean = output.replace(/\x1b\[[0-9;]*m/g, '');
    let reason = code === 0 ? '' : '命令失败';
    let warning: string | undefined;
    if (action === 'lint' && code === 0 && !/Errors:\s*\d+\b/i.test(clean))
      reason = '无法核实 lint 的错误数，请检查 CLI 输出。';
    if (action === 'lint' && code === 0 && /Files checked:\s*0\b/i.test(clean)) {
      // Some CLI versions count paths in reported issues, not all inputs.
      const scan = await scanWorkspace(paths.workspace);
      if (scan.files === 0 || scan.counts.must || !/Errors:\s*0\b/i.test(clean)) {
        reason = '覆盖无法确认，补充扫描缺少源码或存在 must 问题';
      } else {
        warning = 'lint 报告 0 个文件，覆盖未知。另行静态扫描 ' + scan.files + ' 个文件，无 must 命中。';
      }
    }
    if (action === 'lint' && /Errors:\s*[1-9]/i.test(clean)) reason = '发现 lint 错误';
    if (action === 'compat' && changes !== 0) reason = changes == null ? '无法解析兼容性结果' : '有 API 兼容性变更，需人工核查';
    if (await sourceStamp(paths) !== stamp) reason = '检查期间源码发生变化';
    return withFileLock(lock, async () => {
      // A slower, older process must not replace a newer failure with its own success.
      const current = await readTextOrNull(location(paths, action));
      if (!current || JSON.parse(current).id !== pending.id)
        return {reason:'已有更新的检查，本次结果不用于验收。', warning:undefined};
      await save({...pending, exitCode: code, reason, warning, log: clean.slice(-12000)});
      return {reason, warning};
    });
  };
}

export async function verifiedLogs(paths: SharedPaths, specVersion: number) {
  const logs: CheckLog[] = [];
  const errors: string[] = [];
  const profile = await lstat(join(paths.workspace,'build-profile.json5')).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== 'ENOENT') throw e;
    return null;
  });
  const required = new Set<Action>();
  if (profile) {
    if (!profile.isFile()) throw Error('build-profile.json5 必须是普通文件');
    required.add('build');
    required.add('lint');
    const {source, target} = compatibilityRange(readProjectInfo(paths.workspace).apiVersions);
    if (source && target && source !== target) required.add('compat');
  }
  const stamp = await sourceStamp(paths);
  for (const action of ['build','lint','compat'] as const) {
    const raw = await readTextOrNull(location(paths, action));
    const record = raw && JSON.parse(raw) as CheckLog;
    if (!record || record.specVersion !== specVersion) {
      if (required.has(action)) errors.push(action + ' 缺少本版证据');
      continue;
    }
    if (record.stamp !== stamp || record.action !== action) {
      errors.push(action + ' 证据已过期');
      continue;
    }
    if (record.exitCode !== 0 || record.reason !== '') errors.push(action + ' ' + (record.reason || '检查未通过'));
    logs.push({id:record.id, action, specVersion, stamp, exitCode:record.exitCode, reason:record.reason, warning:record.warning, log:record.log});
  }
  return {logs, errors, stamp, warnings:logs.flatMap(r=>r.warning ? [r.warning] : [])};
}
