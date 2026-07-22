# Contributing to chaff

Thanks for looking at this. The project is deliberately small right now —
here's how to help without it turning into a generic AI-review clone.

## Setup

```
git clone https://github.com/YOUR_USERNAME/chaff.git
cd chaff
npm link      # puts `chaff` on your PATH pointing at this checkout
npm test      # node --test, zero dependencies, no build step
```

## Ground rules

- **Zero runtime dependencies.** The whole point of the default checks is
  that they're fast enough to run on every commit without thinking about
  it. If a change needs a dependency, it almost certainly belongs behind
  an opt-in flag, not in the default path.
- **Every check needs tests with real false-positive and false-negative
  examples**, not just a happy path. Heuristics are only as good as the
  cases that were checked against them.
- **New checks should be about AI-generated failure modes specifically**,
  not general linting — that space is already extremely well served
  (ESLint, Semgrep, gitleaks, etc.), and re-implementing it here isn't
  the goal.

## Reporting false positives

Open an issue with:
1. The exact line(s) that got flagged
2. Why it's actually fine
3. If possible, a minimal diff that reproduces it

These are the most valuable contributions right now — the heuristics in
`lib/checks/` are v1 and will stay rough until real-world edge cases shake
them out.

## Adding a check

Checks live in `lib/checks/<name>.js` and export a `run(files, ...)`
function returning an array of findings:

```js
{ severity: 'block' | 'warn', check: 'my-check', file, line, message, snippet }
```

Wire it into `lib/index.js` and `lib/config.js` (default `true`/`false` in
`checks`), then add tests in `test/`.
