// The bundled skills must be registrable: `dsh-skill` loads a body lazily and
// rejects the skill with `loaded skill "<name>" source must be a string` when
// `source` is missing, which surfaces only on the first `skill` tool call.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { loadSkills } from '../lib/skills.js';

test('every bundled skill carries a non-empty string source', () => {
  const skills = loadSkills();
  assert.ok(skills.length > 0, 'expected at least one bundled skill');
  for (const skill of skills) {
    assert.equal(typeof skill.source, 'string', `${skill.name}: source must be a string`);
    assert.ok(skill.source.length > 0, `${skill.name}: source must not be empty`);
  }
});

test('bundled skills have unique names and a non-empty body', () => {
  const names = new Set();
  for (const skill of loadSkills()) {
    assert.ok(!names.has(skill.name), `duplicate skill name ${skill.name}`);
    names.add(skill.name);
    assert.ok(skill.description.trim().length > 0, `${skill.name}: description must not be empty`);
    assert.ok(skill.content.trim().length > 0, `${skill.name}: body must not be empty`);
  }
});
