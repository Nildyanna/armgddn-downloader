#!/bin/bash
# One command for an App release: tools/release.sh 7.40.1 "Full screen button in the whole new designs"
# Checks first, then: version, changelog heading, tests, commit, push, tag. GitHub builds and publishes from the tag (about 5 minutes).
# Nothing is pushed unless everything before it worked. --dry-run does the checks and tests, then puts the files back.
set -euo pipefail
cd "$(dirname "$0")/.."
DRY=0; [ "${1:-}" = --dry-run ] && { DRY=1; shift; }
V="${1:-}"; WHAT="${2:-}"
stop() { echo "NOT RELEASED: $*" >&2; exit 1; }
[ $# -eq 2 ] || stop "expected a version and one text in quotes, got $# things. --dry-run goes first."
[[ "$V" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] && [ -n "$WHAT" ] || stop 'use: tools/release.sh [--dry-run] 1.2.3 "what is new"'
[ -z "$(git status --porcelain)" ] || stop "there are unsaved changes; commit them first"
git fetch -q origin main
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || stop "this folder and GitHub's main are not the same"
[ -z "$(git ls-remote --tags origin "v$V")" ] || stop "v$V already exists; a tag is never used twice"
OLD="$(node -p "require('./package.json').version")"
[ "$OLD" != "$V" ] && [ "$(printf '%s\n%s\n' "$OLD" "$V" | sort -V | tail -1)" = "$V" ] || stop "$V is not newer than $OLD"
trap 'git checkout -q -- package.json package-lock.json CHANGELOG.md' EXIT
# Only the first [Unreleased] is the real one (an old list of plans at the bottom has the same heading), and it must say something.
python3 - "$V" <<'P'
import re, sys, datetime
s = open('CHANGELOG.md').read(); h = '## [Unreleased]\n'; i = s.index(h) + len(h)
if not re.search(r'^- ', s[i:s.index('\n## [', i)], re.M): sys.exit('NOT RELEASED: nothing is written under [Unreleased] in CHANGELOG.md')
open('CHANGELOG.md', 'w').write(s[:i] + f'\n## [{sys.argv[1]}] - {datetime.datetime.now(datetime.timezone.utc).date()}\n' + s[i:])
P
npm version "$V" --no-git-tag-version --ignore-scripts >/dev/null
OUT="$(mktemp)"; npm test >"$OUT" 2>&1 || { grep -E '^✖' "$OUT" | sort -u; stop "tests failed (all of it: $OUT)"; }
grep -E '^ℹ (pass|fail)' "$OUT"; rm -f "$OUT"
[ $DRY = 1 ] && { git diff --stat; echo "Dry run: all good, nothing kept."; exit 0; }
git add package.json package-lock.json CHANGELOG.md
git commit -qm "Release $V: $WHAT" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
trap - EXIT
git push -q origin HEAD:main && git tag -a "v$V" -m "v$V" && git push -q origin "v$V"
echo "v$V is on its way: $(git log --oneline -1)"
