/**
 * DSH adapter for the core `aesthetic` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createAestheticTool as createCore } from '@dwguard/hmos-core/tools/aesthetic.js';
import { hostServices } from '../host.js';
export function createAestheticTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
