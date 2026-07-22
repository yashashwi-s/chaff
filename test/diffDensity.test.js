'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const diffDensity = require('../lib/checks/diffDensity');
const { DEFAULTS } = require('../lib/config');

test('does not flag small diffs', () => {
  const files = [{ path: 'foo.js', addedLines: [{ lineNo: 1, text: 'const x = 1;' }] }];
  const numstat = [{ added: 10, deleted: 0, path: 'foo.js' }];
  assert.equal(diffDensity.run(files, numstat, DEFAULTS).length, 0);
});

test('flags large, comment-heavy diffs', () => {
  const addedLines = [];
  for (let i = 0; i < 300; i++) addedLines.push({ lineNo: i, text: '// generated comment explaining nothing' });
  for (let i = 0; i < 100; i++) addedLines.push({ lineNo: i, text: 'const x = 1;' });
  const files = [{ path: 'foo.js', addedLines }];
  const numstat = [{ added: 400, deleted: 0, path: 'foo.js' }];
  const findings = diffDensity.run(files, numstat, DEFAULTS);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].check, 'diff-density');
});
