/**
 * DSH adapter for the core `confirm` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createConfirmTool as createCore } from '@dwguard/hmos-core/tools/confirm.js';
import { hostServices } from '../host.js';
export function createConfirmTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
