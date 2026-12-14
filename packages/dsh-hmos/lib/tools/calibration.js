/**
 * DSH adapter for the core `calibration` tool.
 *
 * The DSH host supplies the session working directory (and the optional
 * harmony_ui_tree bridge); the tool logic lives in @dwguard/hmos-core.
 */
import { createCalibrationTool as createCore } from '@dwguard/hmos-core/tools/calibration.js';
import { hostServices } from '../host.js';
export function createCalibrationTool(options, ctx) {
    return createCore(options, hostServices(ctx));
}
