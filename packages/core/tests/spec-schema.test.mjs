// The spec tool rejects a task-pack schemaVersion it does not implement.
// The MCP adapter rejects the same input at its JSON-schema boundary; this
// keeps the DSH adapter's permissive argument handling in line.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createSpecTool } from '../lib/tools/spec.js';
import { resolveOptions } from '../lib/config.js';

test('spec rejects an unsupported schemaVersion before writing', async () => {
  const tool = createSpecTool(resolveOptions({}), { workspace: () => 'C:/dwguard-test-workspace' });
  await assert.rejects(
    () => tool.execute({ action: 'write', schemaVersion: 2 }, { signal: new AbortController().signal }),
    /schemaVersion/
  );
});
