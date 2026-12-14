#!/usr/bin/env node
/**
 * Root compatibility shim for the pre-monorepo CI workflow.
 *
 * The repository CI still runs `node scripts/verify-publish.mjs` from the root;
 * the real publish gate lives in packages/dsh-hmos/scripts/verify-publish.mjs
 * after the monorepo move. This shim keeps the existing workflow green until
 * the CI workflow update lands in its own PR (the push token needs the
 * `workflow` scope for that file change).
 */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const packageDir = join(root, 'packages', 'dsh-hmos');
const script = join(packageDir, 'scripts', 'verify-publish.mjs');
const result = spawnSync(process.execPath, [script], {
  cwd: packageDir,
  stdio: 'inherit'
});
process.exit(result.status ?? 1);
