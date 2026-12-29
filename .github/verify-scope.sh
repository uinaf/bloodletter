#!/usr/bin/env bash
set -eu

# Only the expected PR merge tree can qualify for the documentation check.
[[ $(git show -s --format=%P HEAD) == "$BASE $HEAD_SHA" ]] || exit 0
paths=$(mktemp)
trap 'rm -f "$paths"' EXIT
git diff --name-only --no-renames -z "$BASE" HEAD > "$paths" || exit 0
[[ -s $paths ]] || exit 0
docs=true
while IFS= read -r -d '' path; do
  case "$path" in
    README.md|AGENTS.md|docs/reference.md|docs/recovery.md|test/first/README.md|test/lab/README.md) ;;
    packaging/*|test/first/*|test/live/*) docs=false ;;
    *) exit 0 ;;
  esac
done < "$paths"
if [[ $docs == false ]]; then
  echo 'packages=true' >> "$GITHUB_OUTPUT"
  exit 0
fi
git diff --check "$BASE" HEAD
echo 'docs=true' >> "$GITHUB_OUTPUT"
