/**
 * DSH adapter for the core `status` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createStatusTool as createCore } from '@dwguard/hmos-core/tools/status.js';
import { hostServices } from '../host.js';
export function createStatusTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
