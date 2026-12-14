// Optional browser smoke test with the official MCP Apps bridge and an isolated project.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { clientFor, pack, review, checks, fixture } from './support.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const root = await mkdtemp(join(tmpdir(),'dwg-ui-'));
const dir = join(root,'MetroCard');
await mkdir(dir);
const m = await clientFor(dir);
const out = resolve('.scratch/visual');
await mkdir(out,{recursive:true});
let browser;
try {
  const {resources}=await m.client.listResources();
  const html=(await m.client.readResource({uri:resources[0].uri})).contents[0].text;
  const bridge=(await build({stdin:{ contents: `
    import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';
    const frame=document.querySelector('iframe');
    const bridge=new AppBridge(null,{name:'DwGuard testing',version:'1.0.0'},{serverTools:{},message:{}});
    bridge.oninitialized=async()=>{
      await bridge.sendToolInput({arguments:{}});
      await bridge.sendToolResult(await window.loadBoard());
    };
    bridge.oncalltool=async({name})=>{if(name!=='dwguard_board')throw Error('Unexpected tool');return window.loadBoard()};
    bridge.onmessage=async ({content})=>{ window.lastPrompt=content[0].text;return {}; };
    window.init=async html=>{
      await bridge.connect(new PostMessageTransport(frame.contentWindow,frame.contentWindow));
      frame.srcdoc=html;
    };
    window.dark=()=>bridge.setHostContext({theme:'dark'});
  `,resolveDir:process.cwd()},bundle:true,write:false,platform:'browser'})).outputFiles[0].text;
  browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || undefined, timeout:12000,args:['--font-render-hinting=none']});
  const page=await browser.newPage({viewport:{width:1120,height:994},deviceScaleFactor:1.5});
  const errors=[];
  page.on('pageerror',e=>{console.log('pageerror',e.message);errors.push(e.message)});
  page.on('console',m=>{if(m.type()==='error') console.log(m.text())});
  page.setDefaultTimeout(5500);
  await page.exposeFunction('loadBoard',()=>m.call('board'));
  await page.setContent('<body style="margin:0"><iframe style="border:0;width:100%;height:100vh" sandbox="allow-scripts"></iframe></body>');
  await page.addScriptTag({content:bridge});
  await page.evaluate(html=>window.init(html),html);
  const f=page.frameLocator('iframe');
  await f.getByText('定义本轮验收目标').waitFor();
  await f.getByText('起草任务包',{exact:false}).click();
  await page.waitForFunction(()=>window.lastPrompt?.includes('dwguard_status'));
  await m.ok('spec',pack);await m.ok('prereview',review);await m.ok('dispatch');
  await fixture(dir);
  const records=checks.map(c=>c.criterionId!=='P-01'?c:{...c,result:'fail',evidence:'测试轨迹记录启动耗时 930ms，超过预算 130ms'});
  assert.equal((await m.call('audit',{checks:records})).structuredContent.ok,false);
  await f.locator('#refresh').click();
  await f.getByText(pack.title).waitFor();
  await f.locator('#toast').waitFor({state:'hidden'});
  await page.mouse.move(0,0);
  await page.screenshot({path:join(out,'desktop.png')});
  await f.getByRole('button',{name:/性能，/}).click();
  await f.getByText('P-01',{exact:true}).click();
  await f.getByText(/930ms/).waitFor();
  await f.getByText('规则库',{exact:true}).click();
  await f.locator('input').fill('AGC-RJ-013');
  await f.getByText('DW-AES-07',{exact:true}).waitFor();
  await f.getByText('验收概览',{exact:true}).click();
  await page.setViewportSize({width:360,height:1240});
  await page.evaluate(()=>window.dark());
  await page.waitForTimeout(350);
  const overflow=await f.locator('body').evaluate(e=>e.scrollWidth-e.clientWidth);
  assert.ok(overflow<=1,'Overflow: '+overflow);
  await page.screenshot({path:join(out,'panel.png')});
  assert.deepEqual(errors,[]);
  console.log('MCP AppBridge · empty, message, refresh, rework, criteria, search, narrow and dark passed.');
} finally {
  await browser?.close();
  await m.close();
  await rm(root,{recursive:true,force:true});
}
