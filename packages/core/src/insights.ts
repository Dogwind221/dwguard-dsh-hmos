/** Summaries compare like-for-like checks. They are presentation data, never gate inputs. */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { lstat, readFile, realpath } from 'node:fs/promises';
import type { SharedPaths } from './paths.js';
import type { Check, Finding } from './model.js';
import type { Impact } from './impact.js';
import type { ScanReport } from './scan.js';
import type { CallFact } from './sourceFacts.js';
import { writeTextAtomic, readTextOrNull } from './util/fs.js';
import { renderReview } from './report.js';

type State='first'|'new'|'persistent';
export interface Issue {
  key:string; title:string; detail:string; location?:string; suggestion?:string; state?:State;
}
type Proof = {id:string; label:string; detail:string};
export type Comparison = {
  beforeId?:number; open:Issue[]; resolved:Issue[]; pending:Issue[];
  evidence:{id:string; label:string; detail:string; before?:string}[];
};
export interface Insights {
  kind:'light'|'audit'|'scan'|'impact';
  id:number; title:string; time:string; specVersion?:number; passed?:boolean;
  impact:Impact; comparison:Comparison; warnings:string[];
}
export type Summary = Pick<Insights,'kind'|'id'|'title'|'time'|'specVersion'|'passed'> & {
  comparison: Pick<Comparison,'beforeId'> & {open:Issue[];resolved:Issue[]; evidence:Comparison['evidence'];counts:{open:number;resolved:number;pending:number}};
  impact: {actions:Impact['actions'];pages:string[];changed:number;notes:string[]};
};
interface Input extends Omit<Insights,'comparison'|'warnings'> {
  scope:unknown;
  report:ScanReport;
  checks?:readonly Check[];
  findings?:readonly Finding[];
  errors?:readonly string[];
  warnings?:readonly string[];
  call?:CallFact;
  sourceIndex?:Record<string,{hash:string}>;
}
type Prior={id:number;issues:Issue[];proof:Proof[]};
const cap=(s:string)=>s.slice(0,350);
const keyOf=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

// No arbitrary artifact names supplied by a client. Ignore incomplete / invalid prior projections.
async function readLocal<T>(file:string):Promise<T|undefined> {
  try {
    const entry=await lstat(file);
    if (!entry.isFile() || entry.size>4*1024*1024) return;
    return JSON.parse((await readTextOrNull(file))??'null') ?? undefined;
  } catch { return; }
}

function proofFor(check:Check):Proof {
  const ev=check.structuredEvidence;
  return {id:[check.criterionId,check.family,check.device].filter(Boolean).join(' · '),
    label:check.evidenceLevel ?? check.result,
    detail:cap(ev?ev.file+':'+ev.line+'  '+ev.quote+'  ·  提交的期望 '+ev.expected+' / 实际 '+ev.actual:check.evidence)};
}

function compare(current:Prior, prior:Prior|undefined, incomplete:boolean):Comparison {
  const left=new Map<string,Issue[]>();
  for (const issue of prior?.issues??[]) {
    if (!left.has(issue.key)) left.set(issue.key,[]);
    left.get(issue.key)!.push(issue);
  }
  const open=current.issues.map((issue):Issue=>({...issue,
    state:!prior?'first':left.get(issue.key)?.pop()?'persistent':'new'}));
  const resolved:Issue[]=[],pending:Issue[]=[];
  const evidence=current.proof.map(p=>({...p,before:prior?.proof.find(prev=>prev.id===p.id)?.detail}));
  for (const issue of [...left.values()].flat()) {
    const unmatched=issue.key.startsWith('check:') &&
      !current.proof.some(p=>'check:'+p.id===issue.key && ['verified','reviewed'].includes(p.label));
    // A missing manual finding or an incomplete re-scan does not prove a fix.
    const absent=issue.key.startsWith('finding:') && !current.proof.some(p=>'finding:'+p.id===issue.key && p.label==='fixed');
    (incomplete||unmatched||absent ? pending : resolved).push(issue);
  }
  return {beforeId:prior?.id,open,resolved,pending,evidence};
}

/** Show a resolved rule's original location only when it still identifies the same declaration.
 * Use the in-memory index, never arbitrary paths from a previous report. */
async function compareLines(paths:SharedPaths,c:Comparison,index:Input['sourceIndex']) {
  if (!index) return;
  const snippets:Comparison['evidence']=[];
  const root=await realpath(paths.workspace);
  for (const i of c.resolved.filter(v=>v.key.startsWith('rule:')).slice(0,32)) {
    const where=/^(.+\.(?:ets|ts)):(\d+)$/.exec(i.location??'');
    if (!where || !Object.hasOwn(index,where[1]!)) continue;
    const file=where[1]!, line=Number(where[2]);
    const target=join(root,file);
    try {
      const entry=await lstat(target);
      if (!entry.isFile() || entry.size>512*1024 || await realpath(target)!==target) continue;
      const bytes=await readFile(target);
      if (createHash('sha256').update(bytes).digest('hex')!==index[file]!.hash) continue;
      const detail=bytes.toString('utf8').split(/\r?\n/)[line-1]?.trim();
      const anchor=/^(?:(?:export|private|public|protected|readonly|const|let|var|function|class|struct)\s+)*[\p{L}_$][\p{L}\p{N}_$]*/u;
      const name=anchor.exec(i.detail)?.[0];
      if (!detail || !name || anchor.exec(detail)?.[0]!==name || detail===i.detail) continue;
      snippets.push({id:i.location!,label:'source',before:i.detail,detail:cap(detail)});
    } catch { /* A stale line preview cannot establish or change a verdict. */ }
  }
  c.evidence.unshift(...snippets);
}

export function project(info:Insights):Summary {
  const {kind,id,title,time,specVersion,passed,comparison:c,impact:p}=info;
  return {kind,id,title:cap(title),time,specVersion,passed,
    comparison:{beforeId:c.beforeId,open:c.open.slice(0,4),resolved:c.resolved.slice(0,3),
      evidence:c.evidence.filter(v=>v.before && v.before!==v.detail).slice(0,3),
      counts:{open:c.open.length,resolved:c.resolved.length,pending:c.pending.length}},
    impact:{actions:p.actions,pages:p.pages.slice(0,6),changed:p.changes.length,notes:p.notes.slice(0,3)}};
}

function issueShape(i:Issue) {
  return typeof i?.key==='string' && typeof i.title==='string' && typeof i.detail==='string' &&
    [i.suggestion,i.state,i.location].every(v=>v===undefined || typeof v==='string') &&
    Object.keys(i).every(k=>['key','title','detail','suggestion','state','location'].includes(k));
}

function proofShape(p:Proof & {before?:string}) {
  return typeof p?.id==='string' && typeof p.label==='string' && typeof p.detail==='string' &&
    (p.before===undefined || typeof p.before==='string') &&
    Object.keys(p).every(k=>['id','label','detail','before'].includes(k));
}

export async function readInsights(paths:SharedPaths, specVersion?:number) {
  const view=await readLocal<Summary>(join(paths.artifactsDir,'insights-latest.json'));
  if (!view || (view.specVersion!=null && view.specVersion!==specVersion) ||
      !Array.isArray(view.comparison?.open) || !Array.isArray(view.comparison.resolved) ||
      !Array.isArray(view.comparison.evidence) || !view.comparison.counts ||
      !Array.isArray(view.impact?.actions) || !Array.isArray(view.impact?.pages) ||
      !Array.isArray(view.impact?.notes)) return;
  const {kind,id,title,time,passed,impact:p,comparison:c}=view;
  const {open,resolved,pending}=c.counts;
  if (!['light','audit','impact','scan'].includes(kind) || !Number.isSafeInteger(id) ||
    typeof time!=='string' || typeof title!=='string' || (passed!==undefined && typeof passed!=='boolean') ||
    (c.beforeId!==undefined && !Number.isSafeInteger(c.beforeId)) ||
    ![open,resolved,pending,p.changed].every(n=>Number.isSafeInteger(n)&&n>=0) ||
    !c.open.every(issueShape) || !c.resolved.every(issueShape) || !c.evidence.every(proofShape) ||
    ![...p.pages,...p.notes].every(v=>typeof v==='string') ||
    !p.actions.every(a=>[a?.id,a?.title,a?.reason,a?.method].every(s=>typeof s==='string'))) return;
  // Project known fields only. A checked-out cache is not a trusted server response.
  return {kind,id,title:cap(title),time,passed,specVersion:view.specVersion,
    comparison:{beforeId:c.beforeId,counts:{open,resolved,pending},open:c.open.slice(0,4),
      resolved:c.resolved.slice(0,3),evidence:c.evidence.slice(0,3)},
    impact:{changed:p.changed,pages:p.pages.slice(0,6),notes:p.notes.slice(0,3),
      actions:p.actions.slice(0,16).map(({id,title,reason,method})=>({id,title,reason,method}))}};
}

export async function writeInsights(paths:SharedPaths,input:Input) {
  const {kind,id,title,time,specVersion,passed,impact,report,scope,call}=input;
  const dir=paths.artifactsDir;
  const key=keyOf([kind,scope]);
  const cache=join(dir,'comparison-'+key+'.json');
  const previous=await readLocal<Prior>(cache);
  const prior=previous && Number.isSafeInteger(previous.id) && previous.id<id && Array.isArray(previous.issues) &&
    previous.issues.every(issueShape) && Array.isArray(previous.proof) && previous.proof.every(proofShape) ? previous:undefined;
  const issues:Issue[]=report.hits.filter(h=>h.severity==='must').map(h=>({
    key:'rule:'+keyOf([h.ruleId,h.file,h.excerpt.trim()]),title:h.ruleId+' · '+h.message,
    detail:cap(h.excerpt),location:h.file+':'+h.line,suggestion:cap(h.suggestion)
  }));
  const proof:Proof[]=[];
  if (call) {
    const name=(call.event?call.event+' → ':'')+call.callee;
    proof.push({id:name,label:call.status,detail:call.message});
    if (call.status!=='verified') issues.push({key:'check:'+name,title:'调用实参与要求未对齐',detail:call.message,
      location:impact.changes[0]?.file+(call.line?':'+call.line:''),suggestion:'检查事件回调的参数并重新扫描。'});
  }
  for (const check of input.checks??[]) {
    const p=proofFor(check);
    proof.push(p);
    if (check.result!=='pass'||p.label==='unverified'||p.label==='failed') {
      if (call && call.status!=='verified') continue;
      issues.push({key:'check:'+p.id,title:p.id+' · '+(p.label==='unverified'?'证据不足':'检查未通过'),
        detail:kind==='light'?(input.errors?.[0]??p.detail):p.detail});
    }
  }
  for (const f of input.findings??[]) {
    const name=f.id+' · '+f.title;
    if (f.status==='open' && f.severity!=='minor')
      issues.push({key:'finding:'+name,title:cap(name),detail:cap(f.evidence),suggestion:f.suggestion && cap(f.suggestion)});
    else if (f.status==='fixed') proof.push({id:name,label:'fixed',detail:cap(f.evidence)});
  }
  for (const s of new Set([...(report.incomplete??[]),...(input.errors??[])])) {
    if (report.hits.some(h=>s.startsWith(h.ruleId+' ')) || call?.message===s ||
      issues.some(i=>i.detail===s || i.title.endsWith(' · '+s))) continue;
    issues.push({key:'gate:'+keyOf(s),title:'验收阻断',detail:cap(s)});
  }
  const current={id,issues,proof};
  const comparison=compare(current,prior,!!report.incomplete?.length);
  await compareLines(paths,comparison,input.sourceIndex);
  const warnings=[...(input.warnings??[]),...report.hits.filter(h=>h.severity==='warn')
    .map(h=>h.file+':'+h.line+' · '+h.message)];
  const info:Insights={kind,id,title,time,specVersion,passed,impact,comparison,warnings};
  const name=kind==='light'?'light-verdict-'+id:kind==='impact'?'impact-latest':kind==='scan'?'review-scan-'+id:'audit-'+id;
  const html=join(dir,name+'.html');
  await writeTextAtomic(html,renderReview(info));
  if (!previous || !Number.isSafeInteger(previous.id) || previous.id<id) {
    await writeTextAtomic(cache,JSON.stringify({...current,issues:[...issues,...comparison.pending]}));
    await writeTextAtomic(join(dir,'insights-latest.json'),JSON.stringify(project(info)));
  }
  return {comparison,html,info};
}

export function brief(info:Insights) {
  const {comparison:c,impact:p}=info;
  const summary=c.beforeId==null?'首次检查':'对比 #'+c.beforeId+'，新增 '+c.open.filter(i=>i.state==='new').length+
    '，仍存在 '+c.open.filter(i=>i.state==='persistent').length+'，未再检出 '+c.resolved.length+'，待核实 '+c.pending.length;
  return [summary+' · 当前问题 '+c.open.length,
    p.pages.length?'影响页面 '+p.pages.slice(0,6).join('、'):'',
    p.actions.length?'建议重验（未执行） '+p.actions.map(a=>a.title).join('；'):''].filter(Boolean).join('\n');
}
