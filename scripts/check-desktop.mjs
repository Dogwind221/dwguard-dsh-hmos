// Read through the installed Codex app-server, without creating a chat or running a turn.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const bin = process.argv[2] || (process.platform === 'win32' ? 'codex.exe' : 'codex');
const proc = spawn(bin, ['app-server', '--listen', 'stdio://'], {
  stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true
});
const lines = createInterface({ input: proc.stdout });
const send = message => proc.stdin.write(JSON.stringify({jsonrpc: '2.0', ...message}) + '\n');
const pending = new Map();
let seq = 0;
function request(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(Error('Timeout: ' + method));
    }, 45000);
    pending.set(id, (error, result) => {
      clearTimeout(timer);
      if (error) reject(Error(method + ' · ' + error.message));
      else resolve(result);
    });
    send({id, method, params});
  });
}
function abort(error) {
  for (const end of pending.values()) end(error);
  pending.clear();
}
proc.on('error', abort);
proc.stdin.on('error', abort);
proc.on('exit', () => abort(Error('Codex app-server exited')));
lines.on('line', line => {
  let msg;
  try { msg = JSON.parse(line); } catch { return; }
  if (msg.method || !pending.has(msg.id)) return;
  pending.get(msg.id)(msg.error, msg.result);
  pending.delete(msg.id);
});

try {
  const info = await request('initialize', {
    clientInfo: {name:'dwguard_diagnostics', title:'DwGuard local check', version:'0.2.0'},
    capabilities:{experimentalApi:true}
  });
  send({method:'initialized'});
  console.log('Codex app-server', info.userAgent?.split(' ')[0]);
  const {marketplaces} = await request('plugin/installed', {});
  const plugins = marketplaces.flatMap(m => m.plugins).filter(p => p.name === 'dwguard-gpt-hmos' && p.installed);
  assert.equal(plugins.length, 1, 'Expected a single installed DwGuard plugin.');
  const {id,enabled,localVersion,availability} = plugins[0];
  console.log({id, enabled, localVersion, availability});
  assert.ok(enabled, 'Enable DwGuard first.');
  const server = 'dwguard-hmos';
  const {data} = await request('mcpServerStatus/list', {serverName:server, detail:'full'});
  const status = data.find(s => s.name === server);
  assert.ok(status, 'DwGuard MCP server missing from this profile.');
  console.log({pluginId:status.pluginId, tools:Object.keys(status.tools).length, toolsError:status.toolsError});
  assert.equal(status.pluginId, id);
  const tool = Object.values(status.tools).find(t => t.name === 'dwguard_board');
  assert.ok(tool, 'Missing dwguard_board in the host catalog.');
  const types = tool._meta?.['openai/ui']?.entrypoints?.map(t=>t.type) ?? [];
  const uri = tool._meta?.ui?.resourceUri;
  console.log({types, uri});
  assert.ok(types.includes('global') && types.includes('thread') && uri?.startsWith('ui://'));
  assert.equal(tool.inputSchema.required?.length ?? 0, 0);
  const {contents} = await request('mcpServer/resource/read', {server, uri});
  const html = contents.find(r=>r.uri === uri && r.mimeType === 'text/html;profile=mcp-app')?.text;
  assert.ok(html, 'Workbench document missing.');
  const sha = content => createHash('sha256').update(content).digest('hex');
  const expected = readFileSync(new URL('../plugins/dwguard-gpt-hmos/dist/workbench.html', import.meta.url));
  assert.equal(sha(html), sha(expected), 'Installed workbench differs from the package.');
  console.log('Workbench SHA256', sha(html));
  console.log('codex://plugins/' + id + '/app/' + tool.name);
  console.log('Host discovery passed. Sidebar placement must be checked in the desktop window.');
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
} finally {
  lines.close();
  proc.stdin.end();
  const force = setTimeout(() => proc.kill(), 2500);
  force.unref();
}
