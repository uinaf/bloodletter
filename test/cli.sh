#!/usr/bin/env bash
set -eu

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

expect() {
  local want=$1 status=0
  shift
  ./wax "$@" >"$tmp/out" 2>"$tmp/err" || status=$?
  [[ $status == "$want" ]] || { cat "$tmp/err" >&2; exit 1; }
}

expect 0 --version
printf 'wax %s\n' "${WAX_EXPECTED_VERSION:-0.0.0-dev}" | cmp - "$tmp/out"
[[ ! -s $tmp/err ]]
for flag in help -h --help; do
  expect 0 "$flag"
  grep -q 'wax --version' "$tmp/out"
  [[ ! -s $tmp/err ]]
done
expect 1 --version extra
printf '{"state":"usage"}\n' | cmp - "$tmp/out"
grep -q 'wax --help' "$tmp/err"
expect 0 plan-version conventionalcommits semver v0.33.2 <<'JSON'
[{"hash":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","message":"feat!: stabilize the CLI"}]
JSON
printf '{"state":"planned","version":"1.0.0"}\n' | cmp - "$tmp/out"
[[ ! -s $tmp/err ]]
status=0
# Keep fd 1 open but read-only so runtime startup cannot reuse it.
./wax --version 1</dev/null || status=$?
[[ $status == 2 ]]
