import type { Insights, Issue } from './insights.js';

const esc=(value:unknown)=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const labels:Record<string,string>={
  source:'原位置的当前源码',verified:'机器核对',reviewed:'审计者判断',unverified:'未核实',failed:'未通过',fixed:'已标为修复',
  added:'新增',deleted:'移除',modified:'修改',baseline:'基线',persistent:'仍存在',first:'首次发现',new:'新增',
  single:'仅当前文件',HEAD:'相对 Git HEAD',initial:'初始快照',previous:'相对上个不同版本的快照'
};
const label=(key:string)=>esc(labels[key]??key);
const style=`
*{box-sizing:border-box}body{margin:0;background:#eef1f3;color:#172939;font:15px/1.65 "Segoe UI","Microsoft YaHei",sans-serif;overflow-wrap:anywhere}
main{max-width:1030px;margin:26px auto;background:white;padding:0 clamp(18px,5vw,60px) 40px;box-shadow:0 6px 36px #1626380b}
header{border-top:6px solid #1b4455;display:flex;justify-content:space-between;align-items:center;padding:20px 0;border-bottom:1px solid #dbe4e7}
header b{letter-spacing:.09em}small,.muted,footer{color:#526777;font-size:13px}h1{font-size:clamp(23px,3vw,32px);line-height:1.42;font-weight:650;letter-spacing:-.025em;margin:14px 0}
h2{font-size:19px;line-height:1.4;margin:0 0 15px}p{margin:5px 0}section{padding:23px 0;border-bottom:1px solid #dbe4e7}
code,time,.id{font:13px/1.65 Consolas,monospace}code{white-space:pre-wrap}.id{color:#456476;letter-spacing:.09em}
.ok{color:#126650}.bad{color:#aa3e21}.flag{font-size:14px;font-weight:650} .counts{display:flex;gap:28px;flex-wrap:wrap;padding-top:12px}
.counts b{font:600 27px/1.2 Consolas,monospace;margin-right:7px}.counts span{white-space:nowrap;font-size:14px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:2px;margin:8px 0 15px}.pane{padding:12px 16px;background:#f1f5fa;border-left:3px solid #69889a;min-width:0}
.pane:only-child{grid-column:1/-1}.pane.was{background:#f5f4f1;border-color:#918571}.pane.verified{background:#e9f7f1;border-color:#258269}.pane.failed,.pane.unverified{background:#fff0e9;border-color:#c05a30}
.pane code{display:block;margin-top:6px;font-size:14px}.issue{padding:12px 16px;border-left:3px solid #bf502c;background:#fff5ef;margin:8px 0}
.issue.fixed{background:#edf8f4;border-color:#258269}.issue.wait{background:#f4f4f0;border-color:#a18b61}
.issue b{margin-left:12px}.issue p,.issue code{display:block;margin:4px 0}.issue code{color:#354857}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:15px 28px}.action{border-top:1px solid #dbe4e7;padding-top:12px}
.action code{display:block;color:#176351;margin-top:5px}.action span{font-size:13px;color:#526777}.action input{accent-color:#146653;margin:3px 8px 0 0}
summary{cursor:pointer;color:#265575;font-weight:600;padding:7px 0}details,article,.pair,.action{break-inside:avoid}
li{padding:3px 0}ul{padding-left:22px}footer{margin-top:20px}summary:hover{text-decoration:underline}
@media(max-width:650px){main{margin:0}.pair,.grid{grid-template-columns:1fr}.counts{gap:12px}header{flex-wrap:wrap;gap:6px}}
@media print{body{background:white}main{margin:0;padding:0;box-shadow:none}section{padding:12px 0}h2{break-after:avoid}}
`;

function issue(i:Issue,tone:'open'|'fixed'|'wait') {
  return '<article class="issue '+tone+'"><span class="flag">'+(tone==='open'?label(i.state??'first'):tone==='fixed'?'未再检出':'待核实')+
    '</span><b>'+esc(i.title)+'</b><code>'+esc(i.location)+'</code><p>'+(tone==='open'?'':'上次记录　')+esc(i.detail)+'</p>'+
    (tone==='open'&&i.suggestion?'<small>建议　'+esc(i.suggestion)+'</small>':'')+'</article>';
}

/** Standalone, script-free report. No external assets, absolute paths, or live device access. */
export function renderReview(info:Insights) {
  const {kind,id,title,time,passed,impact:p,comparison:c,warnings}=info;
  const badge=passed===undefined?'仅分析 · 尚未验收':passed?kind==='light'?'单文件通过':'通过 · 等待用户确认':'未通过';
  const group={light:'单文件审计',scan:'源码扫描',impact:'变更分析',audit:'交付审计'}[kind];
  const before=c.beforeId===undefined?'首次检查':'对比 #'+c.beforeId;
  const count=(n:number,what:string,tone='')=>'<span class="'+tone+'"><b>'+n+'</b>'+what+'</span>';
  const rows=[...c.evidence].sort((a,b)=>Number(!!b.before&&b.before!==b.detail)-Number(!!a.before&&a.before!==a.detail));
  const details=rows.map(r=>'<b>'+esc(r.id)+'</b><div class="pair">'+
    (r.before?'<div class="pane was"><small>上次 #'+esc(c.beforeId)+'</small><code>'+esc(r.before)+'</code></div>':'')+
    '<div class="pane '+esc(r.label)+'"><small>本次 #'+esc(id)+'　'+label(r.label)+'</small><code>'+esc(r.detail)+'</code></div></div>').join('');
  const list=(items:string[])=>'<ul>'+items.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>';
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src '+ "'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"+'">'+
    '<title>DwGuard · '+esc(title)+'</title><style>'+style+'</style><main>'+
    '<header><b>DwGuard　/　HMOS</b><time>'+esc(time.replace('T',' ').slice(0,19))+' UTC</time></header>'+
    '<section><div class="id">'+group+'　#'+esc(id)+'　/　'+esc(before)+'</div><h1>'+esc(title)+'</h1>'+
    '<span class="flag '+(passed===undefined?'':passed?'ok':'bad')+'">'+badge+'</span>'+
    '<div class="counts">'+count(c.open.length,'当前问题',c.open.length?'bad':'')+
    (c.beforeId!=null?count(c.open.filter(i=>i.state==='new').length,'新增')+count(c.open.filter(i=>i.state==='persistent').length,'仍存在')+
    count(c.resolved.length,'未再检出','ok')+count(c.pending.length,'待核实'):'')+count(warnings.length,'提醒')+'</div></section>'+
    (c.open.length||c.resolved.length||c.pending.length?'<section><h2>问题变化</h2>'+c.open.map(i=>issue(i,'open')).join('')+
      c.resolved.map(i=>issue(i,'fixed')).join('')+c.pending.map(i=>issue(i,'wait')).join('')+
      (c.resolved.length?'<small>未再检出只表示本次检查未复现该问题。运行效果仍需对应证据。</small>':'')+'</section>':'')+
    (details?'<section><h2>验收依据</h2>'+details+'</section>':'')+
    '<section><h2>影响范围　<small>'+label(p.basis)+'</small></h2>'+
    (p.pages.length?'<p>建议复查以下页面</p>'+list(p.pages):'')+
    '<details open><summary>'+p.changes.length+' 个输入文件 · '+p.affected.length+' 个关联源码文件</summary>'+
    p.changes.map(v=>'<p><small>'+label(v.status)+'</small>　<code>'+esc(v.file)+'</code>　'+esc(v.keys.join(' · '))+'</p>').join('')+
    (p.affected.length?'<details><summary>关联代码</summary>'+list(p.affected)+'</details>':'')+'</details>'+
    p.notes.map(s=>'<p class="muted">'+esc(s)+'</p>').join('')+'</section>'+
    (p.actions.length?'<section><h2>建议重验　<small>勾选只用于本页记录，不执行检查或更改验收结论</small></h2><div class="grid">'+
    p.actions.map(a=>'<label class="action"><input type="checkbox"><b>'+esc(a.title)+'</b><code>'+esc(a.method)+'</code><span>'+esc(a.reason)+'</span></label>').join('')+'</div></section>':'')+
    (warnings.length?'<section><details><summary>其他提醒 · '+warnings.length+'</summary>'+list(warnings)+'</details></section>':'')+
    '<footer>DwGuard 本地快照　·　输入摘要 '+esc(p.stamp.slice(0,12))+'　·　报告可能包含工程片段，分享前请检查。</footer></main></html>';
}
