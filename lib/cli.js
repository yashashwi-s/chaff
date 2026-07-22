'use strict';

const path = require('node:path');
const { runChecks } = require('./index');
const { formatReport } = require('./report');
const hook = require('./hook');

const VERSION = require('../package.json').version;

const HELP = `chaff v${VERSION} — catch AI slop before it lands in your git history

Usage:
  chaff check [--all] [--config <path>] [--json] [--no-color]
  chaff init                 install as this repo's pre-commit hook
  chaff uninstall            remove the chaff pre-commit hook
  chaff --version
  chaff --help

chaff check runs against staged changes by default (what \`git commit\`
would record right now). Use --all to check the full working tree diff
against HEAD instead — handy for CI or a first pass on an existing branch.

Docs: https://github.com/YOUR_USERNAME/chaff
`;

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--all') args.all = true;
    else if (a === '--json') args.json = true;
    else if (a === '--no-color') args.noColor = true;
    else if (a === '--config') args.config = argv[++i];
    else if (a === '--version' || a === '-v') args.version = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else args._.push(a);
  }
  return args;
}

function run(argv) {
  const args = parseArgs(argv);
  const cwd = process.cwd();

  if (args.version) {
    console.log(VERSION);
    return 0;
  }
  if (args.help || args._.length === 0) {
    console.log(HELP);
    return args._.length === 0 && !args.help ? 2 : 0;
  }

  const command = args._[0];

  try {
    if (command === 'check') {
      const { findings } = runChecks(cwd, { all: !!args.all, configPath: args.config });

      if (args.json) {
        console.log(JSON.stringify(findings, null, 2));
      } else {
        console.log(formatReport(findings, { color: !args.noColor && process.stdout.isTTY }));
      }

      const hasBlocking = findings.some((f) => f.severity === 'block');
      return hasBlocking ? 1 : 0;
    }

    if (command === 'init') {
      const result = hook.install(cwd);
      if (result.action === 'already-installed') {
        console.log('chaff is already installed as this repo\'s pre-commit hook.');
      } else if (result.action === 'replaced') {
        console.log(`Installed chaff pre-commit hook at ${result.path}`);
        console.log(`(your previous hook was backed up to ${result.backupPath})`);
      } else {
        console.log(`Installed chaff pre-commit hook at ${result.path}`);
      }
      return 0;
    }

    if (command === 'uninstall') {
      const result = hook.uninstall(cwd);
      const messages = {
        'not-installed': 'No pre-commit hook found — nothing to do.',
        'not-ours': 'The pre-commit hook here wasn\'t installed by chaff — leaving it alone.',
        'restored-backup': 'Removed chaff and restored your previous pre-commit hook.',
        'removed': 'Removed the chaff pre-commit hook.',
      };
      console.log(messages[result.action]);
      return 0;
    }

    console.error(`Unknown command: ${command}\n`);
    console.log(HELP);
    return 2;
  } catch (err) {
    console.error(`chaff: ${err.message}`);
    return 2;
  }
}

module.exports = { run, parseArgs, HELP };
