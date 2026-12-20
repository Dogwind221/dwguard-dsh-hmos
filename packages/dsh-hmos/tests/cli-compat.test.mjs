import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as cli from 'dwguard-hmos-cli';
import * as legacy from '../bin/dwguard.mjs';

test('legacy DSH bin delegates all six commands to the standalone CLI',()=>{
  for (const key of ['doctor','review','checker','bridge','benchmark','quickstart']) {
    assert.equal(typeof cli[key],'function');
    assert.equal(legacy[key],cli[key]);
  }
  const help = execFileSync(process.execPath,['bin/dwguard.mjs','--help'],{encoding:'utf8'});
  assert.ok(help.includes('doctor|review|checker|bridge|bench|quickstart'));
});
