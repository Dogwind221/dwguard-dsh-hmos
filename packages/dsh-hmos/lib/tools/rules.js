/**
 * DSH adapter for the core `rules` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createRulesTool as createCore } from '@dwguard/hmos-core/tools/rules.js';
import { hostServices } from '../host.js';
export function createRulesTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
