'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = {
  checks: {
    fakeDone: true,
    hallucinatedImports: true,
    diffDensity: true,
    secrets: true,
  },
  diffDensity: {
    minAddedLines: 400,
    commentRatio: 0.4,
  },
  ignore: [
    '**/node_modules/**',
    '**/dist/**',
    '**/build/**',
    '**/*.lock',
    '**/package-lock.json',
    '**/*.min.js',
  ],
};

function deepMerge(base, override) {
  const out = { ...base };
  for (const key of Object.keys(override || {})) {
    if (
      typeof override[key] === 'object' &&
      override[key] !== null &&
      !Array.isArray(override[key])
    ) {
      out[key] = deepMerge(base[key] || {}, override[key]);
    } else {
      out[key] = override[key];
    }
  }
  return out;
}

function loadConfig(cwd, explicitPath) {
  const configPath = explicitPath
    ? path.resolve(cwd, explicitPath)
    : path.join(cwd, '.chaff.json');

  if (!fs.existsSync(configPath)) {
    if (explicitPath) throw new Error(`config file not found: ${configPath}`);
    return DEFAULTS;
  }

  try {
    const userConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    return deepMerge(DEFAULTS, userConfig);
  } catch (err) {
    throw new Error(`failed to parse ${configPath}: ${err.message}`);
  }
}

// Tiny glob-to-regex: supports '**', '*' and literal path segments. Enough
// for ignore patterns like "**/node_modules/**" without pulling in a dep.
function globToRegExp(glob) {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '§DOUBLESTAR§')
    .replace(/\*/g, '[^/]*')
    .replace(/§DOUBLESTAR§/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function isIgnored(filePath, ignorePatterns) {
  return ignorePatterns.some((pattern) => globToRegExp(pattern).test(filePath));
}

module.exports = { DEFAULTS, loadConfig, isIgnored, globToRegExp };
