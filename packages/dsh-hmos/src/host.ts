/**
 * Map the DSH session and the harmony_ui_tree bridge onto the core's HostServices.
 *
 * @module dwguard-dsh-hmos/host
 */

import type { HostServices, ToolRunContext } from '@dwguard/hmos-core';

import type { PluginContext } from './context.js';
import { captureHarmonyUiTree } from './deveco.js';

interface DshExec extends ToolRunContext {
  readonly agent?: {
    readonly session?: {
      readonly header?: { readonly cwd?: string };
    };
  };
}

/** Build the host surface the core tools need from a DSH plugin context. */
export function hostServices(ctx?: PluginContext): HostServices {
  return {
    workspace(exec) {
      const cwd = (exec as DshExec).agent?.session?.header?.cwd;
      if (typeof cwd !== 'string' || cwd.length === 0) {
        throw new Error('workspace unavailable: the DSH session has no working directory');
      }
      return cwd;
    },
    captureUiTree: (exec) => captureHarmonyUiTree(ctx, exec as never)
  };
}
