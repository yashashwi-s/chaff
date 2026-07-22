'use strict';

const { isSuppressed } = require('../suppress');

const PATTERNS = [
  { re: /AKIA[0-9A-Z]{16}/, label: 'AWS access key ID' },
  { re: /-----BEGIN (RSA |EC |OPENSSH |DSA |)PRIVATE KEY-----/, label: 'private key block' },
  { re: /xox[baprs]-[0-9A-Za-z-]{10,}/, label: 'Slack token' },
  { re: /gh[pousr]_[A-Za-z0-9]{20,}/, label: 'GitHub token' },
  { re: /sk-[A-Za-z0-9]{20,}/, label: 'OpenAI-style secret key' },
  {
    re: /(api[_-]?key|secret|token|password|passwd)\s*[:=]\s*['"]([A-Za-z0-9_\-\/+=]{16,})['"]/i,
    label: 'hardcoded credential-like assignment',
    valueGroup: 2,
  },
];

const PLACEHOLDER_HINTS = ['xxx', 'your_', 'example', 'changeme', 'placeholder', '<', 'insert_', 'todo', 'fake', 'dummy'];

function looksLikePlaceholder(value) {
  const lower = value.toLowerCase();
  return PLACEHOLDER_HINTS.some((hint) => lower.includes(hint));
}

function run(files) {
  const findings = [];

  for (const file of files) {
    for (const { lineNo, text } of file.addedLines) {
      if (isSuppressed(text)) continue;

      for (const pattern of PATTERNS) {
        const match = pattern.re.exec(text);
        if (!match) continue;

        if (pattern.valueGroup && looksLikePlaceholder(match[pattern.valueGroup])) continue;

        findings.push({
          severity: 'block',
          check: 'secret',
          file: file.path,
          line: lineNo,
          message: `possible ${pattern.label} committed in plaintext`,
          snippet: text.trim().slice(0, 80).replace(/[A-Za-z0-9_\-\/+=]{8,}/g, (m) => m.slice(0, 4) + '…redacted'),
        });
        break;
      }
    }
  }

  return findings;
}

module.exports = { run };
