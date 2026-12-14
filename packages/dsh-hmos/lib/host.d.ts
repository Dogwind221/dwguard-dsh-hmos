/**
 * Map the DSH session and the harmony_ui_tree bridge onto the core's HostServices.
 *
 * @module dwguard-dsh-hmos/host
 */
import type { HostServices } from '@dwguard/hmos-core';
import type { PluginContext } from './context.js';
/** Build the host surface the core tools need from a DSH plugin context. */
export declare function hostServices(ctx?: PluginContext): HostServices;
