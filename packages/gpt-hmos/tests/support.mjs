import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { ListRootsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export const pack = {
  action: 'write', title: '通勤卡 · 到站提醒',
  requirement: '用户希望到达换乘站前收到提醒，在首页看到下一班列车的到站时间。',
  spec: '首页展示通勤卡，包含站点名称、下一班列车到站时间和提醒开关，保存在本地。',
  criteria: [
    ['F-01','function','点击提醒开关 1 次后状态变为已开启','对照点击前后的状态记录'],
    ['F-02','function','重新启动 1 次后仍能读取提醒状态','对照重启前后的偏好记录'],
    ['A-01','aesthetic','通勤卡片的内边距为 16vp','检查组件树的边界与内边距'],
    ['A-02','aesthetic','卡片站名和到站时间间距为 8vp','从布局树取两段文字的坐标'],
    ['P-01','performance','冷启动至可交互时间 ≤ 800ms','读取启动性能追踪的首帧时间'],
    ['P-02','performance','滑动 10 秒内丢帧率低于 2%','采集滑动期间帧率统计'],
    ['X-01','accessibility','提醒按钮可点击区域至少为 48vp','从无障碍树读取交互区域宽高'],
    ['X-02','accessibility','提醒文本对比度至少为 4.5:1','测量文字和背景的颜色对比度']
  ].map(([id,dimension,statement,verify])=>({id,dimension,statement,verify}))
};
const samples = ['开关切换为启用','重启后读取到 enabled=true','布局树内边距 16vp','布局树垂直间距 8vp','记录的冷启动耗时 710ms','滑动采样丢帧率 1.2%','按钮热区 48 × 48vp','实测对比度 5.2:1'];
export const review = {findings:[],note:'逐条复核任务包、并发、性能、生命周期与 API 兼容性。'};
export const checks = pack.criteria.map((c,i)=>({criterionId:c.id,result:'pass',evidence:samples[i],evidenceFiles:['artifacts/'+c.id+'.txt']}));
export async function fixture(root) {
  for (const c of checks) await writeFile(join(root,'.shared',c.evidenceFiles[0]),'TEST FIXTURE · '+c.evidence);
}
export async function temp(t) {
  const root=await mkdtemp(join(tmpdir(),'dwguard MCP '));
  t.after(()=>rm(root,{recursive:true,force:true,maxRetries:3}));
  return realpath(root);
}
export async function clientFor(root, roots, entry = process.env.DWG_TEST_SERVER ?? resolve('plugins/dwguard-gpt-hmos/dist/server.mjs'), flags = []) {
  const client=new Client({name:'dwguard-test',version:'1.0.0'},{capabilities:roots?{roots:{}}:{}});
  if (roots) client.setRequestHandler(ListRootsRequestSchema,async()=>({roots:roots.map(dir=>({uri:pathToFileURL(dir).href}))}));
  const transport = new StdioClientTransport({ command:process.execPath, args:[entry,'--device-mode','single',...(root?['--workspace',root]:[]),...flags],
    env:{DWGUARD_WORKSPACE:''},stderr:'inherit' });
  await client.connect(transport);
  async function call(short,args={}) {
    return client.callTool({name:'dwguard_'+short,arguments:args});
  }
  async function ok(short,args={}) {
    const r=await call(short,args);
    assert.equal(r.structuredContent?.ok,true,short+' '+r.content[0].text.slice(0,1100));
    return r.structuredContent;
  }
  const board=async()=> (await call('board'))._meta['dwguard/board'];
  return {client,call,ok,board,close:()=>client.close()};
}
