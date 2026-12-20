/**
 * Tiny cross-process file lock (0.8.5).
 *
 * `writeTextAtomic` prevents half-written files but not lost read-modify-write
 * updates. This lock is used around state/CAS and index reservation; it is not a
 * general distributed lock and is scoped to one `.shared/` directory.
 *
 * @module dwguard-hmos-core/lockfile
 */

import { open, stat, unlink, type FileHandle } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { ensureDir } from './util/fs.js';

export class LockTimeoutError extends Error {}

// Only one caller per file in this process needs to poll the filesystem.
// Other hosts still synchronize through the original exclusive lock.
const tails = new Map<string, Promise<void>>();

/**
 * Run `fn` while holding an exclusive `wx` lock file.
 * @param file - lock file path.
 * @param fn - critical section.
 * @param timeoutMs - explicit end-to-end wait limit. By default allow up to 30 s
 * for the local queue and retain the 5 s cross-process acquisition limit.
 * @param staleMs - a lock older than this is reclaimed.
 */
export async function withFileLock<T>(
  file: string,
  fn: () => Promise<T>,
  timeoutMs?: number,
  staleMs = 30_000
): Promise<T> {
  const key = resolve(file);
  const prior = tails.get(key);
  let release!: () => void;
  const turn = new Promise<void>((done) => { release = done; });
  const tail = prior ? prior.then(() => turn) : turn;
  tails.set(key, tail);
  const queuedAt = Date.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    if (prior) {
      await Promise.race([prior, new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new LockTimeoutError(`等待锁超时：${file}`)), timeoutMs ?? 30_000);
      })]);
      clearTimeout(timer);
    }
    const remaining = timeoutMs === undefined ? 5_000 : Math.max(0, timeoutMs - (Date.now() - queuedAt));
    return await withDiskLock(file, fn, remaining, staleMs);
  } finally {
    clearTimeout(timer);
    release();
    void tail.then(() => { if (tails.get(key) === tail) tails.delete(key); });
  }
}

async function withDiskLock<T>(file: string, fn: () => Promise<T>, timeoutMs: number, staleMs: number): Promise<T> {
  await ensureDir(dirname(file));
  const started = Date.now();
  for (;;) {
    let handle: FileHandle | undefined;
    try {
      handle = await open(file, 'wx');
      await handle.writeFile(`${process.pid}\n`, 'utf8');
      await handle.close();
      break;
    } catch (error) {
      if (handle !== undefined) await handle.close().catch(() => undefined);
      const code = (error as NodeJS.ErrnoException).code;
      // Windows can return EPERM/EACCES for a transient lock file race
      // (antivirus/indexer). Treat those as contention and retry instead of
      // failing the whole command.
      if (code !== 'EEXIST' && code !== 'EPERM' && code !== 'EACCES') throw error;
      const info = await stat(file).catch(() => null);
      if (info !== null && Date.now() - info.mtimeMs > staleMs) {
        await unlink(file).catch(() => undefined);
        continue;
      }
      if (Date.now() - started >= timeoutMs) {
        throw new LockTimeoutError(`等待锁超时：${file}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
  try {
    return await fn();
  } finally {
    await unlink(file).catch(() => undefined);
  }
}
