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

expect 0 check stable 1.1.0
printf '%s\n' '{"state":"checked","track":"stable","tag":"v1.1.0","files":["SHA256SUMS","wax-1.1.0-linux-arm64.tar.gz","wax-1.1.0-linux-x64.tar.gz"],"package":"","destination":"","operation":"","workflow":"","event":""}' | cmp - "$tmp/out"
expect 1 check stable v1.0.0
expect 1 check missing
expect 1 check --grant
cp ./wax examples/first/{wax,authority}.json "$tmp/"
cp examples/npm/wax.json "$tmp/npm.json"
cp examples/npm/npm-authority.json "$tmp/npm-policy.json"
(
  cd "$tmp"
  export GITHUB_OUTPUT="$tmp/untouched"
  PATH=/nonexistent expect 0 check --grant authority.json coast/atlas 789 empty
  printf '%s\n' '{"state":"checked","track":"stable","tag":"v1.3.1","files":[],"package":"","destination":"","operation":"empty","workflow":"build.yml","event":"push"}' | cmp - out
  expect 1 check --grant authority.json coast/atlas 790 empty
  expect 1 check --grant authority.json coast/other 789 empty
  expect 1 check --grant authority.json coast/atlas 789 publish
  sed 's/true/false/' authority.json > denied.json
  expect 1 check --grant denied.json coast/atlas 789 empty
  grep -q firstRelease err
  mv npm.json wax.json
  expect 0 check stable 2.0.0 --grant npm-policy.json coast/atlas 789 npm
  grep -q '"package":"@coast/atlas"' out
  sed 's/@coast\/atlas/@coast\/other/' npm-policy.json > other.json
  expect 1 check --grant other.json coast/atlas 789 npm
  expect 1 check --grant npm-policy.json coast/atlas 789 npm extra
  cp wax.json single.json
  sed 's/"package": "@coast\/atlas"/"package": "", "packages": ["@coast\/atlas", "@coast\/map"]/' single.json > wax.json
  sed 's/"package": "@coast\/atlas"/"package": "", "packages": ["@coast\/map", "@coast\/atlas"]/' npm-policy.json > group.json
  expect 0 check stable 2.0.0 --grant group.json coast/atlas 789 npm
  grep -q '"package":"","packages":\["@coast/atlas","@coast/map"\]' out
  expect 1 check --grant npm-policy.json coast/atlas 789 npm
  grep -q 'No matching grant' err
  sed 's/@coast\/map/@coast\/other/' group.json > renamed.json
  expect 1 check --grant renamed.json coast/atlas 789 npm
  sed 's/"latest": true/"latest": true, "initialVersion": "0.1.0"/' wax.json > first.json
  cmp -s wax.json first.json && exit 1
  mv first.json wax.json
  expect 1 check --grant group.json coast/atlas 789 npm
  grep -q 'Pair initialVersion with firstRelease' err
  sed 's/"path": ""/"path": "", "firstRelease": true/' group.json > first.json
  expect 0 check --grant first.json coast/atlas 789 npm
  grep -q '"tag":"v0.1.0"' out
  mv single.json wax.json
  status=0
  ./wax check 1</dev/null || status=$?
  [[ $status == 2 ]]
  [[ ! -e $GITHUB_OUTPUT && ! -e binding.json && ! -e notes.md ]]
  printf '%s\n' '{"version":1,"tracks":[]}' >wax.json
  expect 1 check
  grep -q wax.json err
  rm wax.json
  expect 1 check
  grep -q 'not found' err
)
