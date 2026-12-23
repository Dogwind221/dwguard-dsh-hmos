#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
if (args.length === 1 && ['-v', '--version'].includes(args[0])) {
  console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
} else if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
  console.log(`DwGuard HMOS · local MCP server (stdio)
Usage: dwguard-gpt-hmos [--workspace <absolute-project-path>] [options]
Without --workspace, set DWGUARD_WORKSPACE or provide exactly one local MCP root.
Options: --light | --review-only  --max-audit-rounds N  --max-audit-tokens N
         --device-mode auto|single|matrix  --device-pool <JSON array>
         --deveco-bin <path>  --code-bin <path>  --hdc-bin <path>
Only use trusted projects and executables. This process waits for an MCP client.
Desktop plugin: https://github.com/Dogwind221/dwguard-dsh-hmos/releases/latest`);
} else {
  const checkout = new URL('../dist/server.mjs', import.meta.url);
  await import(existsSync(checkout) ? checkout.href : '../plugins/dwguard-gpt-hmos/dist/server.mjs');
}
