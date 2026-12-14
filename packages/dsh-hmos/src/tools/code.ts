/**
 * DSH adapter for the core `code` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */

import { createCodeTool as createCore } from '@dwguard/hmos-core/tools/code.js';
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { ToolResult } from '@dwguard/hmos-core';

import type { Options } from '../config.js';
import type { PluginContext } from '../context.js';
import { hostServices } from '../host.js';

export { buildCodeArgs, createFileTail, defaultSpawn, parseCodeEvent, resolveCodeBinary } from '@dwguard/hmos-core/tools/code.js';
import type { CodeDeps } from '@dwguard/hmos-core/tools/code.js';

export function createCodeTool(
  options: Options,
  ctx?: PluginContext,
  deps: CodeDeps = {}
): ToolDefinition<unknown, ToolResult> {
  return createCore(options, hostServices(ctx), deps) as unknown as ToolDefinition<unknown, ToolResult>;
}
