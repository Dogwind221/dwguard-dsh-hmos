#!/usr/bin/env node
/**
 * Release-order gate: the DSH adapter pins an exact @dwguard/hmos-core version
 * and may only be released after that core version is on the registry.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const readJson = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));

const core = readJson('packages/core/package.json');
const dsh = readJson('packages/dsh-hmos/package.json');
const gpt = readJson('packages/gpt-hmos/package.json');
const pin = dsh.dependencies?.['@dwguard/hmos-core'];

if (pin !== core.version) {
  console.error(`release-order: packages/dsh-hmos must pin @dwguard/hmos-core exactly; pin=${pin} core=${core.version}`);
  process.exit(1);
}
const gptPin = gpt.dependencies?.['@dwguard/hmos-core'];
if (gptPin !== core.version) {
  console.error(`release-order: packages/gpt-hmos must pin @dwguard/hmos-core exactly; pin=${gptPin} core=${core.version}`);
  process.exit(1);
}

if (process.env.RELEASE_ORDER_SKIP_NETWORK === '1') {
  console.log(`release-order: local pins match ${core.name}@${core.version} (network check skipped)`);
  process.exit(0);
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const result = spawnSync(npm, ['view', `${core.name}@${core.version}`, 'version'], {
  encoding: 'utf8',
  shell: process.platform === 'win32'
});
if (result.status !== 0 || result.stdout.trim() !== core.version) {
  console.error(`release-order: ${core.name}@${core.version} is not published yet; publish core before the DSH adapter.`);
  if (result.stderr) console.error(result.stderr.trim());
  process.exit(1);
}
console.log(`release-order: ${core.name}@${core.version} is published; DSH pin matches; safe to release the adapter.`);
