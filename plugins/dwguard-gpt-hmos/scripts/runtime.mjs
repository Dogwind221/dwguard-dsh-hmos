import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { repo } from '../../../scripts/plugin-files.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
export { repo, runtimeFiles, runtimePath, market } from '../../../scripts/plugin-files.mjs';
export const scratch = join(repo, '.scratch/gpt');
const packages = join(repo, 'packages');

// An exact registry pin alone does not guarantee a workspace link.
export async function verifyCore() {
  const json = async path => JSON.parse(await readFile(path, 'utf8'));
  const core = await json(join(packages, 'core/package.json'));
  const expected = await realpath(join(packages, 'core/lib/index.js'));
  const fromCore = createRequire(join(packages, 'core/package.json'));
  const driver = await json(join(packages, 'deveco/package.json'));
  assert.equal(core.dependencies[driver.name], driver.version);
  assert.equal(await realpath(fromCore.resolve(driver.name)), await realpath(join(packages, 'deveco/lib/index.js')));
  const mcp = await json(join(packages, 'mcp-server/package.json'));
  assert.equal((await json(join(root, 'package.json'))).dependencies[mcp.name], mcp.version);
  assert.equal(await realpath(createRequire(import.meta.url).resolve(mcp.name)), await realpath(join(packages,'mcp-server/src/index.mjs')));
  for (const adapter of ['plugins/dwguard-dsh-hmos', 'plugins/dwguard-gpt-hmos', 'packages/mcp-server']) {
    const manifest = join(repo, adapter, 'package.json');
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
