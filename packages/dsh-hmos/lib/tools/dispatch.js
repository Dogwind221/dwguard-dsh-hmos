/**
 * DSH adapter for the core `dispatch` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createDispatchTool as createCore } from '@dwguard/hmos-core/tools/dispatch.js';
import { hostServices } from '../host.js';
export function createDispatchTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
