/**
 * DSH adapter for the core `shadow` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createShadowTool as createCore } from '@dwguard/hmos-core/tools/shadow.js';
import { hostServices } from '../host.js';
export function createShadowTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
