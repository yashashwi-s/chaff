'use strict';

// Standard escape hatch, same idea as `// eslint-disable-line` or
// `# pragma: allowlist secret`: put `chaff-ignore` anywhere on a line
// (in a comment, string, wherever) and no check will flag that line.
// Mainly for test fixtures and pattern definitions that intentionally
// contain the exact strings these checks look for.
const MARKER = 'chaff-ignore';

function isSuppressed(text) {
  return text.includes(MARKER);
}

module.exports = { isSuppressed, MARKER };
