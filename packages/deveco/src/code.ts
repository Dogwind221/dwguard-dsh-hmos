import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { closeSync, existsSync, fstatSync, openSync, readSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pidAlive } from './runner.js';

/** The slice of a child process this tool observes (injectable in tests). */
export interface CodeChild {
  readonly pid?: number | undefined;
  readonly stdout?: { on(event: 'data', listener: (chunk: Buffer | string) => void): unknown } | null | undefined;
  readonly stderr?: { on(event: 'data', listener: (chunk: Buffer | string) => void): unknown } | null | undefined;
  on(event: 'close', listener: (code: number | null) => void): unknown;
  on(event: 'error', listener: (error: Error) => void): unknown;
}

/** A cancellable timer (injectable so a test never waits a real minute). */
export interface CodeTimer {
  cancel(): void;
}

/** Test seam for process and time control. */
export interface CodeDeps {
  readonly spawn?: (
    command: string,
    args: readonly string[],
    options: { cwd: string; shell: boolean; windowsHide: boolean; env: NodeJS.ProcessEnv }
  ) => CodeChild;
  readonly kill?: (pid: number) => void;
  readonly alive?: (pid: number) => boolean;
  readonly timer?: (ms: number, callback: () => void) => CodeTimer;
}

/** One parsed JSON line from `deveco run --format json`. */
export interface CodeEvent {
  readonly sessionID?: string;
  readonly text?: string;
  readonly error?: string;
}

export function killTree(pid: number): void {
  if (!pidAlive(pid)) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } else {
      process.kill(pid, 'SIGTERM');
    }
  } catch {
    /* already gone */
  }
}

export function defaultTimer(ms: number, callback: () => void): CodeTimer {
  const timer = setTimeout(callback, ms);
  timer.unref?.();
  return { cancel: () => clearTimeout(timer) };
}

/**
 * Poll a growing file and re-emit appended bytes as `data`.
 *
 * Needed because the DevEco Code CLI is a bun binary that writes nothing when
 * its stdout is a pipe: with `stdio: 'pipe'` the child stays alive but emits
 * zero bytes (verified on Windows, deveco 0.2.5). Pointing stdout/stderr at
 * file descriptors works, so the executor captures the child into temp files
 * and tails them here. `tools/deveco.ts` already uses the same file-descriptor
 * trick.
 */
export function createFileTail(
  filePath: string,
  intervalMs = 80
): { readonly stream: EventEmitter; stop(): void } {
  const stream = new EventEmitter();
  let offset = 0;
  const drain = (): void => {
    let fd: number;
    try {
      fd = openSync(filePath, 'r');
    } catch {
      return;
    }
    try {
      const size = fstatSync(fd).size;
      if (size <= offset) return;
      const buffer = Buffer.allocUnsafe(size - offset);
      const read = readSync(fd, buffer, 0, buffer.length, offset);
      if (read <= 0) return;
      offset += read;
      stream.emit('data', buffer.subarray(0, read));
    } finally {
      closeSync(fd);
    }
  };
  const timer = setInterval(drain, intervalMs);
  timer.unref?.();
  return {
    stream,
    stop(): void {
      clearInterval(timer);
      drain();
    }
  };
}

interface CaptureFile {
  readonly fd: number;
  readonly path: string;
}

/**
 * Create one owner-only capture file for a child stream.
 *
 * DevEco output may contain prompts and source, so the file is created `0o600`
 * instead of inheriting the umask. The append mode matters: the child owns a
 * duplicate of the descriptor and may write before the tail reads it.
 */
function createCaptureFile(kind: 'out' | 'err'): CaptureFile {
  const path = join(
    tmpdir(),
    `dwguard-code-${kind}-${String(process.pid)}-${String(Date.now())}-${String(Math.random()).slice(2, 8)}.log`
  );
  return { fd: openSync(path, 'a', 0o600), path };
}

/** Remove a capture file without masking the original failure. */
function removeQuietly(path: string): void {
  try {
    unlinkSync(path);
  } catch {
    /* best effort */
  }
}

/**
 * Spawn the DevEco Code CLI with its output captured into temporary files.
 *
 * stdout and stderr stay separate: the executor parses stdout as NDJSON and
 * forwards stderr to the job log as `# stderr:`. Both tails are stopped and
 * both files removed on `close` and on `error`, so a failed spawn cannot leak
 * a capture file or a timer.
 */
export function defaultSpawn(
  command: string,
  args: readonly string[],
  options: { cwd: string; shell: boolean; windowsHide: boolean; env: NodeJS.ProcessEnv }
): CodeChild {
  const stdoutCapture = createCaptureFile('out');
  let stderrCapture: CaptureFile | undefined;
  let child: ReturnType<typeof spawn>;
  try {
    stderrCapture = createCaptureFile('err');
    child = spawn(command, [...args], {
      cwd: options.cwd,
      shell: options.shell,
      windowsHide: options.windowsHide,
      env: options.env,
      stdio: ['ignore', stdoutCapture.fd, stderrCapture.fd]
    });
  } catch (error) {
    removeQuietly(stdoutCapture.path);
    if (stderrCapture !== undefined) removeQuietly(stderrCapture.path);
    throw error;
  } finally {
    closeSync(stdoutCapture.fd);
    if (stderrCapture !== undefined) closeSync(stderrCapture.fd);
  }
  if (stderrCapture === undefined) throw new Error('capture file setup failed');
  const stdoutTail = createFileTail(stdoutCapture.path);
  const stderrTail = createFileTail(stderrCapture.path);
  const events = new EventEmitter();
  const facade = events as EventEmitter & { pid?: number; stdout?: unknown; stderr?: unknown };
  facade.pid = child.pid;
  facade.stdout = stdoutTail.stream;
  facade.stderr = stderrTail.stream;
  let cleaned = false;
  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    stdoutTail.stop();
    stderrTail.stop();
    removeQuietly(stdoutCapture.path);
    removeQuietly(stderrCapture.path);
  };
  child.on('close', (code) => {
    cleanup();
    events.emit('close', code);
  });
  child.on('error', (error) => {
    cleanup();
    events.emit('error', error);
  });
  return facade as unknown as CodeChild;
}

/**
 * Resolve the `deveco` binary: explicit path first, then npm-global shims, then
 * the bare name for PATH resolution by the shell.
 */
export function resolveCodeBinary(configured: string): string {
  if (configured.length > 0) return resolve(configured);
  const candidates: string[] = [];
  const { APPDATA, LOCALAPPDATA } = process.env;
  if (typeof APPDATA === 'string' && APPDATA.length > 0) candidates.push(join(APPDATA, 'npm', 'deveco.cmd'));
  if (typeof LOCALAPPDATA === 'string' && LOCALAPPDATA.length > 0) {
    candidates.push(join(LOCALAPPDATA, 'Programs', 'nodejs', 'deveco.cmd'));
  }
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return 'deveco';
}

/** Build the `deveco run` argv; the prompt goes last so long briefs stay a file reference. */
export function buildCodeArgs(input: {
  readonly dir: string;
  readonly prompt: string;
  readonly model?: string | undefined;
  readonly agent?: string | undefined;
  readonly auto: boolean;
}): string[] {
  const args = ['run', '--dir', input.dir, '--format', 'json'];
  if (input.auto) args.push('--auto');
  if (input.model !== undefined && input.model.length > 0) args.push('--model', input.model);
  if (input.agent !== undefined && input.agent.length > 0) args.push('--agent', input.agent);
  args.push(input.prompt);
  return args;
}

/** Parse one JSON event line; unparseable or unrelated lines are ignored. */
export function parseCodeEvent(line: string): CodeEvent | undefined {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const event: { sessionID?: string; text?: string; error?: string } = {};
  if (typeof record['sessionID'] === 'string') event.sessionID = record['sessionID'];
  const part = record['part'];
  if (typeof part === 'object' && part !== null && !Array.isArray(part)) {
    const partRecord = part as Record<string, unknown>;
    if (partRecord['type'] === 'text' && typeof partRecord['text'] === 'string') event.text = partRecord['text'];
    if (partRecord['type'] === 'error' && typeof partRecord['message'] === 'string') {
      event.error = partRecord['message'];
    }
  }
  return event;
}
