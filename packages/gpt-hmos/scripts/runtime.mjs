import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const runtimeFiles = [
  'plugin.json', 'mcp.json', 'assets/mark.svg', 'skills/dwguard-hmos/SKILL.md',
  'dist/server.mjs', 'dist/workbench.html', 'knowledge/engineering.json',
  'knowledge/sops.json', 'LICENSE', 'THIRD-PARTY.txt'
];

// An exact registry pin alone does not guarantee a workspace link.
export async function verifyCore() {
  const json = async path => JSON.parse(await readFile(path, 'utf8'));
  const core = await json(join(root, '../core/package.json'));
  const expected = await realpath(join(root, '../core/lib/index.js'));
  const fromCore = createRequire(join(root, '../core/package.json'));
  const driver = await json(join(root, '../deveco/package.json'));
  assert.equal(core.dependencies[driver.name], driver.version);
  assert.equal(await realpath(fromCore.resolve(driver.name)), await realpath(join(root, '../deveco/lib/index.js')));
  const mcp = await json(join(root, '../mcp-server/package.json'));
  assert.equal((await json(join(root, 'package.json'))).dependencies[mcp.name], mcp.version);
  assert.equal(await realpath(createRequire(import.meta.url).resolve(mcp.name)), await realpath(join(root,'../mcp-server/src/index.mjs')));
  for (const adapter of ['dsh-hmos', 'gpt-hmos', 'mcp-server']) {
    const manifest = join(root, '..', adapter, 'package.json');
    const dep = (await json(manifest)).dependencies[core.name];
    const entry = await realpath(createRequire(manifest).resolve(core.name));
    if (dep !== core.version || entry !== expected) {
      throw Error(adapter + ' must use packages/core@' + core.version + '. Run npm ci at the workspace root.');
    }
  }
}

export async function checkMcp(folder) {
  const config = JSON.parse(await readFile(join(folder, 'mcp.json'), 'utf8'));
  assert.deepEqual(config, {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: {
      'dwguard-hmos': {type:'stdio', command:'node', args:['${PLUGIN_ROOT}/dist/server.mjs'], cwd:'${PLUGIN_ROOT}'}
    }
  }, 'Refusing to distribute a locally customized MCP configuration');
}
