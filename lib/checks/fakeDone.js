'use strict';

const { isSuppressed } = require('../suppress');

// Only run stub-pattern detection on actual source files. Without this,
// prose that *talks about* stub patterns — a README documenting what this
// check looks for, say — trips the same regexes as real code.
const SOURCE_EXTENSIONS = new Set([
  '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.py', '.go', '.rs', '.java',
  '.c', '.cpp', '.h', '.hpp', '.cs', '.rb', '.php', '.swift', '.kt', '.scala',
]);

// High-confidence stub markers: code that claims to do something but
// doesn't. These are the classic "fake-done" tells LLMs leave behind when
// they generate a plausible-looking function signature and docstring but
// never fill in the body.
const STUB_PATTERNS = [
  { re: /^\s*pass\s*(#.*)?$/, label: 'bare "pass" stub' },
  { re: /^\s*\.\.\.\s*$/, label: 'bare ellipsis stub' },
  { re: /raise\s+NotImplementedError/, label: 'NotImplementedError' },
  { re: /unimplemented!\s*\(/, label: 'Rust unimplemented!()' }, // chaff-ignore: label text matches its own pattern
  { re: /todo!\s*\(/, label: 'Rust todo!()' }, // chaff-ignore: label text matches its own pattern
  { re: /throw\s+new\s+Error\(\s*['"`](not implemented|unimplemented|todo)/i, label: 'throw not-implemented Error' },
  { re: /panic\(\s*['"`](TODO|not implemented|unimplemented)/i, label: 'panic("TODO ...")' }, // chaff-ignore: label text matches its own pattern
  { re: /\/\/\s*TODO:?\s*implement/i, label: 'TODO: implement comment' },
  { re: /#\s*TODO:?\s*implement/i, label: 'TODO: implement comment' },
  { re: /return\s+(null|None|nil)\s*;?\s*(\/\/|#).*(placeholder|stub|todo|implement)/i, label: 'placeholder return' },
];

const COMMENT_PREFIXES = {
  '.js': '//', '.jsx': '//', '.ts': '//', '.tsx': '//', '.go': '//',
  '.java': '//', '.c': '//', '.cpp': '//', '.cs': '//', '.rs': '//',
  '.py': '#', '.rb': '#', '.sh': '#', '.yml': '#', '.yaml': '#',
};

function extOf(path) {
  const m = /\.[a-zA-Z0-9]+$/.exec(path);
  return m ? m[0].toLowerCase() : '';
}

function isCommentLine(text, ext) {
  const prefix = COMMENT_PREFIXES[ext];
  if (!prefix) return false;
  return text.trim().startsWith(prefix);
}

/**
 * Findings:
 *  - block: an unmistakable stub marker was added
 *  - warn:  a hunk is suspiciously comment-heavy relative to code, which
 *           often means "confident docstring, empty implementation"
 */
function run(files) {
  const findings = [];

  for (const file of files) {
    const ext = extOf(file.path);
    if (!SOURCE_EXTENSIONS.has(ext)) continue;

    let commentLines = 0;
    let codeLines = 0;

    for (const { lineNo, text } of file.addedLines) {
      if (!text.trim()) continue;
      if (isSuppressed(text)) continue;

      if (isCommentLine(text, ext)) {
        commentLines += 1;
      } else {
        codeLines += 1;
      }

      for (const { re, label } of STUB_PATTERNS) {
        if (re.test(text)) {
          findings.push({
            severity: 'block',
            check: 'fake-done',
            file: file.path,
            line: lineNo,
            message: `${label} — looks unfinished`,
            snippet: text.trim().slice(0, 120),
          });
          break;
        }
      }
    }

    if (codeLines >= 2 && commentLines >= 6 && commentLines / (codeLines + commentLines) > 0.7) {
      findings.push({
        severity: 'warn',
        check: 'fake-done',
        file: file.path,
        line: null,
        message: `heavily-commented, thin on code (${commentLines} comment lines vs ${codeLines} code lines) — worth confirming it's actually implemented`,
        snippet: null,
      });
    }
  }

  return findings;
}

module.exports = { run, STUB_PATTERNS };
