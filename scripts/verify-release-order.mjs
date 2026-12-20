#!/usr/bin/env node
/**
 * Release-order gate: the DSH adapter pins an exact dwguard-hmos-core version
 * and may only be released after that core version is on the registry.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));

const core = readJson('packages/core/package.json');
const driver = readJson('packages/deveco/package.json');
if (core.dependencies?.[driver.name] !== driver.version) {
  throw Error('Core must pin ' + driver.name + '@' + driver.version);
}
const dsh = readJson('plugins/dwguard-dsh-hmos/package.json');
const gpt = readJson('plugins/dwguard-gpt-hmos/package.json');
const cli = readJson('packages/cli/package.json');
const mcp = readJson('packages/mcp-server/package.json');
for (const [consumer, dep] of [[dsh,cli],[cli,driver],[gpt,mcp],[mcp,core]]) {
  if (consumer.dependencies[dep.name] !== dep.version) {
    throw Error(consumer.name + ' must pin ' + dep.name + '@' + dep.version);
  }
}
const pin = dsh.dependencies?.['dwguard-hmos-core'];

if (pin !== core.version) {
  console.error(`release-order: plugins/dwguard-dsh-hmos must pin dwguard-hmos-core exactly; pin=${pin} core=${core.version}`);
  process.exit(1);
}
const gptPin = gpt.dependencies?.['dwguard-hmos-core'];
if (gptPin !== core.version) {
  console.error(`release-order: plugins/dwguard-gpt-hmos must pin dwguard-hmos-core exactly; pin=${gptPin} core=${core.version}`);
  process.exit(1);
}

if (process.env.RELEASE_ORDER_SKIP_NETWORK === '1') {
  console.log(`release-order: local pins match ${driver.name}@${driver.version} and ${core.name}@${core.version} (network check skipped)`);
  process.exit(0);
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
for (const target of [driver, core, cli]) {
  const result = spawnSync(npm, ['view', target.name + '@' + target.version, 'version'], {
    encoding: 'utf8', shell: process.platform === 'win32'
  });
  if (result.status !== 0 || result.stdout.trim() !== target.version) {
    console.error('Cannot confirm ' + target.name + '@' + target.version + ' on npm. Release DevEco, then core and CLI, then DSH.');
    process.exit(1);
  }
  console.log('Verified npm version', target.name, target.version);
}
