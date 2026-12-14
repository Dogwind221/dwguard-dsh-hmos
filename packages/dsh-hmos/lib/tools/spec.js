/**
 * DSH adapter for the core `spec` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createSpecTool as createCore } from '@dwguard/hmos-core/tools/spec.js';
import { hostServices } from '../host.js';
export function createSpecTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
