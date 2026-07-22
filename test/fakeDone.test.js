'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fakeDone = require('../lib/checks/fakeDone');

function files(path, lines) {
  return [{ path, addedLines: lines.map((text, i) => ({ lineNo: i + 1, text })) }];
}

test('flags a bare "pass" stub in Python', () => {
  const findings = fakeDone.run(files('foo.py', ['def handle_payment():', '    pass']));
  assert.equal(findings.length, 1);
  assert.equal(findings[0].severity, 'block');
  assert.equal(findings[0].check, 'fake-done');
});

test('flags NotImplementedError', () => {
  const findings = fakeDone.run(files('foo.py', ['def handle_payment():', '    raise NotImplementedError'])); // chaff-ignore: test fixture, intentionally a stub marker
  assert.equal(findings.some((f) => f.message.includes('NotImplementedError')), true);
});

test('flags JS not-implemented throw', () => {
  const findings = fakeDone.run(files('foo.js', ["function sync() {", "  throw new Error('not implemented');", "}"])); // chaff-ignore: test fixture, intentionally a stub marker
  assert.equal(findings.length >= 1, true);
});

test('does not flag ordinary implemented code', () => {
  const findings = fakeDone.run(files('foo.py', [
    'def add(a, b):',
    '    return a + b',
  ]));
  assert.equal(findings.length, 0);
});

test('warns on heavily-commented, thin-on-code hunks', () => {
  const lines = [
    '// Validates the user input against the schema',
    '// Handles edge cases for null and undefined',
    '// Ensures the payload matches expected shape',
    '// Returns true if valid, false otherwise',
    '// This is critical for security',
    '// Do not remove this check',
    'return true;',
    'return true;',
  ];
  const findings = fakeDone.run(files('foo.js', lines));
  assert.equal(findings.some((f) => f.message.includes('heavily-commented')), true);
});
