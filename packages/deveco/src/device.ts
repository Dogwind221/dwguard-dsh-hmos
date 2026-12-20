import type { FallbackStep } from './fallback.js';

export function hdcPrefix(device?: string): string[] {
  return device === undefined ? [] : ['-t', device];
}

export function hdcShellArgs(args: readonly string[], device?: string): string[] {
  return [...hdcPrefix(device), 'shell', ...args];
}

export function deviceArgs(device?: string): string[] {
  return device === undefined ? [] : ['--device', device];
}

export function screenshotArgs(path: string, device?: string): string[] {
  return ['ui', 'screenshot', '--path', path, ...deviceArgs(device)];
}

export function layoutArgs(device?: string): string[] {
  return ['ui', 'layout', '--format', 'json', '--mode', 'full', ...deviceArgs(device)];
}

/** Plan only. The caller owns authorization, leases, retries and evidence storage. */
export function planPipeline({module, device, applyFile, shotPath}: {
  module?: string; device?: string; applyFile?: string; shotPath: string;
}): Array<{name: FallbackStep; args: string[]}> {
  return [
    { name: 'sign', args: ['signature', 'generate'] },
    { name: 'build', args: ['build', ...(module === undefined ? [] : ['--modules', module])] },
    { name: 'run', args: ['run', ...(module === undefined ? [] : ['--module', module]),
      ...deviceArgs(device), ...(applyFile === undefined ? [] : ['--apply', applyFile])] },
    { name: 'screenshot', args: screenshotArgs(shotPath, device) },
    { name: 'layout', args: layoutArgs(device) }
  ];
}

export function extractJsonText(text: string): string | null {
  text = text.replace(/\x1b\[[0-9;]*m/g, '');
  const first = text.search(/[[{]/);
  if (first < 0) return null;
  const opener = text[first];
  const closer = opener === '[' ? ']' : '}';
  const last = text.lastIndexOf(closer);
  if (last <= first) return null;
  const candidate = text.slice(first, last + 1);
  try {
    JSON.parse(candidate);
    return candidate;
  } catch {
    return null;
  }
}
