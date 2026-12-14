/**
 * DSH adapter for the core `scan` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createScanTool as createCore } from '@dwguard/hmos-core/tools/scan.js';
import { hostServices } from '../host.js';
export function createScanTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
