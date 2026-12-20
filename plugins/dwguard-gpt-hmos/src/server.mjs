import { readFileSync } from 'node:fs';
import { ListResourcesRequestSchema, ReadResourceRequestSchema, McpError, ErrorCode } from '@modelcontextprotocol/sdk/types.js';
import { startStdio } from 'dwguard-hmos-mcp';
import { catalog, dashboard } from './board.mjs';
import { directoryWorkspace } from './workspace.mjs';

const file = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const { name, version } = JSON.parse(file('../plugin.json'));
const icons = [{ src: 'data:image/svg+xml;base64,' + Buffer.from(file('../assets/mark.svg')).toString('base64'), mimeType: 'image/svg+xml' }];
const uri = 'ui://dwguard/workbench-v1.html';
const mimeType = 'text/html;profile=mcp-app';
const resource = { uri, name: 'DwGuard HMOS', mimeType };
const board = {
  name: 'dwguard_board', title: 'DwGuard HMOS', icons,
  description: '在当前工作区打开鸿蒙验收工作台，查看阶段、四维判据、规则和记录。',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true, openWorldHint: false },
  _meta: { ui: { resourceUri: uri, visibility: ['app'] },
    'openai/ui': { entrypoints: [{ type: 'global' }, { type: 'thread' }] } }
};
function boardResult(data) {
  return { content: [{ type: 'text', text: data.phaseLabel ?? data.message ?? '待写任务包' }],
    _meta: { 'dwguard/board': data } };
}

await startStdio({
  identity: { name, version, icons },
  argv: process.argv.slice(2),
  extension: {
    capabilities: { resources: {} },
    toolMeta: { ui: { visibility: ['model'] } },
    tools: [{
      descriptor: board, readOnly: true,
      execute: async (root, options) => boardResult(await dashboard(root, options)),
      onError: message => boardResult({ phase: 'unbound', message, ...catalog })
    }],
    routes: import.meta.dwguardDirectory ? (await import('./operations.mjs')).operations : undefined,
    fallbackWorkspace: import.meta.dwguardDirectory ? directoryWorkspace : undefined,
    register(server) {
      server.setRequestHandler(ListResourcesRequestSchema, async () => ({ resources: [resource] }));
      server.setRequestHandler(ReadResourceRequestSchema, async ({ params }) => {
        if (params.uri !== uri) throw new McpError(ErrorCode.InvalidParams, 'Unknown DwGuard resource');
        return { contents: [{ ...resource, text: file('./workbench.html'),
          _meta: { ui: { prefersBorder: false, csp: { connectDomains: [], resourceDomains: [] } } } }] };
      });
    }
  }
});
