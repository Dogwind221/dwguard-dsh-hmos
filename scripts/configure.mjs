// Produce a private local marketplace for clients without MCP roots. Never edit the distributed plugin.
import { realpath, stat, mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, parse } from 'node:path';
import { repo, plugin, market, runtimeFiles, runtimePath } from './plugin-files.mjs';
const root = process.argv[2];
if (!root || !isAbsolute(root)) throw Error('请传入鸿蒙工程的绝对路径。');
const dir = await realpath(root);
if (!(await stat(dir)).isDirectory() || parse(dir).root === dir) throw Error('需要一个工程目录。');
const dest = join(repo, '.scratch/local');
await mkdir(join(dest,'.agents/plugins'),{recursive:true});
for (const file of runtimeFiles) {
  const out = join(dest, plugin, file);
  await mkdir(dirname(out), {recursive:true});
  await copyFile(runtimePath(file), out);
}
const json = async p => JSON.parse(await readFile(p, 'utf8'));
const catalog = await json(join(repo,market));
catalog.name = 'dwguard-local';
catalog.interface.displayName = 'DwGuard · 本地工程';
const path = join(dest, plugin, 'mcp.json');
const config = await json(path);
config.mcpServers['dwguard-hmos'].args.push('--workspace', dir);
await writeFile(path, JSON.stringify(config, null, 2));
await writeFile(join(dest,market), JSON.stringify(catalog, null, 2));
console.log('已生成本地安装源，绑定到 ' + dir);
console.log('codex plugin marketplace add "' + dest + '"\ncodex plugin add dwguard-gpt-hmos@dwguard-local');
