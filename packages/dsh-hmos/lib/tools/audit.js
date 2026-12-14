/**
 * DSH adapter for the core `audit` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createAuditTool as createCore } from '@dwguard/hmos-core/tools/audit.js';
import { hostServices } from '../host.js';
export function createAuditTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
