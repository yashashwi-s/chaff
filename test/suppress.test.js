'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { isSuppressed } = require('../lib/suppress');
const fakeDone = require('../lib/checks/fakeDone');
const secrets = require('../lib/checks/secrets');

function files(path, lines) {
  return [{ path, addedLines: lines.map((text, i) => ({ lineNo: i + 1, text })) }];
}

test('isSuppressed matches any line containing the marker', () => {
  assert.equal(isSuppressed('pass // chaff-ignore'), true);
  assert.equal(isSuppressed('# chaff-ignore: fixture'), true);
  assert.equal(isSuppressed('pass'), false);
});

test('fakeDone respects chaff-ignore on the flagged line', () => {
  const clean = fakeDone.run(files('foo.py', ['def f():', '    pass  # chaff-ignore: fixture']));
  assert.equal(clean.length, 0);

  const stillFlagged = fakeDone.run(files('foo.py', ['def f():', '    pass']));
  assert.equal(stillFlagged.length, 1);
});

test('secrets respects chaff-ignore on the flagged line', () => {
  const clean = secrets.run(files('config.py', ['AWS_KEY = "AKIAABCDEFGHIJKLMNOP"  # chaff-ignore: fixture']));
  assert.equal(clean.length, 0);
});
