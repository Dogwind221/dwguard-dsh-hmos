import { lstat, realpath, stat, readdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const setup = '需要唯一的本地工程目录。请在客户端打开单个工程，或用 --workspace 指定绝对路径。';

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

export async function selectWorkspace(server, pinned, fallback) {
  let dir = pinned;
  if (!dir && server.getClientCapabilities()?.roots) {
    const { roots } = await server.listRoots({}, { timeout: 5000 });
    if (roots.length>1 || (roots.length===1 && !roots[0].uri.startsWith('file:'))) throw Error(setup);
    if (roots.length === 1 && roots[0].uri.startsWith('file:')) dir = fileURLToPath(roots[0].uri);
  }
  if (!dir && fallback) dir=await fallback();
  if (!dir || !isAbsolute(dir)) throw new Error(setup);
  const workspace = await realpath(dir);
  if (parse(workspace).root === workspace || !(await stat(workspace)).isDirectory()) throw new Error(setup);
  return workspace;
}

// Do not follow linked protocol directories, including an existing Windows junction.
export async function checkShared(root) {
  const dir = join(root, '.shared');
  let info;
  try { info = await lstat(dir); } catch (err) {
    if (err.code === 'ENOENT') return;
    throw err;
  }
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('.shared 必须是本工程内的普通目录。');
  const pending = [dir];
  while (pending.length) {
    const path = pending.pop();
    for (const item of await readdir(path, { withFileTypes: true })) {
      if (item.isSymbolicLink()) throw new Error('.shared 包含链接，已停止访问。');
      if (item.isDirectory()) pending.push(join(path, item.name));
    }
  }
}

async function localPath(root, path) {
  if (!path) return;
  let dest = resolve(root, path.trim());
  const inside = (file) => {
    const r = relative(root, file);
    if (r === '..' || r.startsWith('..' + sep) || isAbsolute(r)) throw new Error('本地路径必须位于工作区内。');
  };
  inside(dest);
  // New files may not exist yet. Validate the closest existing parent as well.
  while (dest !== root) {
    try { await lstat(dest); break; } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      dest = dirname(dest);
    }
  }
  inside(await realpath(dest));
}

export async function checkInputs(root, name, args) {
  if (name === 'dwguard_scan') return localPath(root, args.path);
  if (name === 'dwguard_code') {
    await localPath(root, args.dir);
    if (args.id && !/^code-\d+$/.test(args.id.trim())) throw Error('任务 ID 应为 code-<编号>。');
    for (const value of [args.model, args.agent]) {
      if (value && /^-/.test(value.trim())) throw Error('模型或代理名不能是命令行选项。');
    }
  }
  if (name !== 'dwguard_deveco') return;
  for (const path of [args.path, args.hap, args.file]) await localPath(root, path);
  if (args.action === 'file') {
    const op = args.op?.trim() || 'send';
    if (op === 'send' || op === 'recv') await localPath(root, op === 'send' ? args.src : args.dst);
  }
  if (args.action === 'scenario' && args.scenario && !/^[\[{]/.test(args.scenario.trim())) {
    await localPath(root, args.scenario);
  }
}
