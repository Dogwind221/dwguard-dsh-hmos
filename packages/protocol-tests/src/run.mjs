// Adapter drivers + fixture runner for the cross-adapter protocol tests.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const REPO = resolve(HERE, '..', '..', '..');
const DSH = join(REPO, 'packages', 'dsh-hmos', 'lib');
const CORE = join(REPO, 'packages', 'core', 'lib');
const GPT_SERVER = join(REPO, 'packages', 'gpt-hmos', 'plugins', 'dwguard-gpt-hmos', 'dist', 'server.mjs');

const TOOL_FILES = {
  dwguard_spec: ['spec', 'createSpecTool'],
  dwguard_prereview: ['prereview', 'createPrereviewTool'],
  dwguard_dispatch: ['dispatch', 'createDispatchTool'],
  dwguard_audit: ['audit', 'createAuditTool'],
  dwguard_audit_dimension: ['auditDimension', 'createAuditDimensionTool'],
  dwguard_confirm: ['confirm', 'createConfirmTool'],
  dwguard_scan: ['scan', 'createScanTool'],
  dwguard_status: ['status', 'createStatusTool']
};

export async function dshDriver() {
  const core = await import(pathToFileURL(join(CORE, 'index.js')).href);
  const options = core.resolveOptions({ deviceMode: 'single' });
  const tools = {};
  for (const [name, [file, factory]] of Object.entries(TOOL_FILES)) {
    const mod = await import(pathToFileURL(join(DSH, 'tools', `${file}.js`)).href);
    tools[name] = mod[factory](options, undefined);
  }
  return {
    name: 'dsh-hmos',
    async open(workspace) {
      return {
        async call(name, args) {
          const tool = tools[name];
          if (tool === undefined) return { ok: false, isError: true, error: `unknown tool ${name}` };
          try {
            const result = await tool.execute(args, {
              signal: new AbortController().signal,
              agent: { session: { header: { cwd: workspace } } }
            });
            return { ok: result.ok === true, isError: false, structured: result };
          } catch (error) {
            return { ok: false, isError: true, error: error instanceof Error ? error.message : String(error) };
          }
        },
        async board() {
          return core.readBoard(workspace, options, new Date().toISOString());
        },
        async close() {}
      };
    }
  };
}

export async function gptDriver() {
  return {
    name: 'gpt-hmos',
    async open(workspace) {
      const client = new Client({ name: 'dwguard-protocol-test', version: '1.0.0' }, { capabilities: {} });
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: [GPT_SERVER, '--workspace', workspace, '--device-mode', 'single'],
        stderr: 'inherit'
      });
      await client.connect(transport);
      return {
        async call(name, args) {
          try {
            const result = await client.callTool({ name, arguments: args });
            return {
              ok: result.structuredContent?.ok === true,
              isError: result.isError === true,
              structured: result.structuredContent,
              text: result.content?.[0]?.text
            };
          } catch (error) {
            return { ok: false, isError: true, error: error instanceof Error ? error.message : String(error) };
          }
        },
        async board() {
          const result = await client.callTool({ name: 'dwguard_board', arguments: {} });
          return result._meta?.['dwguard/board'] ?? result.structuredContent;
        },
        async close() {
          await client.close();
        }
      };
    }
  };
}

/** Run one fixture.json against one adapter driver in a fresh temp workspace. */
export async function runFixture(driver, fixture, label = `${driver.name}:${fixture.name}`) {
  const workspace = await mkdtemp(join(tmpdir(), 'dwguard-protocol-'));
  try {
    for (const seed of fixture.seed ?? []) {
      const file = join(workspace, seed.path);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, seed.content, 'utf8');
    }
    const session = await driver.open(workspace);
    try {
      for (const [index, call] of fixture.calls.entries()) {
        const result = await session.call(call.tool, call.args ?? {});
        if (call.expect?.ok !== undefined && result.ok !== call.expect.ok) {
          throw new Error(`${label} call #${index} ${call.tool}: expected ok=${call.expect.ok}, got ok=${result.ok} (${result.error ?? result.text ?? JSON.stringify(result.structured).slice(0, 300)})`);
        }
        if (call.expect?.isError !== undefined && result.isError !== call.expect.isError) {
          throw new Error(`${label} call #${index} ${call.tool}: expected isError=${call.expect.isError}, got ${result.isError}`);
        }
      }
      for (const path of fixture.expect?.files ?? []) {
        await readFile(join(workspace, path), 'utf8');
      }
      for (const path of fixture.expect?.filesAbsent ?? []) {
        let exists = true;
        try {
          await readFile(join(workspace, path), 'utf8');
        } catch {
          exists = false;
        }
        if (exists) throw new Error(`${label}: expected ${path} to be absent`);
      }
      if (fixture.expect?.phase !== undefined) {
        const board = await session.board();
        if (board?.phase !== fixture.expect.phase) {
          throw new Error(`${label}: expected phase ${fixture.expect.phase}, got ${board?.phase}`);
        }
      }
    } finally {
      await session.close();
    }
  } finally {
    await rm(workspace, { recursive: true, force: true, maxRetries: 3 });
  }
}
