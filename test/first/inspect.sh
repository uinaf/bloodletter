#!/usr/bin/env bash
set -euo pipefail

first="$PWD/.blood/first"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
mkdir original
linux=wax-canary-0.1.0-linux-x64.tar.gz
mac=wax-canary-0.1.0-macos-arm64.tar.gz
echo linux > "original/$linux"
echo mac > "original/$mac"
(cd original && shasum -a 256 "$linux" "$mac" > SHA256SUMS)
LINUX_SHA=$(awk 'NR==1 {print $1}' original/SHA256SUMS)
MAC_SHA=$(awk 'NR==2 {print $1}' original/SHA256SUMS)
SUMS_SHA=$(shasum -a 256 original/SHA256SUMS | awk '{print $1}')
export LINUX_SHA MAC_SHA SUMS_SHA

"$first" inspect
for verb in plan apply; do
  status=0
  "$first" "$verb" draft 2>error || status=$?
  test "$status" = 2
  grep -qx 'Usage: first inspect' error
done
echo changed > "original/$mac"
status=0
"$first" inspect 2>error || status=$?
test "$status" = 1
grep -qx 'Archive or manifest mismatch' error
