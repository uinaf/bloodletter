#!/usr/bin/env bash
set -euo pipefail

# Run against private copies. A failed install must neither extract Wax
# nor add a directory to the runner's search path.
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
unset GH_TOKEN GITHUB_TOKEN
export GH_CONFIG_DIR="$scratch/gh" GH_NO_UPDATE_NOTIFIER=1
export RUNNER_OS=Linux RUNNER_ARCH=X64
archive=(setup/pinned/wax-*-linux-x64.tar.gz)
[[ ${#archive[@]} == 1 && -f ${archive[0]} ]]
grep -Fx "file=${archive[0]##*/}" setup/pinned/install.sh
for fault in archive roots signature release; do
  export RUNNER_TEMP="$scratch/$fault"
  export GITHUB_ACTION_PATH="$RUNNER_TEMP/action" GITHUB_PATH="$RUNNER_TEMP/path"
  mkdir "$RUNNER_TEMP"
  cp -R setup/pinned "$GITHUB_ACTION_PATH"
  case $fault in
    archive) echo bad >> "$GITHUB_ACTION_PATH/${archive[0]##*/}" ;;
    roots) echo bad >> "$GITHUB_ACTION_PATH/roots.jsonl" ;;
    signature)
      jq '.dsseEnvelope.signatures[0].sig = "AAAA"' setup/pinned/build.json > "$GITHUB_ACTION_PATH/build.json"
      ;;
    release) ;; # Valid local proof, but no credential for the live check.
  esac
  if bash "$GITHUB_ACTION_PATH/install.sh"; then
    echo "unexpected success: $fault" >&2
    exit 1
  fi
  test ! -s "$GITHUB_PATH"
  test -z "$(find "$RUNNER_TEMP" -name wax -print)"
done
