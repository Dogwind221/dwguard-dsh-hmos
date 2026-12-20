import { openHost } from './host.mjs';
// Exercise the exact directory bundle. The optional recording uses a local MCP Apps host.
import assert from 'node:assert/strict';
import { readFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { clientFor, pack, review, checks, fixture } from './support.mjs';
import { cases } from '../scripts/directory-metadata.mjs';
const dir = (await readFile('../../.scratch/gpt/directory/latest.txt','utf8')).trim();
const out = await mkdtemp(resolve('../../.scratch/gpt/directory/test-'));
const project = join(out,'MetroCard');
await mkdir(project);
const m = await clientFor(project,null,join(dir,'dist/server.mjs'));
const recording = process.argv.includes('--video');
let browser, page, frame;
try {
  const {tools}=await m.client.listTools();
  const names=new Set(tools.map(t=>t.name));
  assert.equal(names.size,tools.length);
  assert.equal(names.size,129);
  assert.ok(names.has('dwguard_board'));
  for(const t of tools){
    assert.match(t.name,/^dwguard_[a-z0-9_]{1,56}$/);
    assert.ok(t.description);
    for(const flag of ['readOnlyHint','destructiveHint','openWorldHint']) assert.equal(typeof t.annotations[flag],'boolean');
    for(const field of ['action','op','packOp','args']) assert.ok(!Object.hasOwn(t.inputSchema.properties,field));
    for(const f of t.inputSchema.required??[]) assert.ok(t.inputSchema.properties[f]);
  }
  console.log('Catalog checked',names.size);
  assert.ok((await m.call('deveco',{action:'env'})).isError);
  assert.ok((await m.call('rules_get',{action:'list'})).isError);
  assert.ok((await m.call('rules_get',{ruleId:'x',commandId:'y'})).isError);
  assert.equal((await m.board()).phase,'intake');
  if (recording) {
    const {version}=JSON.parse(await readFile(join(dir,'plugin.json'),'utf8'));
    const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PACKAGE||'playwright');
    browser=await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH||undefined});
    const size={width:1440,height:900};
    page=await browser.newPage({viewport:size,recordVideo:{dir:out,size}});
    page.setDefaultTimeout(7500);
    await page.exposeFunction('loadBoard',()=>m.call('board'));
    const {resources}=await m.client.listResources();
    const html=(await m.client.readResource({uri:resources[0].uri})).contents[0].text;
    const bridge=(await build({stdin:{contents:`
      import {AppBridge,PostMessageTransport} from '@modelcontextprotocol/ext-apps/app-bridge';
      const frame=document.querySelector('iframe');
      const host=new AppBridge(null,{name:'DwGuard review harness',version:'1.0.0'},{serverTools:{},message:{}});
      host.oninitialized=async()=>{await host.sendToolInput({arguments:{}});await host.sendToolResult(await window.loadBoard())};
      host.oncalltool=async({name})=>{if(name!=='dwguard_board')throw Error('Unsupported');return window.loadBoard()};
      host.onmessage=async ({content})=>{window.lastPrompt=content[0].text;return {}};
      window.init=async html=>{await host.connect(new PostMessageTransport(frame.contentWindow,frame.contentWindow));frame.srcdoc=html};
    `,resolveDir:process.cwd()},bundle:true,write:false,platform:'browser'})).outputFiles[0].text;
    await openHost(page, `<!doctype html><meta charset="utf-8"><style>
      *{box-sizing:border-box}body{margin:0;background:#101f35;color:white;font:20px/1.46 "Segoe UI","Microsoft YaHei",sans-serif;display:grid;grid-template-columns:496px 1fr}aside{height:900px;padding:40px 34px;position:relative}header{font-size:29px;letter-spacing:-1px;font-weight:650;display:flex;align-items:center;gap:13px}header i{background:#69e0bf;width:17px;height:17px;border-radius:50%}small{display:block;color:#afc6e4;font-size:17px;margin-top:6px}label{font-weight:650;color:#72dfc0;letter-spacing:2px;font-size:15px;display:block;margin-top:56px}h1{font-size:32px;line-height:1.19;margin:12px 0 18px}p{margin:0 0 24px;color:#dce9fc;font-size:22px}code{display:block;color:#91cfff;font:19px Consolas,monospace}pre{font:18px/1.54 "Microsoft YaHei",sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;border-left:3px solid #72dfc0;background:#1a304d;padding:15px 16px;max-height:220px;overflow:hidden}footer{position:absolute;bottom:30px;color:#a8bdd9;font-size:16px}iframe{display:block;border:0;width:100%;height:900px;background:white}
      </style><aside><header><i></i>DwGuard HMOS</header><small>Directory review · v${version}</small><label>WORKBENCH</label><h1>Local project review</h1><p>Eight test cases using the packaged MCP server.</p><code></code><pre>Starting the workbench…</pre><footer>Isolated sample project · MetroCard<br>Local MCP Apps test host · No device connected</footer></aside><iframe sandbox="allow-scripts"></iframe>`);
    await page.addScriptTag({content:bridge});
    await page.evaluate(html=>window.init(html),html);
    frame=page.frameLocator('iframe');
    await frame.getByText('定义本轮验收目标').waitFor();
    await page.waitForTimeout(2100);
  }
  async function slide(info,ms=4000) {
    if (!recording) return;
    await page.evaluate(data=>['label','h1','p','code','pre'].forEach((s,i)=>document.querySelector(s).textContent=data[i]),info);
    await page.waitForTimeout(ms);
  }
  const expected=[/待写任务包/,/DW-AES-07/,/14 个/,/queued 0/,/审计 0/,/title/,/工作区内/,/没有任务包/];
  for(const [i,[title,prompt,op]] of cases.entries()){
    const args=op==='rules_get'?{ruleId:'AGC-RJ-013'}:op==='scan'?{path:'..'}:{};
    const r=await m.call(op,args),text=r.content[0].text;
    if(i<5) assert.ok(r.structuredContent?.ok);
    else assert.ok(r.isError||r.structuredContent?.ok===false);
    assert.match(text,expected[i]);
    console.log(i+1,op,'OK');
    if(recording && i===1){
      await frame.getByText('规则库',{exact:true}).click();
      await frame.locator('input').fill('AGC-RJ-013');
      await frame.getByText('DW-AES-07',{exact:true}).waitFor();
    }
    if(recording && i===3) await frame.getByText('工具箱',{exact:true}).click();
    if(recording && i===5) await frame.getByText('验收概览',{exact:true}).click();
    const excerpt=text.split('\n').slice(0,i===0?2:4).join('\n').trim().slice(0,132);
    assert.doesNotMatch(excerpt,/[a-z]:[\\/]|Users\\|ASUS/i);
    await slide([(i<5?'LOOKUP':'GUARDRAIL')+'   /   0'+(i+1)+' OF 08',title,prompt,'dwguard_'+op,excerpt]);
  }
  assert.equal((await m.board()).phase,'intake');
  const {action,...details}=pack;
  await m.ok('spec_write',details);
  await m.ok('prereview',review);
  await m.ok('dispatch'); await fixture(project);
  const records=checks.map(c=>c.criterionId!=='P-01'?c:{...c,result:'fail',evidence:'测试轨迹记录启动耗时 930ms，超过预算 130ms'});
  const audit=await m.call('audit',{checks:records});
  assert.equal(audit.structuredContent.ok,false);
  assert.equal((await m.board()).phase,'rework');
  if(recording){
    await frame.locator('#refresh').click();
    await frame.getByText(pack.title).waitFor();
    await slide(['EVIDENCE CHECK','Inspect a failed audit','A sample trace misses the startup budget. The workbench flags the performance dimension for rework.','dwguard_audit',audit.content[0].text.split('\n')[0].slice(0,96)],3600);
    await frame.getByRole('button',{name:/性能，/}).click();
    await frame.locator('summary').filter({hasText:'P-01'}).click();
    await frame.getByText(/930ms/).waitFor();
    await slide(['EVIDENCE CHECK','Review the sample evidence','Criterion P-01 failed. This demonstration uses synthetic evidence, without connecting to a real device.','dwguard_board',records.find(c=>c.criterionId==='P-01').evidence],3900);
    const video=page.video();
    await page.close();
    await video.saveAs(join(out,'walkthrough.webm'));
    await writeFile('../../.scratch/gpt/directory/video.txt',out);
  }
  console.log('Review cases and rework evidence passed.');
} finally {await browser?.close();await m.close()}
