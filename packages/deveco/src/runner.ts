import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

/** Result of one child-process run. */
export interface DevecoRun {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly durationMs: number;
}

export type DevecoRunner = (command: string, args: readonly string[], cwd: string) => Promise<DevecoRun>;

/** Background job hooks (injectable so tests do not spawn real processes). */
export interface BackgroundDeps {
  start?: (command: string, args: readonly string[], cwd: string, logFile: string) => Promise<number> | number;
  stop?: (pid: number) => Promise<boolean> | boolean;
  alive?: (pid: number) => boolean;
}

export function pidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export async function defaultStart(
  command: string,
  args: readonly string[],
  cwd: string,
  logFile: string
): Promise<number> {
  const { openSync, closeSync } = await import('node:fs');
  const run = localLaunch(command, args);
  const out = openSync(logFile, 'a', 0o600);
  try {
    const child = spawn(run.command, run.args, {
      cwd, shell: run.shell, windowsHide: true, detached: true, stdio: ['ignore', out, out]
    });
    await new Promise<void>((ready, reject) => {
      child.once('error', reject);
      child.once('spawn', ready);
    });
    child.unref();
    return child.pid ?? -1;
  } finally { closeSync(out); }
}

/** Bypass npm cmd shims when their Node entry exists. Keep argv intact for paths with spaces. */
export function localLaunch(command: string, args: readonly string[]): { command: string; args: string[]; shell: boolean } {
  assertSafeCommand(command);
  if (isAbsolute(command)) {
    const name = basename(command).toLowerCase();
    const script = name === 'devecocli.cmd' ? 'deveco-cli/cli.js'
      : name === 'deveco.cmd' ? 'deveco-code/bin/deveco' : undefined;
    const entry = script ? join(dirname(command), 'node_modules', '@deveco', script) : command;
    if ((script || /\.[cm]?js$/i.test(command)) && existsSync(entry)) {
      return { command: process.execPath, args: [entry, ...args], shell: false };
    }
  }
  if (process.platform !== 'win32' || /\.exe$/i.test(command) || command === 'hdc') {
    return { command, args: [...args], shell: false };
  }
  return { command, args: args.map(quoteShellArg), shell: true };
}

/** Quote an argument for `cmd.exe`; reject shell metacharacters first. */
export function quoteShellArg(value: string): string {
  if (/[\r\n&|<>^%!`]/u.test(value)) {
    throw new Error(`参数包含 shell 元字符，拒绝执行：${value}`);
  }
  if (!/[\s"]/u.test(value)) return value;
  return `"${value.replace(/(["\\])/g, '\\$1')}"`;
}

function assertSafeCommand(command: string): void {
  if (process.platform === 'win32' && /[\r\n&|<>^%!`]/u.test(command)) {
    throw new Error(`命令路径包含 shell 元字符，拒绝执行：${command}`);
  }
}

export function defaultStop(pid: number): boolean {
  if (!pidAlive(pid)) return true;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGTERM');
    }
    return true;
  } catch {
    return false;
  }
}

const DEFAULT_TIMEOUT_MS = 180_000;
/** Keep a runaway CLI from exhausting the host's memory. */
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;

async function killTree(pid: number): Promise<void> {
  if (!Number.isInteger(pid) || pid <= 0) return;
  if (process.platform === 'win32') {
    await new Promise<void>((resolve) => {
      const killer = spawn('taskkill', ['/PID', String(pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore'
      });
      killer.on('close', () => resolve());
      killer.on('error', () => resolve());
    });
    return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      /* already gone */
    }
  }
}

/**
 * Default runner: spawn `devecocli`, capture output, enforce a timeout.
 * @param command - resolved binary.
 * @param args - fixed subcommand arguments.
 * @param cwd - project root.
 */
export function spawnRunner(command: string, args: readonly string[], cwd: string): Promise<DevecoRun> {
  return new Promise((resolvePromise, reject) => {
    const started = Date.now();
    const run = localLaunch(command, args);
    const child = spawn(run.command, run.args, {
      cwd,
      shell: run.shell,
      windowsHide: true,
      detached: process.platform !== 'win32',
      env: process.env
    });
    let stdout = '';
    let stderr = '';
    let outputBytes = 0;
    let settled = false;
    const finish = (work: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      work();
    };
    const abort = (reason: string): void => {
      if (settled) return;
      const pid = child.pid;
      if (pid !== undefined) void killTree(pid);
      finish(() => reject(new Error(reason)));
    };
    const timer = setTimeout(() => {
      abort(`devecocli 超时（${DEFAULT_TIMEOUT_MS / 1000}s）`);
    }, DEFAULT_TIMEOUT_MS);
    child.stdout?.on('data', (chunk: Buffer) => {
      outputBytes += chunk.length;
      if (outputBytes > MAX_OUTPUT_BYTES) {
        abort(`devecocli 输出超过上限（${MAX_OUTPUT_BYTES} B）`);
        return;
      }
      stdout += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      outputBytes += chunk.length;
      if (outputBytes > MAX_OUTPUT_BYTES) {
        abort(`devecocli 输出超过上限（${MAX_OUTPUT_BYTES} B）`);
        return;
      }
      stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => {
      finish(() => reject(error));
    });
    child.on('close', (code) => {
      finish(() =>
        resolvePromise({ code: code ?? -1, stdout, stderr, durationMs: Date.now() - started })
      );
    });
  });
}

/** Resolve `devecocli`: configured path, npm global bins, then PATH. */
export function resolveBinary(configured: string): string {
  if (configured.length > 0) return resolve(configured);
  const candidates: string[] = [];
  if (process.env['LOCALAPPDATA'] !== undefined) {
    candidates.push(join(process.env['LOCALAPPDATA'], 'Programs', 'nodejs', 'devecocli.cmd'));
  }
  if (process.env['APPDATA'] !== undefined) {
    candidates.push(join(process.env['APPDATA'], 'npm', 'devecocli.cmd'));
  }
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return 'devecocli';
}
