import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

async function connect(t,pin) {
  const root = await mkdtemp(join(tmpdir(),'DwGuard MCP test '));
  const entry = process.env.DWG_MCP_TEST_ENTRY || fileURLToPath(new URL('../bin/mcp.mjs', import.meta.url));
  const client = new Client({name:'generic-client',version:'1.0.0'});
  t.after(async () => {
    try { await client.close(); }
    finally { await rm(root,{recursive:true,force:true,maxRetries:3}); }
  });
  await client.connect(new StdioClientTransport({command:process.execPath,
    args:[entry,...(pin?['--workspace',root]:[])],cwd:root,env:{DWGUARD_WORKSPACE:''}}));
  return {client,root,call:(name,args={})=>client.callTool({name:'dwguard_'+name,arguments:args})};
}

test('plain stdio has 17 grouped tools and no desktop resources or UI metadata',async t=>{
  const {client,call}=await connect(t,true);
  assert.equal(client.getServerVersion().name,'dwguard-hmos-mcp');
  assert.equal(client.getServerCapabilities().resources,undefined);
  const {tools}=await client.listTools();
  assert.equal(new Set(tools.map(t=>t.name)).size,17);
  assert.ok(tools.every(t=>!t._meta && t.name!=='dwguard_board'));
  assert.equal((await call('status')).structuredContent.ok,true);
  assert.match((await call('knowledge',{action:'sops'})).structuredContent.summary,/14/);
  assert.equal((await call('board')).isError,true);
  assert.equal((await call('scan',{path:'..'})).isError,true);
  assert.equal((await call('status',{workspaceRoot:'..'})).isError,true);
});
test('missing root cannot select the process cwd or the desktop binding',async t=>{
  const {root,call}=await connect(t,false);
  assert.equal((await call('status')).isError,true);
  assert.equal(existsSync(join(root,'.shared')),false);
});
