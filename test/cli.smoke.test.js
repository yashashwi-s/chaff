'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const BIN = path.join(__dirname, '..', 'bin', 'chaff.js');

function makeRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chaff-smoke-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'test@test.com'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir });
  fs.writeFileSync(path.join(dir, 'README.md'), '# test repo\n');
  execFileSync('git', ['add', '.'], { cwd: dir });
  execFileSync('git', ['commit', '-q', '-m', 'init'], { cwd: dir });
  return dir;
}

function runCli(args, cwd) {
  try {
    const stdout = execFileSync('node', [BIN, ...args], { cwd, encoding: 'utf8' });
    return { code: 0, stdout };
  } catch (err) {
    return { code: err.status, stdout: err.stdout?.toString() || '' };
  }
}

test('clean staged change exits 0', () => {
  const dir = makeRepo();
  fs.writeFileSync(path.join(dir, 'safe.js'), 'function add(a, b) { return a + b; }\n');
  execFileSync('git', ['add', '.'], { cwd: dir });
  const result = runCli(['check', '--no-color'], dir);
  assert.equal(result.code, 0);
  assert.match(result.stdout, /clean/);
});

test('a committed secret trips the exit code and is reported', () => {
  const dir = makeRepo();
  fs.writeFileSync(path.join(dir, 'config.py'), 'AWS_KEY = "AKIAABCDEFGHIJKLMNOP"\n'); // chaff-ignore: fake test key
  execFileSync('git', ['add', '.'], { cwd: dir });
  const result = runCli(['check', '--no-color'], dir);
  assert.equal(result.code, 1);
  assert.match(result.stdout, /secret/);
});

test('a fake-done stub trips the exit code', () => {
  const dir = makeRepo();
  fs.writeFileSync(path.join(dir, 'handler.py'), 'def handle_refund(order_id):\n    pass\n');
  execFileSync('git', ['add', '.'], { cwd: dir });
  const result = runCli(['check', '--no-color'], dir);
  assert.equal(result.code, 1);
  assert.match(result.stdout, /fake-done/);
});

test('init installs a pre-commit hook that blocks the same commit', () => {
  const dir = makeRepo();
  const initResult = runCli(['init'], dir);
  assert.equal(initResult.code, 0);

  const hookPath = path.join(dir, '.git', 'hooks', 'pre-commit');
  assert.equal(fs.existsSync(hookPath), true);

  fs.writeFileSync(path.join(dir, 'config.py'), 'AWS_KEY = "AKIAABCDEFGHIJKLMNOP"\n'); // chaff-ignore: fake test key
  execFileSync('git', ['add', '.'], { cwd: dir });

  // Point PATH at bin/ so the hook's `command -v chaff` resolves without a
  // real global install, mirroring how a real global install would work.
  const shimDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chaff-shim-'));
  fs.writeFileSync(
    path.join(shimDir, 'chaff'),
    `#!/bin/sh\nexec node "${BIN}" "$@"\n`,
    { mode: 0o755 }
  );

  let threw = false;
  try {
    execFileSync('git', ['commit', '-q', '-m', 'add secret'], {
      cwd: dir,
      env: { ...process.env, PATH: `${shimDir}:${process.env.PATH}` },
    });
  } catch {
    threw = true;
  }
  assert.equal(threw, true, 'commit should have been blocked by the pre-commit hook');
});

test('--full scans the whole tracked codebase, not just uncommitted changes', () => {
  const dir = makeRepo();
  // Commit a stub *and* clean working tree — a plain `check`/`check --all`
  // would see nothing, since nothing is staged or uncommitted.
  fs.writeFileSync(path.join(dir, 'handler.py'), 'def handle_refund(order_id):\n    pass\n');
  execFileSync('git', ['add', '.'], { cwd: dir });
  execFileSync('git', ['commit', '-q', '-m', 'add handler'], { cwd: dir });

  const plain = runCli(['check', '--no-color'], dir);
  assert.equal(plain.code, 0);
  assert.match(plain.stdout, /clean/);

  const full = runCli(['check', '--full', '--no-color'], dir);
  assert.equal(full.code, 1);
  assert.match(full.stdout, /fake-done/);
});

test('uninstall removes the hook', () => {
  const dir = makeRepo();
  runCli(['init'], dir);
  const result = runCli(['uninstall'], dir);
  assert.equal(result.code, 0);
  const hookPath = path.join(dir, '.git', 'hooks', 'pre-commit');
  assert.equal(fs.existsSync(hookPath), false);
});
