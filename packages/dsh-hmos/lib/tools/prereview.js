/**
 * DSH adapter for the core `prereview` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createPrereviewTool as createCore } from '@dwguard/hmos-core/tools/prereview.js';
import { hostServices } from '../host.js';
export function createPrereviewTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
