/**
 * Plugin configuration and its defensive normalization.
 *
 * The loader validates this schema before `apply` runs, but `apply` also
 * accepts an empty object (a row with no `config:`), so every field is
 * re-defaulted here instead of trusting the argument.
 *
 * @module dwguard-dsh-hmos/config
 */
/** Loader-facing schema of the `dsh` row's `config` block. */
export declare const Config: any;
export { resolveOptions } from '@dwguard/hmos-core/config.js';
export type { Options } from '@dwguard/hmos-core/config.js';
