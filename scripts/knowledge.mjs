import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export const knowledgeFiles = ['engineering.json','sops.json'];

export async function loadKnowledge() {
  const library = {};
  for (const name of knowledgeFiles) {
    const data = JSON.parse(await readFile(new URL('../knowledge/' + name, import.meta.url), 'utf8'));
    const key = name === 'engineering.json' ? 'entries' : 'sops';
    assert.equal(data.schemaVersion, 1, name);
    assert.ok(Array.isArray(data[key]) && data[key].length, name);
    const ids = data[key].map(item => item.id);
    assert.ok(ids.every(id => typeof id === 'string' && id.trim()), name);
    assert.equal(new Set(ids).size, ids.length, 'Duplicate IDs in ' + name);
    library[key] = data[key];
  }
  return library;
}
