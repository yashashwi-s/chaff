'use strict';

const COLORS = {
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  gray: (s) => `\x1b[90m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
};

function formatReport(findings, { color = true } = {}) {
  const c = color ? COLORS : Object.fromEntries(Object.keys(COLORS).map((k) => [k, (s) => s]));

  if (findings.length === 0) {
    return c.green('chaff: clean — no blocking issues, no warnings.');
  }

  const byFile = new Map();
  for (const f of findings) {
    const key = f.file || '(commit-level)';
    if (!byFile.has(key)) byFile.set(key, []);
    byFile.get(key).push(f);
  }

  const lines = [];
  for (const [file, items] of byFile) {
    lines.push(c.bold(file));
    for (const f of items) {
      const tag = f.severity === 'block' ? c.red('BLOCK') : c.yellow('WARN ');
      const loc = f.line ? `:${f.line}` : '';
      lines.push(`  ${tag}  [${f.check}]${loc}  ${f.message}`);
      if (f.snippet) lines.push(c.gray(`         ${f.snippet}`));
    }
  }

  const blockCount = findings.filter((f) => f.severity === 'block').length;
  const warnCount = findings.filter((f) => f.severity === 'warn').length;
  lines.push('');
  lines.push(
    `${blockCount ? c.red(`${blockCount} blocking`) : '0 blocking'}, ` +
    `${warnCount ? c.yellow(`${warnCount} warning${warnCount === 1 ? '' : 's'}`) : '0 warnings'}.`
  );
  if (blockCount > 0) {
    lines.push(c.gray('Fix the blocking issues, or bypass this once with: git commit --no-verify'));
  }

  return lines.join('\n');
}

module.exports = { formatReport };
