/**
 * DSH adapter for the core `auditDimension` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createAuditDimensionTool as createCore } from '@dwguard/hmos-core/tools/auditDimension.js';
import { hostServices } from '../host.js';
export function createAuditDimensionTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
