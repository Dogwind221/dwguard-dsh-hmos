/**
 * DSH adapter for the core `dispatch` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */

import { createDispatchTool as createCore } from '@dwguard/hmos-core/tools/dispatch.js';
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { ToolResult } from '@dwguard/hmos-core';

import type { Options } from '../config.js';
import type { PluginContext } from '../context.js';
import { hostServices } from '../host.js';



export function createDispatchTool(
  options: Options,
  ctx?: PluginContext
): ToolDefinition<unknown, ToolResult> {
  return createCore(options, hostServices(ctx)) as unknown as ToolDefinition<unknown, ToolResult>;
}
