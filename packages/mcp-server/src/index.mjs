import { parseArgs } from 'node:util';
import { basename, isAbsolute } from 'node:path';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import Ajv from 'ajv';
import { createSpecTool, createPrereviewTool, createDispatchTool, createAuditDimensionTool,
  createAuditTool, createStatusTool, createConfirmTool, createRulesTool, createKnowledgeTool,
  createScanTool, createShadowTool, createCodeTool, createDevecoTool, createAestheticTool,
  createDesignTool, createHarnessTool, createCalibrationTool,
  resolveOptions, withCommandIdempotency } from 'dwguard-hmos-core';
import { schema, parameters } from './schema.mjs';
import { selectWorkspace, checkShared, checkInputs } from './workspace.mjs';

// Extensions are supplied by the host, never by MCP tool input.
export function createServer({ identity, argv = [], extension = {} }) {
  const { values } = parseArgs({ args: argv, options: {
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
  const server = new Server(identity, {
    capabilities: { tools: {}, ...extension.capabilities },
    instructions: '先调用 dwguard_status 核对工程。以 structuredContent.ok 判断结果。启动 DevEco Code、启用 auto、修改设备数据或采集屏幕前必须有用户明确授权。执行结果须独立审计。只有用户确认验收后才能调用 dwguard_confirm。'
  });
  const host = { workspace: ({ root }) => root };
  const ajv = new Ajv({ strict: false, allErrors: false, ownProperties: true });
  const tools = new Map();
  extension.register?.(server);
  for (const extra of extension.tools ?? []) {
    const { descriptor } = extra;
    tools.set(descriptor.name, { ...extra, validate: ajv.compile(descriptor.inputSchema) });
  }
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
      ...(extension.toolMeta ? { _meta: extension.toolMeta } : {})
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
  const directory = extension.routes?.(tools);
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: Array.from((directory ?? tools).values(), t => t.descriptor)
  }));

  function errorResult(text) {
    return { isError: true, content: [{ type: 'text', text }] };
  }
  async function run({ name, arguments: args = {} }, signal) {
    const tool = tools.get(name);
    if (!tool) return errorResult('未知工具 ' + name);
    if (!tool.validate(args)) return errorResult('参数不合法 · ' + ajv.errorsText(tool.validate.errors));
    if (args.commandId && Object.hasOwn(Object.prototype, args.commandId.trim())) return errorResult('无效 commandId');
    try {
      signal.throwIfAborted();
      const root = await selectWorkspace(server, pinned, extension.fallbackWorkspace);
      await checkShared(root);
      if (tool.execute) return await tool.execute(root, options, args);
      await checkInputs(root, name, args);
      signal.throwIfAborted();
      const command = tool.forRoot(root);
      const value = await command.execute(args, { signal, root });
      const content = command.output.render(args, value);
      if (name === 'dwguard_status') content[0].text = '工程 · ' + basename(root) + '\n' + content[0].text;
      return { content, structuredContent: value };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (tool.onError) return tool.onError(message);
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
    if (tools.get(params.name)?.readOnly || (!a.commandId && (
      params.name === 'dwguard_rules' ||
      (params.name === 'dwguard_status' && !a.markInboxRead) ||
      (params.name === 'dwguard_spec' && ['read','validate'].includes(a.action))
    ))) return run(params, signal);
    const result = writes.then(() => run(params, signal));
    writes = result.then(() => {}, () => {});
    return result;
  });
  return server;
}

export async function startStdio(config) {
  const server = createServer(config);
  await server.connect(new StdioServerTransport());
  return server;
}
