#!/usr/bin/env node
// Compatibility entry for older callers of the DSH publish check.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const packageDir = join(root, 'plugins', 'dwguard-dsh-hmos');
const script = join(packageDir, 'scripts', 'verify-publish.mjs');
const result = spawnSync(process.execPath, [script], {
  cwd: packageDir,
  stdio: 'inherit'
});
process.exit(result.status ?? 1);
