'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const hallucinatedImports = require('../lib/checks/hallucinatedImports');

function files(path_, lines) {
  return [{ path: path_, addedLines: lines.map((text, i) => ({ lineNo: i + 1, text })) }];
}

function tmpRepoWithPackageJson(deps) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chaff-test-'));
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ dependencies: deps }));
  return dir;
}

test('flags an import not present in package.json', () => {
  const cwd = tmpRepoWithPackageJson({ lodash: '^4.0.0' });
  const findings = hallucinatedImports.run(files('foo.js', ["import { totallyMadeUp } from 'not-a-real-pkg';"]), cwd);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].check, 'hallucinated-import');
});

test('does not flag an import that is in package.json', () => {
  const cwd = tmpRepoWithPackageJson({ lodash: '^4.0.0' });
  const findings = hallucinatedImports.run(files('foo.js', ["import _ from 'lodash';"]), cwd);
  assert.equal(findings.length, 0);
});

test('does not flag node builtins', () => {
  const cwd = tmpRepoWithPackageJson({});
  const findings = hallucinatedImports.run(files('foo.js', ["import fs from 'fs';"]), cwd);
  assert.equal(findings.length, 0);
});

test('does not flag relative imports', () => {
  const cwd = tmpRepoWithPackageJson({});
  const findings = hallucinatedImports.run(files('foo.js', ["import util from './util';"]), cwd);
  assert.equal(findings.length, 0);
});

test('skips the check entirely when there is no manifest to compare against', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chaff-test-'));
  const findings = hallucinatedImports.run(files('foo.js', ["import x from 'whatever-pkg';"]), dir);
  assert.equal(findings.length, 0);
});
