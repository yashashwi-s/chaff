'use strict';

const COMMENT_PREFIXES = {
  '.js': '//', '.jsx': '//', '.ts': '//', '.tsx': '//', '.go': '//',
  '.java': '//', '.c': '//', '.cpp': '//', '.cs': '//', '.rs': '//',
  '.py': '#', '.rb': '#', '.sh': '#', '.yml': '#', '.yaml': '#',
};

function extOf(p) {
  const m = /\.[a-zA-Z0-9]+$/.exec(p);
  return m ? m[0].toLowerCase() : '';
}

/**
 * Flags commits that dump a large amount of code with an unusually high
 * comment-to-code ratio — a common fingerprint of generated boilerplate
 * that nobody read line-by-line before staging it.
 */
function run(files, numstat, config) {
  const threshold = config.diffDensity?.minAddedLines ?? 400;
  const ratioThreshold = config.diffDensity?.commentRatio ?? 0.4;

  const totalAdded = numstat.reduce((sum, row) => sum + row.added, 0);
  if (totalAdded < threshold) return [];

  let commentLines = 0;
  let codeLines = 0;
  for (const file of files) {
    const ext = extOf(file.path);
    const prefix = COMMENT_PREFIXES[ext];
    for (const { text } of file.addedLines) {
      if (!text.trim()) continue;
      if (prefix && text.trim().startsWith(prefix)) commentLines += 1;
      else codeLines += 1;
    }
  }

  const total = commentLines + codeLines;
  if (total === 0) return [];
  const ratio = commentLines / total;
  if (ratio < ratioThreshold) return [];

  return [{
    severity: 'warn',
    check: 'diff-density',
    file: null,
    line: null,
    message: `large diff (${totalAdded} lines added) with ${Math.round(ratio * 100)}% comment lines — skim it like you mean it, this smells like a generated dump`,
    snippet: null,
  }];
}

module.exports = { run };
