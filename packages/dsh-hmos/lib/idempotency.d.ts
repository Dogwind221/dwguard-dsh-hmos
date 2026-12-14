/**
 * DSH adapter for the core command-idempotency wrapper.
 *
 * @module dwguard-dsh-hmos/idempotency
 */
import { type ToolDefinition } from '@dwguard/hmos-core';
import type { Options } from './config.js';
import type { PluginContext } from './context.js';
export declare function withCommandIdempotency<T>(tool: ToolDefinition<unknown, T>, options: Options, ctx?: PluginContext): ToolDefinition<unknown, T>;
