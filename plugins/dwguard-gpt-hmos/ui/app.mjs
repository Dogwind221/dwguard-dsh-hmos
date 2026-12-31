import { App } from '@modelcontextprotocol/ext-apps';
const app = new App({ name: 'DwGuard HMOS', version: import.meta.dwguardVersion }, {}, { autoResize: false });
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = String(text);
  return e;
};
function group(cls, ...nodes) {
  const e = el('div',cls);
  e.append(...nodes);
  return e;
}
function button(text, action, cls = 'link') {
  const b = el('button',cls,text);
  b.onclick = action;
  return b;
}
let state, tab = 0, selected = '', timer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => $('toast').hidden = true, 3500);
}
const prompts = {
  code: ['查看任务', '请先核对工程，再调用 dwguard_code action=list 列出现有 DevEco Code 任务和最近一次任务状态。不要启动或停止任务。'],
  device: ['检查连接', '调用 dwguard_deveco 的 env 和 device 动作，报告工具版本和已连接的真机或模拟器，暂不操作设备和采集屏幕。'],
  design: ['检索设计库', '请先用 dwguard_design 查看 stats，然后根据当前任务检索合适的设计参考。如库为空，先说明如何初始化。'],
  aesthetic: ['查看档案', '请调用 dwguard_aesthetic action=profile op=list，列出当前生效的设计偏好及其依据。'],
  harness: ['查看队列', '请用 dwguard_harness 查看当前状态、检查点与队列，不领取或执行任务。'],
  calibration: ['查看报告', '请用 dwguard_calibration action=report 查看四维漏检数据和需要回访的维度。'],
  intake: ['起草任务包', '请先用 dwguard_status 确认工程，再询问我的需求并草拟鸿蒙任务包和四维判据。先给我看草稿。'],
  'spec-invalid': ['检查缺口', '请用 dwguard_spec validate 解释任务包的缺口，给出修订建议。'],
  prereview: ['准备预审', '请读取当前任务包，从性能、生命周期、并发和 API 兼容四方面独立预审。列出证据和反驳尝试，先不要派发。'],
  ready: ['预览派发内容', '请读取本轮任务包和预审结论，整理交给 DevEco 的工作内容，等待我确认派发。'],
  dispatched: ['检查交付', '请用 dwguard_status 查看交付并列出四维独立取证的缺口。'],
  handoff: ['查看人工复核项', '请列出本轮审计预算、未解决的问题和已有证据，等待我决定下一步。不要重新派发、启动编码或改写任务包。'],
  rework: ['分析返工单', '请从当前工作区读取最新返工单，按判据整理未通过的原因和需要补充的证据。'],
  accepted: ['复核验收报告', '请复核当前验收报告与证据清单，说明剩余风险。等我明确确认后再调用 dwguard_confirm。'],
  confirmed: ['总结本轮', '请总结本轮验收经验并建议可沉淀的知识条目，暂不写入。']
};
if (import.meta.dwguardDirectory) {
  prompts.code[1]='请用 dwguard_code_list 列出现有任务，暂不执行。';
  prompts.device[1]='请用 dwguard_deveco_env 和 dwguard_deveco_device 核对工具链及目标设备。暂不采集屏幕。';
  prompts.design[1]='请用 dwguard_design_stats 检查本地库，根据当前任务用 dwguard_design_search 检索。';
  prompts.aesthetic[1]='请用 dwguard_aesthetic_profile_list 查看设计偏好。';
  prompts.harness[1]='请用 dwguard_harness_queue 查看队列，暂不领取。';
  prompts.calibration[1]='请用 dwguard_calibration_report 查看漏检数据。';
  prompts['spec-invalid'][1]='请用 dwguard_spec_validate 检查任务包。';
  prompts.accepted[1]='请复核证据和验收报告。等我明确认可后再用 dwguard_confirm_accept 确认。';
}
function ask(phase, compact=false) {
  const [title, text] = prompts[phase] ?? prompts.intake;
  const area = group('');
  const b = button(title + '  ↗', async () => {
    b.disabled = true;
    try {
      const result = await app.sendMessage({role:'user',content:[{type:'text',text}]});
      if (result?.isError) throw Error();
      toast('已发送到对话');
    } catch {
      const copy = el('textarea');
      copy.readOnly = true; copy.rows = 4; copy.value = text;
      area.replaceChildren(el('p','empty','此客户端无法直接发到对话。请复制以下内容。'),copy);
      copy.select();
    } finally { b.disabled = false; }
  },compact?'quiet':'primary');
  area.append(b);
  return area;
}
function pipeline() {
  const p = group('pipeline');
  const current = {intake:0,'spec-invalid':0,prereview:1,ready:2,dispatched:state.unread ? 4 : 3,rework:4,handoff:4,accepted:5,confirmed:6}[state.phase];
  const blocked = ['spec-invalid','rework','handoff'].includes(state.phase) || (state.phase === 'prereview' && state.prereview?.pass === false);
  ['任务包','预审','派发','交付','审计','确认'].forEach((text,i) => {
    const here = i === current;
    const e = group('step' + (i < current ? ' past' : here ? ' now' + (blocked ? ' blocked' : '') : ''),
      el('span','num',i < current ? '✓' : here && blocked ? '!' : i + 1), text);
    if (here) e.setAttribute('aria-current','step');
    p.append(e);
  });
  return p;
}
function history(limit = 10) {
  const card = group('box',group('row',el('h2','',limit === 10 ? '工作区记录' : '最近动态')));
  if (limit < 10) card.firstChild.append(button('更多  ›', () => go(3)));
  if (!state.history?.length) card.append(el('p','empty','尚无预审、派发或验收记录。'));
  for (const h of (state.history ?? []).slice(0,limit)) {
    const at = new Date(h.at);
    card.append(group('entry',el('i','dot ' + (h.ok == null ? '' : h.ok ? 'pass' : 'fail')),
      group('',el('div','',h.label),el('time','',at.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})))));
  }
  return card;
}
function matrix() {
  const c = state.criteria;
  const box = group('box',group('row',el('h2','','四维验收'),el('span','count','必过项 ' + c.mustPassed + ' / ' + c.must)));
  const legend = group('legend');
  for (const [key,label] of [['pass','通过'],['fail','未通过'],['','待取证']]) {
    const item = el('span');item.append(el('i','dot '+key),label);legend.append(item);
  }
  box.append(legend);
  for (const d of state.dimensions) {
    const bar = group('track');
    for (let i=0;i<d.total;i++) bar.append(el('i',i<d.passed?'ok':i<d.passed+d.failed?'no':''));
    const row = button('',()=>go(1,d.key),'gauge');
    row.setAttribute('aria-label',d.label+'，共 '+d.total+' 项，通过 '+d.passed+' 项，未通过 '+d.failed+' 项，查看判据');
    row.append(el('span','',d.label),bar,el('b','',d.passed+' / '+d.total),el('span','link','›'));
    box.append(row);
  }
  box.append(el('small','',state.audit ? '每格代表一项判据。点击维度查看取证详情。' : '当前为分维度进度，最终判定以审计报告为准。'));
  return box;
}
function comparisonPanel(snapshot) {
  const {kind,id,comparison:c,impact:p}=snapshot;
  const label={light:'单文件审计',audit:'交付审计',scan:'源码扫描',impact:'变更分析'}[kind];
  const count=c.counts;
  const head=group('row',el('h2','','问题变化'),el('span','sub',label+'　'+(c.beforeId?'#'+c.beforeId+' → ':'')+'#'+id));
  const card=group('box delta',head);
  card.append(el('p','sub',snapshot.title+' · '+snapshot.time.slice(0,16).replace('T',' ')+' UTC'));
  const stats=group('delta-stats');
  for(const [name,n] of [['当前问题',count.open],['未再检出',count.resolved],['待核实',count.pending],['输入文件',p.changed]]) {
    stats.append(group('',el('b','',n),el('small','',name)));
  }
  card.append(stats);
  for(const issue of c.open) {
    const tone=issue.state==='persistent'?'仍存在':issue.state==='new'?'新增':'未通过';
    card.append(group('delta-issue',el('b','',tone+' · '+issue.title),
      el('div','sub',issue.location),el('div','',issue.detail),el('small','',issue.suggestion)));
  }
  for(const issue of c.resolved)
    card.append(group('delta-issue clear',el('b','','未再检出 · '+issue.title),el('div','',issue.location||issue.detail)));
  for(const row of c.evidence) {
    card.append(el('b','',row.id),group('delta-pair',
      group('',el('small','','上次 #'+c.beforeId),el('div','',row.before)),
      group('',el('small','','本次 #'+id),el('div','',row.detail))));
  }
  if (p.actions.length||p.notes.length) {
    const details=el('details');
    details.append(el('summary','','建议重验 · '+p.actions.length+' 项（未执行）'));
    if(p.pages.length)details.append(el('p','sub','影响页面　'+p.pages.join('、')));
    for(const action of p.actions)details.append(group('delta-action',
      el('b','',action.title),el('div','sub',action.reason+'　/　'+action.method)));
    for(const note of p.notes)details.append(el('p','sub',note));
    card.append(details);
  }
  card.append(el('small','','本地检查快照 · 仅显示部分详情，完整对照见本次 HTML 报告。'));
  return card;
}
function overview() {
  if (state.phase === 'unbound') {
    if (import.meta.dwguardDirectory) return group('box stack',el('h1','','连接鸿蒙工程'),
      el('p','','请只打开一个可信的本地工程。若客户端未提供目录，可在用户主目录下创建 .dwguard-hmos 文件夹，新建 UTF-8 文件 workspace.txt，只写一行工程绝对路径。'),
      el('code','','~/.dwguard-hmos/workspace.txt'),
      el('p','','所有未指定工程的会话将共用此目录。修改后点击刷新，核对工程名。删除该文件可解除绑定。'),
      button('浏览验收规则  ›',()=>go(2)));
    return group('box stack',el('h1','','连接鸿蒙工程'),el('p','',state.message),
      el('p','','客户端未提供工程目录时，可在插件源码根目录运行下方命令，用真实路径替换示例，再按终端提示安装本地版本。'),
      el('code','','node scripts/configure.mjs "F:/HarmonyOS/MyApp"'),button('浏览验收规则  ›',()=>go(2)));
  }
  const intro = state.phase === 'intake';
  const advice = {
    intake: '告诉助手要交付什么。任务包会记录功能、审美、性能和无障碍的验收方法。',
    'spec-invalid': '请先修正判据缺口，重新冻结任务包后再进行预审。',
    prereview: '派发前，核查性能、生命周期、并发和 API 兼容性，记录可复核的依据。',
    ready: '预审已通过。核对本轮任务包，生成交给 DevEco 的执行简报。',
    dispatched: state.unread ? '已收到交付。按判据独立取证，复核四个维度的结果。' : '派发简报已生成。请交给 DevEco 执行，等待交付期间可进行影子审查。',
    handoff: state.next || '审计预算已用尽，已停止自动返工。请人工复核。',
    rework: '请将本轮返工单交给 DevEco，修复后重新取证并提交审计。',
    accepted: '四维验收已通过。请复核验收报告，由用户决定是否确认。',
    confirmed: '用户已确认本轮交付。可以归档经验或准备下一轮任务。'
  };
  const hero = group('box hero',el('div','sub','第 '+state.iteration+' 轮'+(intro ? '' : '   /   任务包 v'+state.specVersion+'   /   '+state.unread+' 条未读交付')),
    group('row',el('h1','',intro?'定义本轮验收目标':state.title),
      el('span','badge '+(['confirmed','accepted'].includes(state.phase)?'pass':['rework','handoff'].includes(state.phase)?'fail':''),intro?'待写任务包':state.phaseLabel)),
    el('p','',advice[state.phase]),
    pipeline());
  const delta=state.insights ? [comparisonPanel(state.insights)] : [];
  if (intro) hero.append(ask('intake'));
  if (intro) return group('stack',...delta,hero,group('box',el('h2','','验收规则库'),el('p','',state.rules.length+' 条规则，可按维度、编号或关键词查找。'),button('浏览规则  ›',()=>go(2))));
  const left = matrix();
  const issues = state.issues ?? [];
  if (issues.length) {
    left.append(el('div','problem',issues[0].replaceAll('`','')));
    if (issues.length>1) left.append(button('查看全部 '+issues.length+' 条问题  ›',()=>go(1)));
  }
  left.append(ask(state.phase));
  const more = el('details');
  more.append(el('summary','','交接详情'),el('p','',state.next));
  return group('stack',hero,...delta,group('grid',left,history(4)),more);
}
function table(rules) {
  const data = rules ? state.rules : state.items ?? [];
  const box = group('box',group('row',el('h2','',rules?'验收规则库':'本轮判据'),el('span','count',data.length+' 条')));
  const input = el('input');input.type = 'search'; input.placeholder = rules?'搜索编号、别名或规则':'搜索判据和验证方式';
  input.setAttribute('aria-label',input.placeholder);
  const filter = el('select');filter.setAttribute('aria-label','维度');
  for (const [id,label] of Object.entries({'':'全部维度',...state.labels})) filter.add(new Option(label,id));
  filter.value = selected;
  const list = group('');
  box.append(group('filters',input,filter));
  if (!rules && state.issues?.length && !selected) {
    const errors = el('details');
    errors.append(el('summary','','本轮问题 · '+state.issues.length));
    for (const msg of state.issues) errors.append(el('div','problem',msg));
    box.append(errors);
  }
  box.append(list);
  function draw() {
    list.replaceChildren();
    const q = input.value.trim().toLowerCase();
    for (const r of data) {
      if (filter.value && r.dimension !== filter.value) continue;
      if (q && ![r.id,r.title,r.statement,r.ruleId,r.verify,...(r.aliases??[])].join(' ').toLowerCase().includes(q)) continue;
      const d = el('details');
      const summary = el('summary');
      summary.append(el('code','',r.id),el('span','',r.title ?? r.statement));
      if (!rules && r.checks.length === 1) {
        const status = r.checks[0].result;
        summary.append(el('b','tag '+status,({pass:'通过',fail:'未通过'})[status]??'待核实'));
      }
      d.append(summary,el('small','',[state.labels[r.dimension],(r.severity??r.weight)==='must'?'必过':'建议',r.ruleId,r.source,...(r.aliases??[])].filter(Boolean).join('   /   ')),el('p','','验证方法 · '+r.verify));
      if (!rules) {
        if (!r.checks.length) d.append(el('p','','尚无汇总审计证据。'));
        for (const c of r.checks) {
          d.append(el('p','',[c.family,({pass:'通过',fail:'未通过'})[c.result]??'待核实',c.evidence].filter(Boolean).join(' · ')));
          for (const path of c.evidenceFiles??[]) d.append(el('small','',path));
        }
      }
      list.append(d);
    }
    box.firstChild.lastChild.textContent = list.childElementCount + ' 条';
    if (!list.childElementCount) list.append(el('p','empty',data.length?'没有匹配项，请更换关键词或维度。':'任务包写入后，这里将列出每条判据和验证方式。'));
  }
  filter.onchange = () => { selected=filter.value;draw(); };
  input.oninput=draw;draw();return box;
}
function operations() {
  if (!state.metrics) return overview();
  const data = [
    ['code','DevEco Code','jobs','条任务记录','派发简报后启动编码任务，查看进度与输出。'],
    ['device','设备取证','observations','份采集记录','核对设备，再采集截图、布局树和运行日志。'],
    ['design','设计参考库','cards','张参考卡','检索规则和已有范式，生成本轮设计简报。'],
    ['aesthetic','审美档案','profile','条生效偏好','记录设计决策，对比截图和布局基线。'],
    ['harness','任务队列','queued','项待领取','查看检查点、失败原因和待执行步骤。'],
    ['calibration','验收校准','misses','次漏检','复核交付后反馈，定位漏检集中的维度。']
  ];
  const grid=group('tools');
  for (const [key,title,metric,unit,description] of data) {
    const n=state.metrics[metric];
    const card=group('box tool',
      group('row',el('h2','',title),el('span','badge',n===null?'数据异常':n+' '+unit)),
      el('p','',description),
      group('row',el('small','sub','dwguard_'+(key==='device'?'deveco':key)),ask(key,true)));
    grid.append(card);
  }
  return group('stack',group('row',el('h1','','工程工具'),el('small','','点击按钮将查询请求发送到对话')),grid);
}
function go(n, dimension='') {
  tab = n;selected = dimension;
  $('tabs').replaceChildren(...['验收概览','判据清单','规则库','动态','工具箱'].map((t,i)=>{
    const b = button(t,()=>go(i),'');
    if (i===tab) b.setAttribute('aria-current','page');
    return b;
  }));
  $('view').replaceChildren([overview,()=>table(false),()=>table(true),()=>history(),operations][tab]());
  $('view').append(el('div','foot',state.phase==='unbound'?'工程未连接 · 规则库可离线浏览':'本地工程 · .shared   /   修订 '+state.revision+'   /   刷新于 '+new Date().toLocaleTimeString('zh-CN',{hour12:false})));
}
function receive(result) {
  const data = result?._meta?.['dwguard/board'];
  if (!data) { toast('未收到工作台数据，请刷新。'); return; }
  state=data;
  $('project').textContent=state.name??'未连接';
  go(tab,selected);
}
$('refresh').onclick = async () => {
  $('refresh').disabled = true;
  try { receive(await app.callServerTool({name:'dwguard_board',arguments:{}})); }
  catch { toast('刷新失败，请检查本地 MCP 连接。'); }
  finally { $('refresh').disabled = false; }
};
app.ontoolresult = receive;
const theme = ctx => { if (ctx?.theme) document.documentElement.dataset.theme=ctx.theme; };
app.onhostcontextchanged = theme;
async function start() {
  if (window === window.parent) {
    $('view').textContent='请在 Codex 或 ChatGPT 桌面端打开 DwGuard HMOS 插件。';return;
  }
  try { await app.connect();theme(app.getHostContext()); }
  catch { $('view').textContent='工作台未连接，请检查插件是否启用。'; }
}
start();
