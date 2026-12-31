/** Local change analysis. This is a recommendation, never evidence that a check ran. */
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat } from 'node:fs/promises';
import { join, posix, relative } from 'node:path';
import { promisify } from 'node:util';
import type { SharedPaths } from './paths.js';
import { sourceStamp, trackedInput } from './verification.js';
import { readTextOrNull, writeTextAtomic } from './util/fs.js';

type Change = {file:string;status:'added'|'modified'|'deleted'|'baseline';keys:string[]};
export type Action = {id:string; title:string; reason:string; method:string};
export type Impact = {
  basis:'HEAD'|'previous'|'initial'|'single';
  stamp:string;
  changes:Change[];
  affected:string[];
  pages:string[];
  actions:Action[];
  notes:string[];
};

type FileInfo = {hash:string; keys?:Record<string,string>};
type Index = Record<string,FileInfo>;
type Dependency = {file:string; page:boolean; imports:string[]; refs:string[]};
const sha=(value:string|Buffer)=>createHash('sha256').update(value).digest('hex');
const run=promisify(execFile);
const code=/\.(?:ets|ts)$/i;
const element=/\/element\/[^/]+\.json$/i;
const resource=/(?:^|\/)resources\//i;
const entryLimit=512*1024;

// Store only key names and fingerprints. Never persist resource values, media, or signing material.
function fingerprints(text:string):Record<string,string>|undefined {
  const keys:Record<string,string>={};
  try {
    for (const [kind,rows] of Object.entries(JSON.parse(text) as Record<string,unknown>)) {
      if (!Array.isArray(rows) || !/^\w+$/.test(kind)) return;
      for (const row of rows) {
        if (typeof row?.name!=='string' || !/^[\w.-]+$/.test(row.name)) return;
        keys[kind+'.'+row.name]=sha(JSON.stringify(row));
      }
    }
    return keys;
  } catch { return; }
}

function dependency(file:string, text:string):Dependency {
  const imports:string[]=[];
  for (const match of text.matchAll(/\b(?:from\s*|import\s*(?:\(\s*)?)['"](\.{1,2}\/[^'"\n]+)['"]/g)) {
    const base=posix.join(posix.dirname(file),match[1]!);
    imports.push(base,base+'.ets',base+'.ts',base+'/index.ets',base+'/index.ts');
  }
  const refs=Array.from(text.matchAll(/\$r\(\s*['"]app\.([\w.-]+)['"]\s*\)/g),m=>m[1]!);
  return {file,page:/(?:^|\/)pages\//i.test(file)||/@Entry\b/.test(text),imports,refs};
}

function changedKeys(file:string, old?:FileInfo, current?:FileInfo):string[] {
  if (/(?:^|\/)media\//.test(file)) return ['media.'+posix.parse(file).name];
  if (!element.test(file)) return [];
  const keys=new Set([...Object.keys(old?.keys??{}),...Object.keys(current?.keys??{})]);
  return [...keys].filter(key=>old?.keys?.[key]!==current?.keys?.[key]).sort();
}

export function recommend(changes: Change[], deps: Dependency[], notes:string[]) {
  const affected=new Set<string>(), keys=new Set<string>(), actions=new Map<string,Action>();
  const add=(id:string,title:string,reason:string,method:string)=>{
    if (!actions.has(id)) actions.set(id,{id,title,reason,method});
  };
  for (const {file,keys:changed} of changes) {
    const name=posix.basename(file);
    if (code.test(file)) affected.add(file);
    for (const key of changed) keys.add(key);
    add('build','重新构建并检查代码','工程输入发生变化','build · lint');
    if (code.test(file)) {
      add('scenario','回放主要操作，核对状态变化','页面或组件逻辑变化','scenario · uiassert');
      add('perf','复测首帧与连续操作耗时','代码执行路径可能变化','perf');
    }
    if (resource.test(file)||file.endsWith('.ets')) {
      add('screenshot','对照修复前后截图与布局','界面或资源变化','screenshot · layout');
      add('a11y','检查朗读名称、焦点顺序及对比度','界面内容或控件可能变化','a11y');
    }
    if (/string|plural/i.test(name)||changed.some(k=>/^(string|plural)\./.test(k)))
      add('locale','切换中英文和大字体，检查换行、截断与按钮文案','文案资源变化','uiassert · layout');
    if (/color|dark|float|media\//i.test(file))
      add('theme','对照深浅色、字号和不同屏宽','主题、尺寸或图片变化','screenshot · layout');
    if (/pages|router|module\.json5/i.test(name))
      add('navigation','复测入口、路由跳转与返回','页面注册或模块声明变化','scenario');
    if (name.endsWith('.json5') || code.test(file))
      add('compat','核对最低支持版本及 API 兼容性','源码或工程配置变化','compat');
    if (resource.test(file) && !changed.length)
      notes.push(name+' 未定位到具体资源键，请人工确认使用范围。');
  }
  // Reverse closure: changed resources → direct users → relative imports → pages.
  const reverse=new Map<string,Set<string>>();
  for (const d of deps) {
    if (d.refs.some(k=>keys.has(k))) affected.add(d.file);
    for (const path of d.imports) {
      if (!reverse.has(path)) reverse.set(path,new Set());
      reverse.get(path)!.add(d.file);
    }
  }
  for (const file of affected) for (const user of reverse.get(file)??[]) affected.add(user);
  const pages=deps.filter(d=>d.page&&affected.has(d.file)).map(d=>d.file).sort();
  if (pages.length) add('scenario','逐页回放主流程并核对关键控件','受影响页面需要回归','scenario · uiassert');
  if (changes.length && !pages.length) notes.push('没有定位到页面，请手动核对入口与调用链。');
  if (changes.length) notes.push('基于静态引用推断。动态资源、别名、跨模块引用和间接路由需人工复核。');
  return {affected:[...affected].sort(),pages,actions:[...actions.values()],notes:[...new Set(notes)]};
}

export function singleFileImpact(file:string, text:string, stamp:string): Impact {
  const changes:Change[]=[{file,status:'modified',keys:[]}];
  return {basis:'single',stamp,changes,...recommend(changes,[dependency(file,text)],['单文件检查未分析其他文件。'])};
}

const git=(paths:SharedPaths,...args:string[])=>run('git',
  ['--no-optional-locks','-c','core.fsmonitor=false','-c','core.quotePath=false',...args],
  {cwd:paths.workspace,windowsHide:true,timeout:10000,maxBuffer:entryLimit}).then(r=>r.stdout);

async function fromGit(paths:SharedPaths,index:Index,head:string,notes:string[]) {
  const scope=['.',...['.shared','build','dist','node_modules','oh_modules','.hvigor','.preview','.idea']
    .map(name=>':(exclude)**/'+name+'/**')];
  const diff=await git(paths,'diff','--relative','--no-ext-diff','--no-textconv','--no-renames','--name-status','-z',head,'--',...scope);
  const untracked=await git(paths,'ls-files','--others','--exclude-standard','-z','--',...scope);
  const names=diff.split('\0'), files=new Map<string,Change['status']>();
  for (let i=0;i+1<names.length;i+=2) {
    const status=names[i];
    files.set(names[i+1]!,status==='A'?'added':status==='D'?'deleted':'modified');
  }
  for (const file of untracked.split('\0')) if (file) files.set(file,'added');
  const changes:Change[]=[];
  const shared=relative(paths.workspace,paths.shared).replaceAll('\\','/')+'/';
  let remaining=48;
  for (const [file,status] of files) {
    if (file.startsWith(shared)||!trackedInput(file)) continue;
    if (/[\r\n]/.test(file) || (status!=='deleted'&&!index[file]))
      throw Error('无法安全核实变更文件，请检查链接、路径或工作区状态。');
    let old:FileInfo|undefined;
    if (element.test(file) && status!=='added') {
      const raw=remaining-- > 0 ? await git(paths,'cat-file','blob',head+':./'+file).catch(()=>null) : null;
      if (raw!==null) old={hash:sha(raw),keys:fingerprints(raw)};
      if (!old?.keys) notes.push(file+' 无法比较旧资源键，请检查整个资源文件。');
    }
    changes.push({file,status,keys:changedKeys(file,old,index[file])});
  }
  return changes;
}

type Baseline = {stamp:string; index:Index; previous?:Index};
async function loadBaseline(paths:SharedPaths,notes:string[]):Promise<Baseline|undefined> {
  const file=join(paths.artifactsDir,'impact-base.json');
  const entry=await lstat(file).catch(()=>undefined);
  if (!entry) return;
  const isIndex=(index:Index)=>index && typeof index==='object' && !Array.isArray(index) &&
    Object.entries(index).every(([path,info])=>trackedInput(path) && !path.split('/').includes('..') &&
      !/^[\\/]|[\r\n]/.test(path) && typeof info?.hash==='string' &&
      (!info.keys || Object.values(info.keys).every(v=>typeof v==='string')));
  try {
    if (entry.isFile() && entry.size<=16*1024*1024) {
      const base=JSON.parse((await readTextOrNull(file))??'null');
      if (typeof base?.stamp==='string' && isIndex(base.index) && (!base.previous || isIndex(base.previous))) return base;
    }
  } catch { /* An invalid advisory cache never supplies evidence. */ }
  notes.push('本地快照不可读，已忽略。');
}

export async function analyzeImpact(paths:SharedPaths, reviewHead?:string) {
  const index:Index=Object.create(null);
  const deps:Dependency[]=[], notes:string[]=[];
  const stamp=await sourceStamp(paths,(file,bytes)=>{
    const info:FileInfo={hash:sha(bytes)};
    index[file]=info;
    if (bytes.length<=entryLimit && element.test(file)) info.keys=fingerprints(bytes.toString('utf8'));
    if (code.test(file)) {
      if (bytes.length<=entryLimit && deps.length<600) deps.push(dependency(file,bytes.toString('utf8')));
      else notes.push('部分源码超过分析上限，影响范围需要人工补查。');
    }
  });
  let basis:Impact['basis']='initial', changes:Change[]=[];
  const head=reviewHead ?? await git(paths,'rev-parse','--verify','HEAD').then(s=>s.trim(),()=>undefined);
  if (head) {
    try {
      changes=await fromGit(paths,index,head,notes);
      basis='HEAD';
    } catch (err) {
      if (reviewHead) throw err;
      notes.push('Git 变更范围无法核实，已改用本地快照。');
    }
  }
  // A scan followed by audit must not forget which files changed in the same revision.
  let previous:Index|undefined;
  if (!reviewHead && !changes.length) {
    const base=await loadBaseline(paths,notes);
    const before=base?.stamp===stamp ? base.previous ?? base.index : base?.index;
    if (before || basis!=='HEAD') {
      basis=before?'previous':'initial';
      for (const file of new Set([...Object.keys(index),...Object.keys(before??{})])) {
        if (before?.[file]?.hash===index[file]?.hash) continue;
        const status=!before?'baseline':!index[file]?'deleted':before[file]?'modified':'added';
        changes.push({file,status,keys:changedKeys(file,before?.[file],index[file])});
      }
      if (changes.length) previous=before;
    }
  }
  if (basis==='initial') notes.push('首次记录工程快照，按现有文件建议检查范围。再次扫描可比较改动。');
  changes.sort((a,b)=>a.file.localeCompare(b.file));
  const impact:Impact={basis,stamp,changes,...recommend(changes,deps,notes)};
  return {impact,index,previous};
}

export async function saveBaseline(paths:SharedPaths, data:Awaited<ReturnType<typeof analyzeImpact>>) {
  await writeTextAtomic(join(paths.artifactsDir,'impact-base.json'),JSON.stringify({stamp:data.impact.stamp,index:data.index,previous:data.previous}));
}
