/**
 * DSH adapter for the core `code` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createCodeTool as createCore } from '@dwguard/hmos-core/tools/code.js';
import { hostServices } from '../host.js';
export { buildCodeArgs, createFileTail, defaultSpawn, parseCodeEvent, resolveCodeBinary } from '@dwguard/hmos-core/tools/code.js';
export function createCodeTool(options, ctx, deps = {}) {
    return createCore(options, hostServices(ctx), deps);
}
