'use strict';

const path = require('node:path');
const { getStagedChanges } = require('./git');
const { loadConfig, isIgnored } = require('./config');
const fakeDone = require('./checks/fakeDone');
const hallucinatedImports = require('./checks/hallucinatedImports');
const diffDensity = require('./checks/diffDensity');
const secrets = require('./checks/secrets');

/**
 * Run all enabled checks against the current staged (or --all) changes.
 * Returns { findings, filesChecked }.
 */
function runChecks(cwd, { all = false, full = false, configPath = null } = {}) {
  const config = loadConfig(cwd, configPath);
  const { files: rawFiles, numstat } = getStagedChanges(cwd, { all, full });

  const files = rawFiles.filter((f) => !isIgnored(f.path, config.ignore));

  let findings = [];

  if (config.checks.fakeDone) {
    findings = findings.concat(fakeDone.run(files));
  }
  if (config.checks.hallucinatedImports) {
    findings = findings.concat(hallucinatedImports.run(files, cwd));
  }
  if (config.checks.diffDensity) {
    findings = findings.concat(diffDensity.run(files, numstat, config));
  }
  if (config.checks.secrets) {
    findings = findings.concat(secrets.run(files));
  }

  return { findings, filesChecked: files.map((f) => f.path) };
}

module.exports = { runChecks };
