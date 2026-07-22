# chaff

**Catch AI slop before it lands in your git history.**

chaff is a fast, zero-dependency, local-first pre-commit gate built for one
specific job: catching the failure modes that LLM-generated code leaves
behind — stub functions with confident docstrings and empty bodies,
imports for packages that don't exist, secrets pasted into "quick" fixes,
and giant boilerplate dumps nobody actually read before staging.

It runs in well under a second on typical diffs, works with any AI coding
tool (or none), and never sends your code anywhere.

```
$ git commit -m "add refund handling"
config.py
  BLOCK  [fake-done]:14  bare "pass" stub — looks unfinished
         def handle_refund(order_id):

1 blocking, 0 warnings.
Fix the blocking issues, or bypass this once with: git commit --no-verify
```

## Why this exists, and why it's narrow on purpose

There is no shortage of "AI reviews your code" tools right now — GitHub
Copilot code review is built into GitHub/VS Code/JetBrains/Actions and runs
on a fifth of all PRs on GitHub, CodeRabbit and Greptile do full-codebase-aware
PR review, PR-Agent is open source with 8k+ stars, and Claude Code itself can
be wired into a pre-commit hook in a few lines of settings.json. If you want
a generalist reviewer that reads your whole diff and reasons about it, one
of those is almost certainly a better choice than anything a side project
ships in week one — they've already won that fight.

chaff isn't trying to out-review them. It's solving a narrower, more
mechanical problem that generalist reviewers weren't built for: **the two
things that make AI-assisted teams actually get burned are speed and
trust**. Hooks that take more than a few seconds get bypassed with
`--no-verify`. Noisy reviewers get muted. And a reviewer that calls an LLM
API on every keystroke-adjacent commit is both slow and something you have
to trust with your source code.

So chaff runs its checks as fast, deterministic, regex/heuristic passes —
no LLM call required for the default checks. It's the fast, always-on floor
you'd want *before* a heavier reviewer looks at the PR, not a replacement
for one. Use it alongside Copilot/CodeRabbit/Claude Code, not instead of them.

## What it checks today

| Check | Severity | What it catches |
|---|---|---|
| `fake-done` | block | `pass`/`NotImplementedError`/`throw new Error('not implemented')`/bare `...` stubs, plus a heuristic for hunks that are mostly confident-sounding comments over almost no code |
| `secret` | block | AWS keys, private key blocks, Slack/GitHub tokens, OpenAI-style keys, generic hardcoded `api_key = "..."` assignments (placeholders like `YOUR_API_KEY_HERE` are ignored) |
| `hallucinated-import` | warn | Imports in JS/TS/Python/Go that aren't in `package.json` / `requirements.txt` / `pyproject.toml` / `go.mod` and aren't stdlib — often means a made-up package name |
| `diff-density` | warn | Large diffs (400+ added lines by default) that are mostly comments — a common shape for un-reviewed generated boilerplate |

Blocking findings stop the commit. Warnings just get printed. Both are
configurable per-check in `.chaff.json`.

**Honest limitations:** these are regex/line-level heuristics, not a real
parser — they will miss things a proper AST-aware tool wouldn't, and they
can false-positive on legitimately unusual code. The import check in
particular is a heuristic (Go detection especially — see `lib/checks/hallucinatedImports.js`).
This is a v1. If a check is noisy for your codebase, turn it off in
`.chaff.json` rather than fighting it — see [Contributing](#contributing)
if you want to make it smarter instead.

Found one of these on the very first `--full` run against this repo's own
source: the checks flagged their own pattern definitions and test
fixtures (a line like `raise NotImplementedError` inside a test *about*
detecting `raise NotImplementedError` trips the same regex). Fixed by
restricting `fake-done` to source-file extensions and adding a suppression
marker — see below.

### Suppressing a specific line

Add `chaff-ignore` anywhere on a line (in a comment is cleanest) and no
check will flag it — same idea as `// eslint-disable-line`:

```python
AWS_KEY = "AKIA..."  # chaff-ignore: rotated, kept for a fixtures test
```

## Install

Not yet published to npm — clone and link it locally for now:

```
git clone https://github.com/yashashwi-s/chaff.git
cd chaff
npm link
```

Then in any repo you want it in:

```
cd your-project
chaff init          # installs .git/hooks/pre-commit
```

Or run it ad hoc without installing a hook:

```
chaff check          # checks staged changes
chaff check --all    # checks working tree vs HEAD (useful in CI)
```

## Configuration

Drop a `.chaff.json` in your repo root to override defaults:

```json
{
  "checks": {
    "fakeDone": true,
    "hallucinatedImports": true,
    "diffDensity": true,
    "secrets": true
  },
  "diffDensity": {
    "minAddedLines": 400,
    "commentRatio": 0.4
  },
  "ignore": ["**/node_modules/**", "**/dist/**", "**/*.min.js"]
}
```

## Commands

```
chaff check [--all|--full] [--config <path>] [--json] [--no-color]
chaff init                 install as this repo's pre-commit hook
chaff uninstall            remove the chaff pre-commit hook
chaff --version
chaff --help
```

`check` defaults to staged changes. `--all` checks uncommitted changes
against HEAD. `--full` checks the entire tracked codebase as if every line
were newly added — use this to try chaff against an existing project
rather than waiting for a new commit (see `scripts/scan-repos.zsh` for
running it across several repos at once). Expect `diff-density` warnings
on most real codebases in `--full` mode; that check is tuned for
incremental commits, not whole-repo scans.

## Roadmap

- [ ] Optional LLM escalation for ambiguous cases (local Ollama by default,
      bring-your-own-key for Claude/OpenAI as an opt-in second pass —
      never required, never on by default)
- [ ] Real parsing (tree-sitter) instead of regex heuristics, starting with
      the fake-done and import checks
- [ ] More languages (Rust, Java, Ruby manifests for the import check)
- [ ] `chaff check --staged-only-changed-hunks` perf mode for huge repos
- [ ] Homebrew tap once the core checks stabilize

## Contributing

Issues and PRs welcome — especially false-positive reports with a
reproducing diff, since the heuristics only get better with real examples.
Run `npm test` before opening a PR (zero dependencies, `node --test`, no
build step). See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT — see [LICENSE](LICENSE).
