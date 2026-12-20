import { spawn } from 'node:child_process';
import type { ProcessResult } from './checks.js';

// Drain both pipes, but never forward subprocess output to the terminal or CI.
// Provider events are consumed line by line. Buffer only verifier reports.
export function execute(argv: string[], cwd: string, timeoutMs: number, runId: string,
  line?: (value: string) => void, input?: string, extraEnv?: Record<string, string>): Promise<ProcessResult> {
  return new Promise(resolve => {
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) =>
      !['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR'].includes(k)));
    const child = spawn(argv[0]!, argv.slice(1), {
      cwd, env: { ...env, ...extraEnv, AGENTEVAL_RUN_ID: runId },
      stdio: ['pipe', 'pipe', 'ignore'], detached: process.platform !== 'win32',
    });
    let buffer = '';
    let problem: ProcessResult['problem'];
    function stop(reason: ProcessResult['problem']) {
      if (problem) return;
      problem = reason;
      try {
        if (child.pid && process.platform !== 'win32') process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch { /* already exited */ }
    }
    const interrupt = () => stop('interrupted');
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', interrupt);
    const timer = setTimeout(() => stop('timeout'), timeoutMs);
    child.stdin.on('error', () => { /* may exit without reading stdin */ });
    child.stdin.end(input);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      if (problem) return;
      buffer += chunk;
      if (buffer.length > 16 * 1024 * 1024) return stop('output-limit');
      if (line) {
        const parts = buffer.split('\n');
        buffer = parts.pop()!;
        for (const part of parts) if (part.trim()) line(part);
      }
    });
    child.once('error', () => { problem = 'unavailable'; });
    child.once('close', (code, signal) => {
      if (!problem && (signal === 'SIGINT' || signal === 'SIGTERM' || code === 130))
        problem = 'interrupted';
      clearTimeout(timer);
      process.off('SIGINT', interrupt);
      process.off('SIGTERM', interrupt);
      if (line && buffer.trim() && !problem) line(buffer);
      resolve({ code, problem, stdout: line ? '' : buffer });
    });
  });
}
