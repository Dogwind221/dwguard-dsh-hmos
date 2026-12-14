/**
 * DSH adapter for the core command-idempotency wrapper.
 *
 * @module dwguard-dsh-hmos/idempotency
 */
import { withCommandIdempotency as coreWithCommandIdempotency } from '@dwguard/hmos-core';
import { hostServices } from './host.js';
export function withCommandIdempotency(tool, options, ctx) {
    return coreWithCommandIdempotency(tool, options, hostServices(ctx));
}
