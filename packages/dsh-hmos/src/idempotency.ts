/**
 * DSH adapter for the core command-idempotency wrapper.
 *
 * @module dwguard-dsh-hmos/idempotency
 */

import {
  withCommandIdempotency as coreWithCommandIdempotency,
  type ToolDefinition
} from '@dwguard/hmos-core';

import type { Options } from './config.js';
import type { PluginContext } from './context.js';
import { hostServices } from './host.js';

export function withCommandIdempotency<T>(
  tool: ToolDefinition<unknown, T>,
  options: Options,
  ctx?: PluginContext
): ToolDefinition<unknown, T> {
  return coreWithCommandIdempotency(tool, options, hostServices(ctx));
}
