/**
 * DSH loader-facing configuration schema.
 *
 * The defaults and normalization live in @dwguard/hmos-core's resolveOptions;
 * this schemastery schema only validates the dsh row's config block. The two
 * must stay in lockstep — tests/core-wiring.test.mjs asserts their defaults
 * resolve to the same options.
 *
 * @module dwguard-dsh-hmos/config
 */
/** Loader-facing schema of the `dsh` row's `config` block. */
export declare const Config: any;
export { resolveOptions } from '@dwguard/hmos-core/config.js';
export type { Options } from '@dwguard/hmos-core/config.js';
