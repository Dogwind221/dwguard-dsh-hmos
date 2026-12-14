/**
 * DSH adapter for the core `deveco` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createDevecoTool as createCore } from '@dwguard/hmos-core/tools/deveco.js';
import { hostServices } from '../host.js';
export { quoteShellArg } from '@dwguard/hmos-core/tools/deveco.js';
export function createDevecoTool(options, ctx, runner, background = {}) {
    return createCore(options, hostServices(ctx), runner, background);
}
