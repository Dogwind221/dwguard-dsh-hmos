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
  dwguard_aesthetic: ['aesthetic', 'createAestheticTool'],
  dwguard_audit_dimension: ['auditDimension', 'createAuditDimensionTool'],
  dwguard_spec: ['spec', 'createSpecTool'],
  dwguard_prereview: ['prereview', 'createPrereviewTool'],
  dwguard_dispatch: ['dispatch', 'createDispatchTool'],
  dwguard_audit: ['audit', 'createAuditTool'],
  dwguard_calibration: ['calibration', 'createCalibrationTool'],
  dwguard_code: ['code', 'createCodeTool'],
  dwguard_confirm: ['confirm', 'createConfirmTool'],
  dwguard_design: ['design', 'createDesignTool'],
  dwguard_deveco: ['deveco', 'createDevecoTool'],
  dwguard_harness: ['harness', 'createHarnessTool'],
  dwguard_knowledge: ['knowledge', 'createKnowledgeTool'],
  dwguard_rules: ['rules', 'createRulesTool'],
  dwguard_scan: ['scan', 'createScanTool'],
  dwguard_shadow: ['shadow', 'createShadowTool'],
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
    capabilities: {
      tools: [...Object.keys(TOOL_FILES), 'dwguard_board'],
      board: true,
      localOnly: false
    },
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
    capabilities: {
      tools: [
        ...Object.keys(TOOL_FILES),
        'dwguard_board'
      ],
      board: true,
      localOnly: false
    },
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
  const missing = (fixture.requires ?? []).filter((tool) => !driver.capabilities.tools.includes(tool));
  if (missing.length > 0) return { skipped: true, reason: `missing capability: ${missing.join(', ')}` };
  if (fixture.requiresLocal === true && driver.capabilities.localOnly !== true) {
    return { skipped: true, reason: 'fixture needs a local device / DevEco environment' };
  }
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
      if (fixture.expect?.board !== undefined) {
        const board = await session.board();
        for (const [key, value] of Object.entries(fixture.expect.board)) {
          if (JSON.stringify(board?.[key]) !== JSON.stringify(value)) {
            throw new Error(`${label}: expected board.${key}=${JSON.stringify(value)}, got ${JSON.stringify(board?.[key])}`);
          }
        }
      }
    } finally {
      await session.close();
    }
  } finally {
    await rm(workspace, { recursive: true, force: true, maxRetries: 3 });
  }
  return { skipped: false };
}

/** Run a writer/reader check: writer writes a spec, reader sees it on its board. */
export async function runCrossRead(writer, reader, pack, label) {
  const workspace = await mkdtemp(join(tmpdir(), 'dwguard-cross-'));
  try {
    const write = await writer.open(workspace);
    try {
      const result = await write.call('dwguard_spec', pack);
      if (result.ok !== true) throw new Error(`${label}: writer spec failed: ${result.error ?? result.text ?? 'ok=false'}`);
    } finally {
      await write.close();
    }
    const read = await reader.open(workspace);
    try {
      const board = await read.board();
      if (board?.phase !== 'prereview') throw new Error(`${label}: reader expected phase prereview, got ${board?.phase}`);
      const status = await read.call('dwguard_status', {});
      if (status.ok !== true) throw new Error(`${label}: reader status failed: ${status.error ?? status.text ?? 'ok=false'}`);
    } finally {
      await read.close();
    }
  } finally {
    await rm(workspace, { recursive: true, force: true, maxRetries: 3 });
  }
}
