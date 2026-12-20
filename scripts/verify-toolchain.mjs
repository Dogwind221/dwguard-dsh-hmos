// Exercise the actual tarballs in an offline installation outside the workspace.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const out = resolve('.scratch/toolchain');
await mkdir(out, {recursive:true});
const npm = (args,cwd) => execFileSync(process.execPath, [process.env.npm_execpath, ...args],
  {cwd, encoding:'utf8', env:{...process.env, npm_config_offline:'true'}});
const packages = ['deveco','core','cli','mcp-server'];
const files = packages.map(pkg => {
  const result = npm(['pack','--json','--ignore-scripts','--workspaces=false','--pack-destination',out], resolve('packages',pkg));
  return join(out,JSON.parse(result)[0].filename);
});
const dir = await mkdtemp(join(tmpdir(),'dwguard-packed-'));
try {
  await writeFile(join(dir,'package.json'),'{"private":true}');
  npm(['install','--ignore-scripts','--no-fund','--no-audit','--workspaces=false',...files.slice(0,3)],dir);
  await writeFile(join(dir,'check.mjs'), `
    import assert from 'node:assert/strict';
    import * as driver from 'dwguard-hmos-deveco';
    import * as core from 'dwguard-hmos-core';
    import { localLaunch } from 'dwguard-hmos-core/tools/deveco.js';
    import { parseCodeEvent } from 'dwguard-hmos-core/tools/code.js';
    import { parseFpsOutput } from 'dwguard-hmos-core/perf.js';
    assert.equal(driver.localLaunch, localLaunch);
    assert.equal(driver.parseCodeEvent, parseCodeEvent);
    assert.equal(driver.parseFpsOutput, parseFpsOutput);
    assert.equal(driver.planPipeline({shotPath:'capture.png'}).length,5);
    const host = {workspace:()=>process.cwd()};
    const factories=Object.entries(core).filter(([k]) => k.startsWith('create') && k.endsWith('Tool'));
    assert.equal(new Set(factories.map(([,f])=>f(core.resolveOptions({}),host).name)).size,17);
  `);
  execFileSync(process.execPath,['check.mjs'],{cwd:dir,stdio:'inherit'});
  const bin = join(dir,'node_modules/dwguard-hmos-cli/bin/cli.mjs');
  const help = execFileSync(process.execPath,[bin,'--help'],{cwd:dir,encoding:'utf8'});
  assert.ok(help.includes('doctor|review|checker|bridge|bench|quickstart'));
  console.log('Offline package check passed', ...files.slice(0,3));
  // Resolve the SDK and its transitive dependencies as an ordinary npm client would.
  // Include the local tarballs so unpublished workspace packages never need the registry.
  execFileSync(process.execPath, [process.env.npm_execpath, 'install', '--ignore-scripts',
    '--no-fund','--no-audit','--prefer-offline','--workspaces=false', ...files], {cwd:dir,stdio:'inherit'});
  execFileSync(process.execPath,['--test',resolve('packages/mcp-server/tests/stdio.test.mjs')],{
    cwd:dir, stdio:'inherit', env:{...process.env,DWG_MCP_TEST_ENTRY:join(dir,'node_modules/dwguard-hmos-mcp/bin/mcp.mjs')}
  });
  console.log('Installed MCP stdio package check passed', files[3]);
} finally {
  await rm(dir,{recursive:true,force:true,maxRetries:3});
}
