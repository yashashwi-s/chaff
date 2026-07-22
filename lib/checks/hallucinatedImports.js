'use strict';

const fs = require('node:fs');
const path = require('node:path');

const NODE_BUILTINS = new Set([
  'assert', 'buffer', 'child_process', 'cluster', 'crypto', 'dgram', 'dns',
  'events', 'fs', 'http', 'http2', 'https', 'net', 'os', 'path', 'perf_hooks',
  'process', 'querystring', 'readline', 'stream', 'string_decoder', 'timers',
  'tls', 'url', 'util', 'v8', 'vm', 'worker_threads', 'zlib', 'node:assert',
  'node:buffer', 'node:child_process', 'node:crypto', 'node:events', 'node:fs',
  'node:http', 'node:https', 'node:net', 'node:os', 'node:path', 'node:process',
  'node:stream', 'node:url', 'node:util', 'node:zlib', 'node:test',
]);

const PY_STDLIB = new Set([
  'os', 'sys', 're', 'json', 'math', 'random', 'itertools', 'functools',
  'collections', 'subprocess', 'pathlib', 'typing', 'datetime', 'time',
  'logging', 'argparse', 'unittest', 'http', 'urllib', 'socket', 'threading',
  'multiprocessing', 'io', 'csv', 'sqlite3', 'hashlib', 'base64', 'string',
  'copy', 'enum', 'dataclasses', 'abc', 'contextlib', 'traceback', 'shutil',
  'glob', 'tempfile', 'uuid', 'warnings', 'inspect', 'asyncio', 'struct',
  'pickle', 'textwrap', 'operator', 'heapq', 'bisect', 'array', 'decimal',
  'fractions', 'statistics', 'platform', 'getpass', 'configparser',
]);

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function loadJsManifest(cwd) {
  const pkg = readJsonSafe(path.join(cwd, 'package.json'));
  const deps = new Set();
  if (pkg) {
    for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
      if (pkg[field]) Object.keys(pkg[field]).forEach((d) => deps.add(d));
    }
  }
  return deps;
}

function loadPyManifest(cwd) {
  const deps = new Set();
  for (const fname of ['requirements.txt', 'requirements-dev.txt']) {
    const p = path.join(cwd, fname);
    if (fs.existsSync(p)) {
      const text = fs.readFileSync(p, 'utf8');
      for (const line of text.split('\n')) {
        const m = /^\s*([A-Za-z0-9_.\-]+)/.exec(line);
        if (m) deps.add(m[1].toLowerCase().replace(/-/g, '_'));
      }
    }
  }
  const pyproject = path.join(cwd, 'pyproject.toml');
  if (fs.existsSync(pyproject)) {
    const text = fs.readFileSync(pyproject, 'utf8');
    const re = /^[a-zA-Z0-9_.\-]+(?=\s*[=<>~^])/gm;
    let m;
    while ((m = re.exec(text))) deps.add(m[0].toLowerCase().replace(/-/g, '_'));
  }
  return deps;
}

function loadGoManifest(cwd) {
  const deps = new Set();
  const p = path.join(cwd, 'go.mod');
  if (fs.existsSync(p)) {
    const text = fs.readFileSync(p, 'utf8');
    const re = /^\s*([a-zA-Z0-9._\-\/]+)\s+v[0-9]/gm;
    let m;
    while ((m = re.exec(text))) deps.add(m[1]);
  }
  return deps;
}

function extractJsImports(text) {
  const names = [];
  let m = /^\s*import\s+(?:[\w${},*\s]+from\s+)?['"]([^'"]+)['"]/.exec(text);
  if (m) names.push(m[1]);
  m = /require\(\s*['"]([^'"]+)['"]\s*\)/.exec(text);
  if (m) names.push(m[1]);
  return names;
}

function extractPyImports(text) {
  const names = [];
  let m = /^\s*import\s+([\w.]+)/.exec(text);
  if (m) names.push(m[1].split('.')[0]);
  m = /^\s*from\s+([\w.]+)\s+import/.exec(text);
  if (m) names.push(m[1].split('.')[0]);
  return names;
}

function extractGoImports(text) {
  // Heuristic: a diff-added line that is *only* a quoted import path
  // (optionally with an alias), which is what import blocks look like.
  // This avoids false-positives on arbitrary string literals elsewhere.
  const m = /^\s*(?:[a-zA-Z_][\w]*\s+)?"([\w.\-\/]+)"\s*$/.exec(text);
  return m ? [m[1]] : [];
}

function jsPackageName(spec) {
  if (spec.startsWith('.') || spec.startsWith('/')) return null; // relative import
  const parts = spec.split('/');
  if (spec.startsWith('@')) return parts.slice(0, 2).join('/');
  return parts[0];
}

function run(files, cwd) {
  const findings = [];
  const jsManifest = loadJsManifest(cwd);
  const pyManifest = loadPyManifest(cwd);
  const goManifest = loadGoManifest(cwd);

  for (const file of files) {
    const ext = /\.[a-zA-Z0-9]+$/.exec(file.path)?.[0]?.toLowerCase();

    for (const { lineNo, text } of file.addedLines) {
      let candidates = [];
      let kind = null;

      if (['.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs'].includes(ext)) {
        candidates = extractJsImports(text).map(jsPackageName).filter(Boolean);
        kind = 'js';
      } else if (ext === '.py') {
        candidates = extractPyImports(text);
        kind = 'py';
      } else if (ext === '.go') {
        candidates = extractGoImports(text);
        kind = 'go';
      }

      for (const name of candidates) {
        if (kind === 'js' && !NODE_BUILTINS.has(name) && !jsManifest.has(name)) {
          if (jsManifest.size === 0) continue; // no package.json to check against
          findings.push(makeFinding(file.path, lineNo, name, 'package.json'));
        } else if (kind === 'py' && !PY_STDLIB.has(name) && !pyManifest.has(name.toLowerCase())) {
          if (pyManifest.size === 0) continue; // no manifest to check against
          findings.push(makeFinding(file.path, lineNo, name, 'requirements.txt/pyproject.toml'));
        } else if (kind === 'go' && name.includes('.') === false) {
          continue; // stdlib heuristic: no dot in first segment
        } else if (kind === 'go' && !goManifest.has(name.split('/').slice(0, 3).join('/')) && !isGoModulePrefix(goManifest, name)) {
          if (goManifest.size === 0) continue;
          findings.push(makeFinding(file.path, lineNo, name, 'go.mod'));
        }
      }
    }
  }

  return findings;
}

function isGoModulePrefix(goManifest, importPath) {
  for (const mod of goManifest) {
    if (importPath === mod || importPath.startsWith(mod + '/')) return true;
  }
  return false;
}

function makeFinding(file, line, name, manifest) {
  return {
    severity: 'warn',
    check: 'hallucinated-import',
    file,
    line,
    message: `imports "${name}", which isn't listed in ${manifest} — double-check it actually exists and is spelled right`,
    snippet: name,
  };
}

module.exports = { run };
