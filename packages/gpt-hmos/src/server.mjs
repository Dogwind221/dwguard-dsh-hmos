import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { basename, isAbsolute } from 'node:path';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema, ListResourcesRequestSchema,
  ReadResourceRequestSchema, McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js';
import Ajv from 'ajv';
import { createSpecTool, createPrereviewTool, createDispatchTool, createAuditDimensionTool,
  createAuditTool, createStatusTool, createConfirmTool, createRulesTool, createKnowledgeTool,
  createScanTool, createShadowTool, createCodeTool, createDevecoTool, createAestheticTool,
  createDesignTool, createHarnessTool, createCalibrationTool,
  resolveOptions, withCommandIdempotency } from 'dwguard-hmos-core';
import { schema, parameters } from './schema.mjs';
import { catalog, dashboard } from './board.mjs';
import { selectWorkspace, checkShared, checkInputs, directoryWorkspace } from './workspace.mjs';

const { values } = parseArgs({ options: {
  workspace: { type: 'string' }, 'device-mode': { type: 'string' },
  'code-bin': { type: 'string' }, 'deveco-bin': { type: 'string' },
  'hdc-bin': { type: 'string' }, 'device-pool': { type: 'string' }
} });
const pinned = values.workspace ?? process.env.DWGUARD_WORKSPACE;
const mode = values['device-mode'] ?? 'auto';
if (!['single', 'matrix', 'auto'].includes(mode)) throw new Error('Invalid --device-mode');
for (const key of ['code-bin','deveco-bin','hdc-bin']) {
  const path = values[key];
  if (path && (!isAbsolute(path) || /[\r\n"&|<>^%!`]/.test(path))) throw Error('Invalid --' + key);
}
const devicePool = JSON.parse(values['device-pool'] ?? '[]');
if (!Array.isArray(devicePool)) throw Error('Invalid --device-pool');
const options = resolveOptions({ deviceMode: mode, devicePool,
  devecoCodePath: values['code-bin'], devecocliPath: values['deveco-bin'], hdcPath: values['hdc-bin'] });
const file = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const { name, version } = JSON.parse(file('../plugin.json'));
const icons = [{ src: 'data:image/svg+xml;base64,' + Buffer.from(file('../assets/mark.svg')).toString('base64'), mimeType: 'image/svg+xml' }];
const server = new Server({ name, version, icons }, {
  capabilities: { tools: {}, resources: {} },
  instructions: '先调用 dwguard_status 核对工程。以 structuredContent.ok 判断结果。启动 DevEco Code、启用 auto、修改设备数据或采集屏幕前必须有用户明确授权。执行结果须独立审计。只有用户确认验收后才能调用 dwguard_confirm。'
});
const uri = 'ui://dwguard/workbench-v1.html';
const mimeType = 'text/html;profile=mcp-app';
const resource = { uri, name: 'DwGuard HMOS', mimeType };
server.setRequestHandler(ListResourcesRequestSchema, async () => ({ resources: [resource] }));
server.setRequestHandler(ReadResourceRequestSchema, async ({ params }) => {
  if (params.uri !== uri) throw new McpError(ErrorCode.InvalidParams, 'Unknown DwGuard resource');
  return { contents: [{ ...resource, text: file('./workbench.html'),
    _meta: { ui: { prefersBorder: false, csp: { connectDomains: [], resourceDomains: [] } } } }] };
});

const host = { workspace: ({ root }) => root };
const ajv = new Ajv({ strict: false, allErrors: false, ownProperties: true });
const tools = new Map();
const board = {
  name: 'dwguard_board', title: 'DwGuard HMOS', icons,
  description: '在当前工作区打开鸿蒙验收工作台，查看阶段、四维判据、规则和记录。',
  inputSchema: parameters({}),
  annotations: { readOnlyHint: true, openWorldHint: false },
  _meta: { ui: { resourceUri: uri, visibility: ['app'] },
    'openai/ui': { entrypoints: [{ type: 'global' }, { type: 'thread' }] } }
};
tools.set(board.name, { descriptor: board, validate: ajv.compile(board.inputSchema) });
for (const create of [createSpecTool, createPrereviewTool, createDispatchTool, createAuditDimensionTool,
  createAuditTool, createStatusTool, createConfirmTool, createKnowledgeTool, createRulesTool,
  createScanTool, createShadowTool, createCodeTool, createDevecoTool, createAestheticTool,
  createDesignTool, createHarnessTool, createCalibrationTool]) {
  const command = withCommandIdempotency(create(options, host), options, host);
  const inputSchema = parameters(command.parameters);
  const descriptor = {
    name: command.name, description: command.description, inputSchema,
    outputSchema: schema(command.output.schema),
    annotations: { openWorldHint: create === createCodeTool || create === createDevecoTool },
    _meta: { ui: { visibility: ['model'] } }
  };
  // Code jobs and device timers are stateful. Roots can change in the same MCP session.
  const instances = new Map();
  const forRoot = root => {
    if (create !== createCodeTool && create !== createDevecoTool) return command;
    if (!instances.has(root)) instances.set(root, withCommandIdempotency(create(options, host), options, host));
    return instances.get(root);
  };
  tools.set(command.name, { forRoot, descriptor, validate: ajv.compile(inputSchema) });
}
const directory = import.meta.dwguardDirectory ? (await import('./operations.mjs')).operations(tools) : null;
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: Array.from((directory ?? tools).values(), t => t.descriptor)
}));

function errorResult(text) {
  return { isError: true, content: [{ type: 'text', text }] };
}
function boardResult(data) {
  return { content: [{ type: 'text', text: data.phaseLabel ?? data.message ?? '待写任务包' }],
    _meta: { 'dwguard/board': data } };
}

async function run({ name, arguments: args = {} }, signal) {
  const tool = tools.get(name);
  if (!tool) return errorResult('未知工具 ' + name);
  if (!tool.validate(args)) return errorResult('参数不合法 · ' + ajv.errorsText(tool.validate.errors));
  if (args.commandId && Object.hasOwn(Object.prototype, args.commandId.trim())) return errorResult('无效 commandId');
  try {
    signal.throwIfAborted();
    const root = await selectWorkspace(server, pinned, import.meta.dwguardDirectory ? directoryWorkspace : undefined);
    await checkShared(root);
    if (name === board.name) return boardResult(await dashboard(root, options));
    await checkInputs(root, name, args);
    signal.throwIfAborted();
    const command = tool.forRoot(root);
    const value = await command.execute(args, { signal, root });
    const content = command.output.render(args, value);
    if (name === 'dwguard_status') content[0].text = '工程 · ' + basename(root) + '\n' + content[0].text;
    return { content, structuredContent: value };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (name === board.name) return boardResult({ phase: 'unbound', message, ...catalog });
    return errorResult(message);
  }
}

// Core allocates sequential artifact IDs. Serialize writes in one local server.
// A long status poll must not prevent the delivery it is waiting for.
let writes = Promise.resolve();
server.setRequestHandler(CallToolRequestSchema, async ({ params }, { signal }) => {
  if (directory) {
    const route = directory.get(params.name);
    if (!route) return errorResult('Unknown operation.');
    const args = params.arguments ?? {};
    if (!route.validate(args)) return errorResult('Invalid arguments: ' + ajv.errorsText(route.validate.errors));
    params = {name:route.base, arguments:{...args, ...route.fixed}};
  }
  const a = params.arguments ?? {};
  if (params.name === board.name || (!a.commandId && (
    params.name === 'dwguard_rules' ||
    (params.name === 'dwguard_status' && !a.markInboxRead) ||
    (params.name === 'dwguard_spec' && ['read','validate'].includes(a.action))
  ))) return run(params, signal);
  const result = writes.then(() => run(params, signal));
  writes = result.then(() => {}, () => {});
  return result;
});
await server.connect(new StdioServerTransport());
