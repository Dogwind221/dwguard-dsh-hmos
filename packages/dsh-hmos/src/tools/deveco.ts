/**
 * DSH adapter for the core `deveco` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */

import { createDevecoTool as createCore } from '@dwguard/hmos-core/tools/deveco.js';
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { ToolResult } from '@dwguard/hmos-core';

import type { Options } from '../config.js';
import type { PluginContext } from '../context.js';
import { hostServices } from '../host.js';

export { quoteShellArg } from '@dwguard/hmos-core/tools/deveco.js';
import type { BackgroundDeps, DevecoRunner } from '@dwguard/hmos-core/tools/deveco.js';

export function createDevecoTool(
  options: Options,
  ctx?: PluginContext,
  runner?: DevecoRunner,
  background: BackgroundDeps = {}
): ToolDefinition<unknown, ToolResult> {
  return createCore(options, hostServices(ctx), runner, background) as unknown as ToolDefinition<unknown, ToolResult>;
}
