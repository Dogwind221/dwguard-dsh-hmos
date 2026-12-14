// Real verdict matrix for the host-gate/market declarations. The previous
// test only checked the string literally; ^0.0.1 passed it even though market
// compatibility is decided by semver with prereleases included.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import semver from 'semver';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const hostPeers = new Set(['@deepseek-ai/dsh-tools']);

function marketCompatible(host, manifest = pkg) {
  const engine = manifest.engines?.dsh;
  if (typeof engine !== 'string') return false;
  if (!semver.satisfies(host, engine, { includePrerelease: true })) return false;
  for (const [name, range] of Object.entries(manifest.peerDependencies ?? {})) {
    if (!hostPeers.has(name) || !name.startsWith('@deepseek-ai/dsh')) continue;
    if (!semver.satisfies(host, range, { includePrerelease: true })) return false;
  }
  return true;
}

test('1.0.10 manifest accepts the DSH 0.3 line and rejects the old and next lines', () => {
  assert.equal(marketCompatible('0.3.0-rc.2'), true);
  assert.equal(marketCompatible('0.3.0'), true);
  assert.equal(marketCompatible('0.3.1'), true);
  assert.equal(marketCompatible('0.3.0-rc.1'), false);
  assert.equal(marketCompatible('0.2.2-rc.1'), false);
  assert.equal(marketCompatible('0.4.0'), false);
});

test('the DSH 0.3 peer and dev declarations are aligned', () => {
  assert.equal(pkg.engines.dsh, '^0.3.0-rc.2');
  assert.match(pkg.peerDependencies['@deepseek-ai/cordis'], /~4\.2\.0/);
  assert.match(pkg.peerDependencies['@deepseek-ai/schemastery'], /~3\.20\.0/);
  assert.equal(pkg.peerDependencies['@deepseek-ai/dsh-tools'], '^0.3.0-rc.2');
  assert.equal(pkg.devDependencies['@deepseek-ai/dsh-tools'], '0.3.0-rc.2');
});
