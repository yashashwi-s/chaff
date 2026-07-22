'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const secrets = require('../lib/checks/secrets');

function files(path, lines) {
  return [{ path, addedLines: lines.map((text, i) => ({ lineNo: i + 1, text })) }];
}

test('flags an AWS access key', () => {
  const findings = secrets.run(files('config.py', ['AWS_KEY = "AKIAABCDEFGHIJKLMNOP"'])); // chaff-ignore: fake test key
  assert.equal(findings.length, 1);
  assert.equal(findings[0].severity, 'block');
});

test('flags a hardcoded api key assignment', () => {
  const findings = secrets.run(files('config.py', ['api_key = "sk-proj-abcdefghijklmnopqrstuvwx"'])); // chaff-ignore: fake test key
  assert.equal(findings.length >= 1, true);
});

test('does not flag obvious placeholders', () => {
  const findings = secrets.run(files('config.py', ['api_key = "YOUR_API_KEY_HERE"']));
  assert.equal(findings.length, 0);
});

test('redacts the secret value in the reported snippet', () => {
  const findings = secrets.run(files('config.py', ['api_key = "sk-proj-abcdefghijklmnopqrstuvwx"'])); // chaff-ignore: fake test key
  assert.equal(findings[0].snippet.includes('abcdefghijklmnopqrstuvwx'), false);
});
