/**
 * DSH adapter for the core `deveco` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { ToolResult } from '@dwguard/hmos-core';
import type { Options } from '../config.js';
import type { PluginContext } from '../context.js';
export { quoteShellArg } from '@dwguard/hmos-core/tools/deveco.js';
import type { BackgroundDeps, DevecoRunner } from '@dwguard/hmos-core/tools/deveco.js';
export declare function createDevecoTool(options: Options, ctx?: PluginContext, runner?: DevecoRunner, background?: BackgroundDeps): ToolDefinition<unknown, ToolResult>;
