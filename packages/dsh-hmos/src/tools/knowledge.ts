/**
 * DSH adapter for the core `knowledge` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */

import { createKnowledgeTool as createCore } from '@dwguard/hmos-core/tools/knowledge.js';
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { ToolResult } from '@dwguard/hmos-core';

import type { Options } from '../config.js';
import type { PluginContext } from '../context.js';
import { hostServices } from '../host.js';



export function createKnowledgeTool(
  options: Options,
  ctx?: PluginContext
): ToolDefinition<unknown, ToolResult> {
  return createCore(options, hostServices(ctx)) as unknown as ToolDefinition<unknown, ToolResult>;
}
