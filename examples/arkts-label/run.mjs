// Replays a compiler-confirmed defect through the built, two-tool GPT server.
// No device, model, CLI installation or existing user workspace is needed.
import { mkdtemp, copyFile, readFile, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';

const here = name => new URL(name, import.meta.url);
const task = JSON.parse(await readFile(here('task.json'),'utf8'));
const project = await realpath(await mkdtemp(join(tmpdir(),'dwguard-example-')));
const client = new Client({name:'dwguard-example',version:'1.0.0'});
const server = fileURLToPath(here('../../plugins/dwguard-gpt-hmos/dist/server.mjs'));
const call = async (name,args) => {
  const r = await client.callTool({name:'dwguard_'+name,arguments:args});
  if (r.isError) throw Error(r.content[0].text);
  return r.structuredContent;
};
try {
  await client.connect(new StdioClientTransport({command:process.execPath,args:[server,'--workspace',project,'--light']}));
  console.log('实验目录',project);
  console.log('任务',task.requirement);
  for (const [i,file] of ['before.ets','after.ets'].entries()) {
    await copyFile(here(file),join(project,task.path));
    const scan = await call('scan',task);
    assert.equal(scan.ok,true);
    const packet = JSON.parse(scan.detail);
    const defect = packet.buildLogs.staticChecks.find(hit=>hit.ruleId==='ARKTS-ANY-001');
    const valid = packet.diff.includes('updateLabel(value: string)') &&
      packet.diff.includes('this.message = value') && packet.diff.includes("this.updateLabel('Welcome')");
    assert.equal(valid,i===1);
    if (!valid) assert.equal(defect.line,6);
    const audit = await call('audit',{lightScan:i+1,checks:[{
      criterionId:packet.task.criterionId,result:valid?'pass':'fail',
      evidence:{
        file:'Index.ets',
        line:6,
        quote:valid?'private updateLabel(value: string): void':'private updateLabel(value: any): void',
        expected:'string',
        actual:valid?'string':'any',
        source:'static_analysis'
      }
    }]});
    assert.equal(audit.ok,valid);
    console.log(scan.summary, audit.summary, audit.detail);
    console.log('审计记录',join(project,audit.files[0]));
  }
} finally { await client.close(); }
