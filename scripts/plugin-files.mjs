import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const repo = fileURLToPath(new URL('../', import.meta.url));
export const plugin = 'plugins/dwguard-gpt-hmos';
export const market = '.agents/plugins/marketplace.json';
export const runtimeFiles = [
  'plugin.json', 'mcp.json', 'assets/mark.svg', 'skills/dwguard-hmos/SKILL.md',
  'dist/server.mjs', 'dist/workbench.html', 'knowledge/engineering.json',
  'knowledge/sops.json', 'LICENSE', 'THIRD-PARTY.txt'
];

// A source checkout has one top-level library. ZIP installations carry a private copy.
export function runtimePath(file) {
  if (!runtimeFiles.includes(file)) throw Error('Unknown runtime file ' + file);
  if (file.startsWith('knowledge/') && existsSync(join(repo, 'scripts/knowledge.mjs'))) {
    return join(repo, file);
  }
  return join(repo, plugin, file);
}
