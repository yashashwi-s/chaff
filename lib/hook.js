'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const MARKER = '# Installed by chaff — https://github.com/YOUR_USERNAME/chaff';

const HOOK_SCRIPT = `#!/bin/sh
${MARKER}
if command -v chaff >/dev/null 2>&1; then
  chaff check
else
  npx --yes chaff check
fi
`;

function getHooksDir(cwd) {
  try {
    const dir = execFileSync('git', ['rev-parse', '--git-path', 'hooks'], {
      cwd,
      encoding: 'utf8',
    }).trim();
    return path.resolve(cwd, dir);
  } catch {
    return path.join(cwd, '.git', 'hooks');
  }
}

function install(cwd) {
  const hooksDir = getHooksDir(cwd);
  fs.mkdirSync(hooksDir, { recursive: true });
  const hookPath = path.join(hooksDir, 'pre-commit');

  if (fs.existsSync(hookPath)) {
    const existing = fs.readFileSync(hookPath, 'utf8');
    if (existing.includes(MARKER)) {
      return { path: hookPath, action: 'already-installed' };
    }
    const backupPath = `${hookPath}.chaff-backup`;
    fs.copyFileSync(hookPath, backupPath);
    fs.writeFileSync(hookPath, HOOK_SCRIPT, { mode: 0o755 });
    return { path: hookPath, action: 'replaced', backupPath };
  }

  fs.writeFileSync(hookPath, HOOK_SCRIPT, { mode: 0o755 });
  fs.chmodSync(hookPath, 0o755);
  return { path: hookPath, action: 'installed' };
}

function uninstall(cwd) {
  const hooksDir = getHooksDir(cwd);
  const hookPath = path.join(hooksDir, 'pre-commit');
  const backupPath = `${hookPath}.chaff-backup`;

  if (!fs.existsSync(hookPath)) return { action: 'not-installed' };

  const existing = fs.readFileSync(hookPath, 'utf8');
  if (!existing.includes(MARKER)) return { action: 'not-ours' };

  fs.unlinkSync(hookPath);
  if (fs.existsSync(backupPath)) {
    fs.renameSync(backupPath, hookPath);
    return { action: 'restored-backup' };
  }
  return { action: 'removed' };
}

module.exports = { install, uninstall, getHooksDir, MARKER };
