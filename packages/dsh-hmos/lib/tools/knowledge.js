/**
 * DSH adapter for the core `knowledge` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createKnowledgeTool as createCore } from '@dwguard/hmos-core/tools/knowledge.js';
import { hostServices } from '../host.js';
export function createKnowledgeTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
