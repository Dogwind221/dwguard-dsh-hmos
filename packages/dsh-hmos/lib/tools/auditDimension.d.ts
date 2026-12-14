/**
 * DSH adapter for the core `auditDimension` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { ToolResult } from '@dwguard/hmos-core';
import type { Options } from '../config.js';
import type { PluginContext } from '../context.js';
export declare function createAuditDimensionTool(options: Options, ctx?: PluginContext): ToolDefinition<unknown, ToolResult>;
