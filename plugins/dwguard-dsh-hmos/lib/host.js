/**
 * Map the DSH session and the harmony_ui_tree bridge onto the core's HostServices.
 *
 * @module dwguard-dsh-hmos/host
 */
import { captureHarmonyUiTree } from './deveco.js';
/** Build the host surface the core tools need from a DSH plugin context. */
export function hostServices(ctx) {
    return {
        workspace(exec) {
            const cwd = exec.agent?.session?.header?.cwd;
            if (typeof cwd !== 'string' || cwd.length === 0) {
                throw new Error('workspace unavailable: the DSH session has no working directory');
            }
            return cwd;
        },
        captureUiTree: (exec) => captureHarmonyUiTree(ctx, exec)
    };
}
