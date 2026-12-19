import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  realpathSync, rmSync, statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

function git(cwd: string, ...args: string[]): string {
  // A caller's Git hook may export GIT_INDEX_FILE or GIT_DIR. Never let it
  // redirect operations on the disposable copy back to the original index.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  return execFileSync('git', args, {
    env,
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024,
  });
}

// Use Git's view of the working files, including uncommitted and untracked
// sources. No .git history, ignored credentials or linked dependency trees.
function files(root: string): string[] {
  return [...new Set(git(root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard')
    .split('\0').filter(Boolean))].sort();
}

function regular(root: string, name: string) {
  const path = join(root, name);
  if (!existsSync(path)) return false; // deleted tracked file
  if (!lstatSync(path).isFile() || relative(realpathSync(root), realpathSync(path)) !== name)
    throw new Error('Expected regular project files.');
  return true;
}

export function fingerprint(root: string, names = files(root)): string {
  const hash = createHash('sha256');
  for (const name of names) {
    if (!regular(root, name)) {
      hash.update(JSON.stringify([name, 'absent']));
      continue;
    }
    const path = join(root, name);
    const content = createHash('sha256').update(readFileSync(path)).digest('hex');
    hash.update(JSON.stringify([name, statSync(path).mode, content]));
  }
  return hash.digest('hex');
}

export function protectedDigest(root: string, names: string[]) {
  if (!names.every(n => regular(root, n))) throw new Error('Missing protected file.');
  return fingerprint(root, names);
}

// A new Git index tracks the starting files even when the assistant changes
// .gitignore. Nothing here modifies the caller's index or branches.
export function scratch(root: string) {
  const dir = mkdtempSync(join(tmpdir(), 'agenteval-attempt-'));
  try {
    for (const name of files(root)) {
      if (!regular(root, name)) continue;
      const path = join(dir, name);
      mkdirSync(dirname(path), { recursive: true });
      copyFileSync(join(root, name), path);
    }
    git(dir, 'init', '-q');
    git(dir, 'add', '-f', '--', '.');
    return dir;
  } catch {
    rmSync(dir, { recursive: true, force: true });
    throw new Error('Cannot copy this Git project. Use regular files without symlinks or submodules.');
  }
}

// Badge exports identify the exact clean Git revision tested. Reject external
// policies and checkouts where Git is configured to hide tracked file edits.
export function cleanRevision(root: string, policy: string): string {
  try {
    const name = relative(realpathSync(root), realpathSync(policy));
    const revision = git(root, 'rev-parse', '--verify', 'HEAD').trim();
    if (/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(revision)
        && git(root, 'rev-parse', '--show-prefix').trim() === ''
        && lstatSync(policy).isFile() && regular(root, name)
        && git(root, '--literal-pathspecs', 'ls-files', '-z', '--', name) === name + '\0'
        && !git(root, 'ls-files', '-v', '-z').split('\0').some(s => s && !s.startsWith('H '))
        && !git(root, 'status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none')) {
      return revision;
    }
  } catch { /* Report a single actionable error without printing Git output. */ }
  throw new Error('Badge export requires a clean Git root with a committed policy and no hidden tracked changes.');
}
