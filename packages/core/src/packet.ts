import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import { promisify } from 'node:util';
import type { SharedPaths } from './paths.js';
import { displayPath } from './paths.js';
import { resolveScanRoot, scanWorkspace, type ScanReport } from './scan.js';
import { nextIndex } from './state.js';
import { writeTextAtomic, readTextOrNull } from './util/fs.js';
import { fail, ok } from './result.js';
import type { Check, Finding, TaskPack } from './model.js';
import { verifiedLogs, sourceStamp } from './verification.js';
import { brief, writeInsights } from './insights.js';
import { analyzeImpact, singleFileImpact } from './impact.js';
import { checkCall, inferredCall, type ExpectedCall } from './sourceFacts.js';
import { inspectLightEvidence } from './lightEvidence.js';

const run = promisify(execFile);
const limit = 512 * 1024;
const digest = (value: Buffer) => createHash('sha256').update(value).digest('hex');

async function source(paths: SharedPaths, file: string) {
  if (isAbsolute(file) || !/\.(ets|ts)$/.test(file) || /[\r\n]/.test(file)) throw Error('请指定工程内的 ArkTS 源文件。');
  const root = await realpath(paths.workspace);
  const path = resolveScanRoot(root, file);
  const info = await lstat(path);
  if (!info.isFile() || info.size > limit || await realpath(path) !== path ||
      relative(paths.shared, path).split(/[\\/]/)[0] !== '..' ||
      /(^|[\\/])(\.git|\.shared|oh_modules|node_modules|build)([\\/]|$)/i.test(file)) {
    throw Error('拒绝链接、生成目录或超过 512 KiB 的源文件。');
  }
  return readFile(path);
}

// No shell, external diff driver, text conversion, delivery messages or conversation history.
async function changes(paths: SharedPaths, single?: string) {
  const cwd = paths.workspace;
  const gitFile = single?.replaceAll('\\','/');
  const git = async (...args: string[]) => (await run('git',
    ['--no-optional-locks','-c','core.fsmonitor=false','-c','core.quotePath=false', ...args],
    {cwd, windowsHide:true, timeout:10000, maxBuffer:limit})).stdout;
  const additions = async (file: string) => {
    const lines = (await source(paths, file)).toString('utf8').trimEnd().split('\n');
    return '--- /dev/null\n+++ b/' + file + '\n@@ -0,0 +1,' + lines.length + ' @@\n' +
      lines.map(line => '+' + line).join('\n') + '\n';
  };
  const hasRepo = await git('rev-parse','--is-inside-work-tree').then(v=>v.trim()==='true',()=>false);
  if (!hasRepo) {
    if (single) return {diff: await additions(single)};
    throw Error('完整审计包需要 Git 工作树和 HEAD，无法生成可靠 diff。');
  }
  const scope = gitFile ? [':(literal)' + gitFile] : [
    '*.ets','*.ts',':(exclude)**/.shared/**',':(exclude)**/node_modules/**',':(exclude)**/oh_modules/**',':(exclude)**/build/**'
  ];
  const head = await git('rev-parse','--verify','HEAD').then(s=>s.trim(),()=>null);
  if (!head) {
    if (single) return {diff: await additions(single)};
    throw Error('完整审计包需要已提交的 Git 基线。');
  }
  let diff = await git('diff','--relative','--no-ext-diff','--no-textconv','--no-renames',head,'--',...scope);
  const untracked = (await git('ls-files','--others','--exclude-standard','-z','--',...scope)).split('\0').filter(Boolean);
  for (const file of untracked) {
    diff += await additions(file);
    if (Buffer.byteLength(diff) > limit) throw Error('diff 过大，请拆分任务。');
  }
  const impact = single ? undefined : (await analyzeImpact(paths,head)).impact;
  if (impact) {
    for (const c of impact.changes) {
      if (!/\.(ets|ts)$/i.test(c.file))
        diff += '\n[input '+c.status+'] '+c.file+(c.keys.length?' · '+c.keys.join(', '):'')+'\n';
      if (Buffer.byteLength(diff)>limit) throw Error('diff 过大，请拆分任务。');
    }
  }
  if (!diff) throw Error('未检测到相对 HEAD 的文件变更，请检查路径或 Git 忽略规则。');
  return {diff, impact};
}

const json = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

export async function makePacket(paths: SharedPaths, task: TaskPack, scan: ScanReport) {
  const {logs, errors, stamp} = await verifiedLogs(paths, task.specVersion);
  const {diff,impact} = await changes(paths);
  if (impact?.stamp !== stamp || await sourceStamp(paths) !== stamp) throw Error('生成审计包期间源码变化，请重新取证。');
  const packet = { task, diff, buildLogs: {logs, errors:[...errors,...(scan.incomplete??[])], staticChecks: scan.hits, stamp, impact} };
  const file = join(paths.artifactsDir, 'review-v' + task.specVersion + '.json');
  await writeTextAtomic(file, json(packet));
  return {file:displayPath(paths, file), packet};
}

export async function lightScan(paths: SharedPaths, file: string, requirement: string, expectedCall?: ExpectedCall) {
  const before = await source(paths, file);
  const scan = await scanWorkspace(resolveScanRoot(paths.workspace, file));
  if (scan.files !== 1 || !before.toString('utf8').trim()) throw Error('没有可检查的源文件。');
  const {diff} = await changes(paths, file);
  if (diff.split('\n').filter(line=>/^[+-](?![+-]{2})/.test(line)).length > 200)
    return fail('单文件变更超过 200 行，请使用完整流程。');
  if (!before.equals(await source(paths, file))) return fail('扫描期间源码已变，请重试。');
  const id = await nextIndex(paths.artifactsDir, 'light');
  const inferred = inferredCall(requirement);
  if (inferred && expectedCall && (expectedCall.callee !== inferred.callee || expectedCall.value !== inferred.value ||
      (inferred.event && inferred.event !== expectedCall.event))) return fail('调用断言与任务要求冲突。');
  const task = {requirement, criterionId:'L-01', file, sha256:digest(before), expectedCall:expectedCall ?? inferred};
  const packet = {task, diff, buildLogs:{staticChecks:scan.hits,impact:singleFileImpact(file,before.toString('utf8'),task.sha256)}};
  const path = join(paths.artifactsDir,'light-' + id + '.json');
  await writeTextAtomic(path, json(packet));
  return ok('轻量扫描 #' + id + ' · must ' + scan.counts.must + ' / warn ' + scan.counts.warn, {
    files:[displayPath(paths,path)], detail:json(packet),
    next:'将此 JSON 单独交给独立审计者。用 dwguard_audit 提交 lightScan=' + id + ' 与一条 L-01 检查。'
  });
}

export async function lightAudit(paths: SharedPaths, id: number, checks: readonly Check[], findings: readonly Finding[]) {
  const result = join(paths.artifactsDir,'light-verdict-' + id + '.json');
  if (await readTextOrNull(result) !== null) return fail('这次轻量扫描已审计，禁止重复审计。');
  const raw = await readTextOrNull(join(paths.artifactsDir,'light-' + id + '.json'));
  if (!raw) return fail('找不到轻量扫描记录。');
  const {task} = JSON.parse(raw);
  const check = checks[0];
  if (checks.length !== 1 || check?.criterionId !== 'L-01' || !check.evidence.trim())
    return fail('轻量审计要求一条 L-01 记录和独立证据。');
  const bytes = await source(paths, task.file);
  if (digest(bytes) !== task.sha256) return fail('源码已变，请重新扫描。');
  // Derive blockers again rather than trusting a client-provided pass or a mutable hit list.
  const scan = await scanWorkspace(resolveScanRoot(paths.workspace, task.file));
  if (scan.files !== 1 || !bytes.equals(await source(paths,task.file))) return fail('扫描失效，请重新检查。');
  const text = bytes.toString('utf8');
  const inspection = inspectLightEvidence(check, text, task.file, task.sha256);
  const call = task.expectedCall ? checkCall(text, task.expectedCall) : undefined;
  const level = call && call.status !== 'verified' ? call.status : inspection.level;
  const errors = scan.hits.filter(h=>h.severity==='must').map(h=>h.ruleId + ' ' + h.file + ':' + h.line);
  if (check.result !== 'pass') errors.push(check.result + ' ' + check.evidence);
  if (check.result === 'pass' && inspection.level !== 'verified' && inspection.level !== 'reviewed') {
    errors.push(...inspection.reasons);
  }
  if (call && call.status !== 'verified') errors.push(call.message);
  for (const f of findings) if (f.severity !== 'minor' && f.status === 'open') errors.push(f.title);
  const pass = errors.length === 0;
  const verifiedCheck = { ...check, evidenceLevel: level };
  const impact=singleFileImpact(task.file,text,task.sha256);
  const {comparison,html,info}=await writeInsights(paths,{kind:'light',id,scope:[task.file,task.requirement,task.expectedCall],
    title:task.requirement,passed:pass,time:new Date().toISOString(),report:scan,impact,call,
    checks:[verifiedCheck],findings,errors:check.result==='pass' &&
      (inspection.level==='failed'||inspection.level==='unverified') ? inspection.reasons : []});
  await writeTextAtomic(result, json({
    task,comparison,impact,
    check: verifiedCheck,
    findings,
    errors,
    pass,
    evidenceLevel: level,
    verification: { level, call, reasons: call ? [...inspection.reasons, call.message] : inspection.reasons,
      facts: inspection.facts, sourceSha256: task.sha256 }
  }));
  const label = !pass && level !== 'unverified' ? 'Failed' : level === 'verified' ? 'Verified' : level === 'reviewed' ? 'Reviewed' : level === 'failed' ? 'Failed' : 'Unverified';
  return (pass ? ok : fail)(pass ? `轻量审计通过 [${label}]，仅覆盖指定文件。` : `轻量审计未通过 [${label}]，交由人工处理。`, {
    files:[displayPath(paths,result),displayPath(paths,html)], detail:[errors.join('\n') || check.evidence,brief(info)].join('\n'),
    next:pass ? '向用户展示结果。' : '修复后另行扫描，或升级到完整流程。'
  });
}
