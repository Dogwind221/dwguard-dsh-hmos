// Cross-adapter protocol fixtures: the same scenario runs against the DSH
// adapter and the GPT/MCP adapter.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dshDriver, gptDriver, runCrossRead, runFixture } from '../src/run.mjs';

const fixturesDir = fileURLToPath(new URL('../fixtures/', import.meta.url));
const files = (await readdir(fixturesDir)).filter((file) => file.endsWith('.json')).sort();
const fixtures = await Promise.all(files.map(async (file) => JSON.parse(await readFile(join(fixturesDir, file), 'utf8'))));

for (const fixture of fixtures) {
  for (const [adapter, makeDriver] of [['DSH', dshDriver], ['GPT', gptDriver]]) {
    test(`${fixture.name} · ${adapter}`, async (t) => {
      const driver = await makeDriver();
      if (fixture.requires) {
        const missing = fixture.requires.filter((tool) => !driver.capabilities.tools.includes(tool));
        if (missing.length > 0) return t.skip(`missing capability: ${missing.join(', ')}`);
      }
      if (fixture.requiresLocal === true && driver.capabilities.localOnly !== true) {
        return t.skip('fixture needs a local device / DevEco environment');
      }
      const result = await runFixture(driver, fixture);
      if (result.skipped) t.skip(result.reason);
    });
  }
}

const pack = fixtures.find((fixture) => fixture.name === 'spec/valid-minimal').calls[0].args;
test('cross adapter · DSH writes, GPT reads', async () => {
  await runCrossRead(await dshDriver(), await gptDriver(), pack, 'DSH→GPT');
});
test('cross adapter · GPT writes, DSH reads', async () => {
  await runCrossRead(await gptDriver(), await dshDriver(), pack, 'GPT→DSH');
});
test('capability manifests are explicit', async () => {
  for (const driver of [await dshDriver(), await gptDriver()]) {
    assert.equal(driver.capabilities.board, true);
    assert.ok(driver.capabilities.tools.includes('dwguard_spec'));
    assert.ok(driver.capabilities.tools.includes('dwguard_board'));
    assert.equal(typeof driver.capabilities.localOnly, 'boolean');
  }
});
