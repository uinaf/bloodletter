#!/usr/bin/env bash
set -eu

root=$PWD
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

fail() {
  echo "$*" >&2
  exit 1
}

# Build the two-parent checkout seen by the PR workflow.
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
export GIT_AUTHOR_NAME=Test GIT_AUTHOR_EMAIL=test@example.org
export GIT_COMMITTER_NAME=Test GIT_COMMITTER_EMAIL=test@example.org
git init -q "$tmp/repo"
cd "$tmp/repo"
export GITHUB_OUTPUT="$tmp/output"

merge() {
  git add -A
  tree=$(git write-tree)
  HEAD_SHA=$(git commit-tree "$tree" -p "$BASE" -m change)
  git update-ref HEAD "$(git commit-tree "$tree" -p "$BASE" -p "$HEAD_SHA" -m merge)"
}

scope() {
  : > "$GITHUB_OUTPUT"
  status=0
  bash "$root/.github/verify-scope.sh" > "$tmp/log" || status=$?
  case "$status:$(cat "$GITHUB_OUTPUT")" in
    0:docs=true) actual=docs ;;
    0:packages=true) actual=packages ;;
    0:) actual=recovery ;;
    2:) actual=whitespace ;;
    *) fail "$1: unexpected scope output or exit $status" ;;
  esac
  [[ $actual == "$2" ]] || fail "$1: expected $2, got $actual"
}

echo original > source.blood
git add source.blood
BASE=$(git commit-tree "$(git write-tree)" -m base)
export BASE HEAD_SHA
merge
scope empty recovery
other_base=$(git rev-parse HEAD)
mv source.blood README.md
merge
scope renamed-source recovery
mv README.md source.blood
mkdir -p docs test/first test/lab
for doc in README.md AGENTS.md docs/reference.md docs/recovery.md test/first/README.md test/lab/README.md; do
  echo change > "$doc"
done
merge
scope allowlist docs
HEAD_SHA=$BASE scope wrong-head recovery
BASE=$other_base scope wrong-base recovery
git update-ref HEAD "$HEAD_SHA"
scope non-merge recovery
printf 'trailing space \n' > README.md
merge
scope whitespace whitespace
echo change > README.md
echo changed > source.blood
merge
scope mixed-paths recovery
echo original > source.blood
echo change > $'README.md\nAGENTS.md'
merge
scope newline-path recovery
rm $'README.md\nAGENTS.md'
mkdir -p packaging test/live
for path in packaging/main.blood test/live/live.blood test/first/tests.blood; do
  echo change > "$path"
  merge
  scope "$path" packages
done
for path in test/lab/npm.blood publication/github.blood mise.toml; do
  mkdir -p "$(dirname "$path")"
  echo change > "$path"
  merge
  scope "$path" recovery
  rm "$path"
done

# Exercise the same launcher as `mise run lab`, without a release build.
cd "$tmp"
mkdir .blood
cat > .blood/lab <<'LAB'
#!/usr/bin/env bash
set -eu
if [[ $1 == groups ]]; then
  printf '%s\n' first middle last
else
  echo "$*" >> calls
fi
[[ $1 != "$FAIL" ]]
LAB
chmod +x .blood/lab
launcher="$root/test/run-lab-groups.sh"
FAIL=none bash "$launcher"
[[ $(sort calls) == $'first\nlast\nmiddle' ]] || fail "expected each group once"
rm calls
if FAIL=middle bash "$launcher"; then
  fail "launcher swallowed a group failure"
fi
grep -qx middle calls || fail "failing group did not run"
rm calls
if FAIL=groups bash "$launcher"; then
  fail "launcher swallowed a listing failure"
fi
[[ ! -e calls ]] || fail "launcher used a partial group list"
FAIL=groups bash "$launcher" first last
[[ $(sort calls) == $'first\nlast' ]] || fail "launcher ignored selected groups"
if FAIL=last bash "$launcher" first last; then
  fail "launcher swallowed a selected group failure"
fi
