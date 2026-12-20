#!/usr/bin/env node
// Keep the existing DSH bin and programmatic imports working.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runCli } from 'dwguard-hmos-cli';
export * from 'dwguard-hmos-cli';

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runCli();
}
