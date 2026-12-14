/**
 * DSH adapter for the core `design` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createDesignTool as createCore } from '@dwguard/hmos-core/tools/design.js';
import { hostServices } from '../host.js';
export function createDesignTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
