import { lstat, realpath, stat, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, parse } from 'node:path';
import { setup } from 'dwguard-hmos-mcp/workspace';
export { selectWorkspace } from 'dwguard-hmos-mcp/workspace';

// The public desktop client may supply neither MCP roots nor custom process
// variables. Never fall back to cwd or a path supplied by a tool argument.
export async function directoryWorkspace(home=homedir()) {
  const folder=join(home,'.dwguard-hmos');
  const file=join(folder,'workspace.txt');
  try {
    const parent=await lstat(folder);
    if(!parent.isDirectory() || parent.isSymbolicLink()) throw Error(setup);
    const info=await lstat(file);
    if(!info.isFile() || info.size>8192 || info.isSymbolicLink()) throw Error(setup);
    const value=(await readFile(file,'utf8')).trim();
    if(!value || /[\r\n\0]/.test(value) || !isAbsolute(value) || /^(?:\\\\|\/\/)/.test(value)) throw Error(setup);
    const root=await realpath(value);
    if(root===await realpath(home) || root===parse(root).root || !(await stat(root)).isDirectory()) throw Error(setup);
    return root;
  } catch(e) {
    if(e.code==='ENOENT') return undefined;
    throw e;
  }
}
