#!/usr/bin/env zsh
#
# scan-repos.zsh — run chaff --full against a batch of local repos, to see
# how noisy the heuristics actually are on real code instead of just the
# chaff repo itself.
#
# Usage:
#   scripts/scan-repos.zsh ~/code/*                 # scan every git repo under ~/code
#   scripts/scan-repos.zsh ~/code/foo ~/code/bar    # scan specific repos
#
# Requires chaff on PATH — one-time setup:
#   cd ~/chaff && npm link
#
# Non-git paths in the argument list are silently skipped, so globs like
# ~/code/* are safe to pass even if that directory has non-repo folders in it.

set -u

CHAFF_BIN="${CHAFF_BIN:-chaff}"

if ! command -v "$CHAFF_BIN" >/dev/null 2>&1; then
  echo "chaff not found on PATH. Run: cd ~/chaff && npm link" >&2
  exit 1
fi

if [[ $# -eq 0 ]]; then
  echo "Usage: $0 <dir> [dir ...]" >&2
  echo "Example: $0 ~/code/*" >&2
  exit 1
fi

typeset -a repos
for dir in "$@"; do
  [[ -d "$dir/.git" ]] && repos+=("$dir")
done

if [[ ${#repos[@]} -eq 0 ]]; then
  echo "No git repos found in the given paths." >&2
  exit 1
fi

printf "%-28s %7s %7s   %s\n" "REPO" "BLOCK" "WARN" "TOP ISSUE"
printf -- '-%.0s' {1..80}; echo

typeset -i total_block=0
typeset -i total_warn=0

for repo in "${repos[@]}"; do
  name="${repo:t}"
  json=$(cd "$repo" && "$CHAFF_BIN" check --full --json 2>/dev/null)

  # Parse with node rather than jq — chaff itself has zero dependencies,
  # so this stays consistent and doesn't add a new tool to install.
  summary=$(node -e '
    let findings = [];
    try { findings = JSON.parse(process.argv[1] || "[]"); } catch {}
    const block = findings.filter(f => f.severity === "block").length;
    const warn = findings.filter(f => f.severity === "warn").length;
    const top = findings[0] ? `${findings[0].check}: ${findings[0].message}`.slice(0, 60) : "-";
    console.log(`${block}\t${warn}\t${top}`);
  ' "$json" 2>/dev/null)

  if [[ -z "$summary" ]]; then
    printf "%-28s %7s %7s   %s\n" "$name" "?" "?" "error running chaff — see above"
    continue
  fi

  IFS=$'\t' read -r block warn top <<< "$summary"

  printf "%-28s %7s %7s   %s\n" "$name" "$block" "$warn" "$top"
  total_block=$((total_block + block))
  total_warn=$((total_warn + warn))
done

printf -- '-%.0s' {1..80}; echo
echo "${#repos[@]} repos scanned — ${total_block} blocking, ${total_warn} warnings total."
echo
echo "Full findings per repo: cd <repo> && chaff check --full --json | less"
