import { analyzeImpact, saveBaseline } from '../impact.js';
import { brief, writeInsights } from '../insights.js';
import { lightScan, makePacket } from '../packet.js';
import { optionalEnum, requiredString, requiredLiteral } from './args.js';
import { requireSpec } from './common.js';
/**
 * `dwguard_scan` — independent ArkTS/ArkUI static checks for the audit.
 *
 * Runs over the workspace (read-only), writes `artifacts/scan-<n>.json`, and
 * returns rule-ID findings with file:line evidence. The audit skill folds
 * `must` hits into the delivery findings, so "I read the code" stops being the
 * only code evidence.
 *
 * @module dwguard-hmos-core/tools/scan
 */

import type { ToolDefinition, ToolRunContext } from '../contract.js';

import type { Options } from '../config.js';
import type { HostServices } from '../contract.js';
import { displayPath } from '../paths.js';
import { ok, presentCall, renderResult, RESULT_SCHEMA, type ToolResult } from '../result.js';
import { resolveScanRoot, scanWorkspace } from '../scan.js';
import { ensureShared } from '../scaffold.js';
import { nextIndex } from '../state.js';
import { writeTextAtomic } from '../util/fs.js';
import { nowIso, table } from '../util/md.js';
import { asRecord, optionalBoolean, optionalString } from './args.js';
import { pathsOf } from './common.js';

const TOOL = 'dwguard_scan';

/**
 * Create the `dwguard_scan` tool.
 * @param options - resolved plugin options.
 * @param ctx - injected host services.
 */
export function createScanTool(options: Options, ctx: HostServices): ToolDefinition<unknown, ToolResult> {
  return {
    name: 'dwguard_scan',
    description:
      'mode=impact: return changed inputs, affected pages and a recheck plan without executing it. mode=light: scan one changed file and requirement, then audit L-01 with the returned lightScan number. mode=review: export only task, source diff and verification logs for a fresh auditor. ' +
      'Run independent ArkTS/ArkUI static checks over the workspace (read-only): @State array mutation, any, old @ohos.* imports, V1/V2 mixing, fake OHPM packages, ForEach vs LazyForEach, timer leaks, missing accessibility text. ' +
      'Writes `artifacts/scan-<n>.json` and returns rule-ID hits with file:line. 审计前先跑它，must 级命中要进 `dwguard_audit` 的 findings。',
    parameters: {
      mode: { type: 'string', enum: ['static','light','review','impact'], description: 'static 普通扫描，light 单文件，review 独立审计包，impact 变更影响与重验清单。' },
      expectedCall: {
        type:'object',additionalProperties:false,description:'轻量检查时冻结唯一直接调用及预期字符串实参，例如 onClick → updateLabel。复杂表达式需复核。',
        properties:{event:{type:'string'},callee:{type:'string',required:true},value:{type:'string',required:true}}
      },
      requirement: { type:'string', description:'轻量模式的可观察验收要求。' },
      path: {
        type: 'string',
        description: '相对工作区的扫描路径（默认整个工作区）。'
      },
      includeWarnings: {
        type: 'boolean',
        description: '是否包含 warn 级结果（默认 true）。'
      }
    },
    output: { schema: RESULT_SCHEMA, render: renderResult },
    async execute(rawArgs: unknown, exec: ToolRunContext): Promise<ToolResult> {
      const args = asRecord(rawArgs, TOOL);
      const requested = optionalString(args, 'path', TOOL, 400);
      const includeWarnings = optionalBoolean(args, 'includeWarnings', true);
      const paths = await pathsOf(exec, { options, ctx }, TOOL);
      const mode = optionalEnum(args, 'mode', ['static','light','review','impact'] as const, TOOL) ?? 'static';
      if (mode === 'light') {
        const call=args.expectedCall === undefined ? undefined : asRecord(args.expectedCall, TOOL);
        const expected=call && {callee:requiredString(call,'callee',TOOL,80),event:optionalString(call,'event',TOOL,80),
          value:requiredLiteral(call,'value',TOOL,500)};
        if (expected && [expected.callee,expected.event].some(s=>s && !/^[A-Za-z_$][\w$]*$/.test(s)))
          throw Error('请使用单个事件名或方法名。');
        return lightScan(paths,requiredString(args,'path',TOOL,400),requiredString(args,'requirement',TOOL,2000),expected);
      }
      if (args.expectedCall !== undefined) throw Error('expectedCall 仅在轻量模式可用。');
      if ((mode === 'impact' || mode === 'review') && requested) throw Error('完整审计包必须覆盖整个工程。');
      const task = mode === 'review' ? await requireSpec(paths,options,TOOL) : null;
      const root = resolveScanRoot(paths.workspace, requested);
      const now = nowIso();
      const report = await scanWorkspace(root, includeWarnings, now);

      await ensureShared(paths);
      const index = await nextIndex(paths.artifactsDir, 'scan');
      const scanFile=paths.artifactsDir+'/scan-'+index+'.json';
      const files=[displayPath(paths,scanFile)];
      let summary='';
      if (!task && root===paths.workspace) {
        const data=await analyzeImpact(paths);
        const {impact}=data;
        const kind=mode==='impact'?'impact':'scan';
        const {comparison,html,info}=await writeInsights(paths,{id:index,kind,scope:[includeWarnings],
          title:kind==='scan'?'源码扫描与问题变化':'变更影响与重验计划',time:now,report,impact,sourceIndex:data.index});
        await writeTextAtomic(scanFile, JSON.stringify({...report,impact,comparison},null,2)+'\n');
        await saveBaseline(paths,data);
        files.push(displayPath(paths,html));
        summary=brief(info);
        if (kind==='impact') return ok('变更分析 · '+impact.changes.length+' 个输入 · '+impact.pages.length+' 个关联页面',{
          files,detail:JSON.stringify(impact),next:summary
        });
      } else await writeTextAtomic(scanFile, JSON.stringify(report,null,2)+'\n');

      if (task) {
        const packet = await makePacket(paths,task,report);
        return ok('独立审计包已生成，尚未验收。', {
          detail:JSON.stringify(packet.packet), files:[packet.file], next:'仅把此文件交给新的审计会话，优先选用不同于执行方的模型。不要附带聊天记录或交付自述。'
        });
      }
      const top = report.hits.slice(0, 24).map((entry) => [
        `\`${entry.ruleId}\``,
        entry.severity === 'must' ? 'must' : 'warn',
        `${entry.file}:${entry.line}`,
        entry.message
      ]);
      const detail = [
        `扫描 ${report.files} 个文件（\`${displayPath(paths, root)}\`）：must ${report.counts.must} · warn ${report.counts.warn}。`,
        '',
        summary,
        ...(report.incomplete??[]),
        report.hits.length === 0 ? '已扫描范围内未命中已知规则。' : table(['规则', '级别', '位置', '问题'], top),
        report.hits.length > top.length ? `\n（仅列前 ${top.length} 条，完整结果见 JSON。）` : '',
        '',
        report.hits.some((entry) => entry.severity === 'must')
          ? '**must 级命中不能直接进审计通过**：修正后请重新扫描。'
          : report.incomplete?.length?'覆盖不完整，完整验收将被阻止。':'没有 must 级命中；warn 级按需处理。'
      ]
        .filter((line) => line.length > 0)
        .join('\n');

      return ok(
        `静态扫描：${report.files} 个文件，must ${report.counts.must} / warn ${report.counts.warn}。`,
        {
          detail,
          files,
          next:
            report.counts.must > 0
              ? '把 must 级命中写成审计 findings（带规则 ID 与 file:line），或让 DevEco 修完再扫一次。'
              : '继续按 `hmos-audit-playbook` 取证：截图 / 布局树 / 日志 / 数值。'
        }
      );
    },
    presentCall(args) {
      return presentCall('Static scan · ArkTS', 'other', args);
    }
  };
}
