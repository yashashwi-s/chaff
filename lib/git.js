'use strict';

const { execFileSync } = require('node:child_process');

function runGit(args, cwd) {
  try {
    return execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: 1024 * 1024 * 64,
    });
  } catch (err) {
    if (err.stdout) return err.stdout;
    return '';
  }
}

function isGitRepo(cwd) {
  try {
    execFileSync('git', ['rev-parse', '--is-inside-work-tree'], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Parse a unified diff (generated with --unified=0) into per-file added lines.
 * Because context is 0, every non-header line in a hunk is either purely
 * added ('+') or purely removed ('-'), which keeps this parser simple and
 * dependency-free.
 *
 * Returns: [{ path, addedLines: [{ lineNo, text }] }]
 */
function parseUnifiedDiff(diffText) {
  const files = [];
  let current = null;
  let newLineNo = 0;

  const lines = diffText.split('\n');
  for (const line of lines) {
    if (line.startsWith('diff --git ')) {
      current = { path: null, addedLines: [] };
      files.push(current);
      continue;
    }
    if (line.startsWith('+++ ')) {
      if (!current) continue;
      const raw = line.slice(4).trim();
      current.path = raw === '/dev/null' ? null : raw.replace(/^b\//, '');
      continue;
    }
    if (line.startsWith('@@ ')) {
      const match = /@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      newLineNo = match ? parseInt(match[1], 10) : 0;
      continue;
    }
    if (!current || current.path === null) continue;
    if (line.startsWith('+++') || line.startsWith('---')) continue;

    if (line.startsWith('+')) {
      current.addedLines.push({ lineNo: newLineNo, text: line.slice(1) });
      newLineNo += 1;
    }
    // removed lines ('-') don't consume a new-file line number, and
    // with --unified=0 there are no bare context lines to worry about.
  }

  return files.filter((f) => f.path !== null);
}

function parseNumstat(numstatText) {
  const rows = [];
  for (const line of numstatText.split('\n')) {
    if (!line.trim()) continue;
    const [added, deleted, path] = line.split('\t');
    rows.push({
      added: added === '-' ? 0 : parseInt(added, 10),
      deleted: deleted === '-' ? 0 : parseInt(deleted, 10),
      path,
    });
  }
  return rows;
}

// Git's well-known empty-tree object — exists in every repo, no lookup
// needed. Diffing against it makes the *entire* tracked codebase show up
// as "added" lines, which is exactly what running the checks against a
// whole existing project (not just today's changes) needs.
const EMPTY_TREE_SHA = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

function getStagedChanges(cwd, { all = false, full = false } = {}) {
  if (!isGitRepo(cwd)) {
    throw new Error('not a git repository (or any parent up to mount point)');
  }

  const base = full ? EMPTY_TREE_SHA : all ? 'HEAD' : null;
  const diffArgs = base
    ? ['diff', base, '--no-color', '--unified=0']
    : ['diff', '--cached', '--no-color', '--unified=0'];
  const numstatArgs = base ? ['diff', base, '--numstat'] : ['diff', '--cached', '--numstat'];

  const diffText = runGit(diffArgs, cwd);
  const numstatText = runGit(numstatArgs, cwd);

  return {
    files: parseUnifiedDiff(diffText),
    numstat: parseNumstat(numstatText),
  };
}

module.exports = {
  isGitRepo,
  parseUnifiedDiff,
  parseNumstat,
  getStagedChanges,
  runGit,
  EMPTY_TREE_SHA,
};
