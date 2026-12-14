// Cross-adapter protocol fixtures: the same scenario runs against the DSH
// adapter and the GPT/MCP adapter. See docs in the migration design.
import { test } from 'node:test';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dshDriver, gptDriver, runFixture } from '../src/run.mjs';

const fixturesDir = fileURLToPath(new URL('../fixtures/', import.meta.url));
const files = (await readdir(fixturesDir)).filter((file) => file.endsWith('.json')).sort();

for (const file of files) {
  const fixture = JSON.parse(await readFile(join(fixturesDir, file), 'utf8'));
  test(`${fixture.name} · DSH`, async () => {
    await runFixture(await dshDriver(), fixture);
  });
  test(`${fixture.name} · GPT`, async () => {
    await runFixture(await gptDriver(), fixture);
  });
}
