import { mkdir, copyFile } from 'node:fs/promises';
import { knowledgeFiles, loadKnowledge } from './knowledge.mjs';

const targets = new Map([['core','packages/core'],['dsh','plugins/dwguard-dsh-hmos']]);
const target = targets.get(process.argv[2]);
if (!target) throw Error('Expected core or dsh');
await loadKnowledge();
const dest = new URL('../' + target + '/knowledge/',import.meta.url);
await mkdir(dest,{recursive:true});
for (const name of knowledgeFiles) {
  await copyFile(new URL('../knowledge/' + name,import.meta.url),new URL(name,dest));
}
