#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { startStdio } from '../src/index.mjs';

const {name,version} = JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8'));
const argv = process.argv.slice(2);
if (argv.length === 1 && ['--version','-v'].includes(argv[0])) console.log(version);
else if (argv.length === 1 && ['--help','-h'].includes(argv[0])) {
  console.log('Usage: dwguard-hmos-mcp [--workspace <absolute path>] [--light | --review-only] [--max-audit-rounds N] [--max-audit-tokens N] [--device-mode auto|single|matrix] [--device-pool <JSON>] [--code-bin <path>] [--deveco-bin <path>] [--hdc-bin <path>]');
} else {
  await startStdio({identity:{name,version},argv});
}
