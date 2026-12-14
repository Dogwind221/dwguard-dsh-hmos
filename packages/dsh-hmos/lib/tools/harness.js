/**
 * DSH adapter for the core `harness` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createHarnessTool as createCore } from '@dwguard/hmos-core/tools/harness.js';
import { hostServices } from '../host.js';
export function createHarnessTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
