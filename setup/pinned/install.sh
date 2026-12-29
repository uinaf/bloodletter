#!/bin/bash
set -euo pipefail
start=$(date +%s%3N)
[[ $RUNNER_OS/$RUNNER_ARCH == Linux/X64 ]]
dir=$(mktemp -d "$RUNNER_TEMP/wax.XXXXXXXX")
cd "$dir"
file=wax-1.2.0-linux-x64.tar.gz
digest=b210655a79629907d9149e1825cce89ced6c49d22daf8d6e2caa01d15ae195fe
commit=6359d33b1f0cac8ac56e186c53dd626c9856a212
cp "$GITHUB_ACTION_PATH/$file" "$GITHUB_ACTION_PATH/roots.jsonl" "$GITHUB_ACTION_PATH/build.json" .
echo "$digest  $file" | sha256sum --check
echo "b751601b8a079b8cbacff365715fa4f4dd769f90aed105cf517debc3903fcd91  roots.jsonl" | sha256sum --check
timeout 30s env -u GH_TOKEN -u GITHUB_TOKEN gh attestation verify "$file" -R uinaf/wax --bundle build.json --custom-trusted-root roots.jsonl \
  --source-digest "$commit" --source-ref refs/heads/main \
  --signer-workflow uinaf/wax/.github/workflows/release.yml --format json |
  jq -e 'length==1 and (.[0].verificationResult.signature.certificate |
    .sourceRepositoryIdentifier=="1512845677" and .sourceRepositoryOwnerIdentifier=="261665463")' >/dev/null
local_done=$(date +%s%3N)
timeout 90s gh release verify-asset v1.2.0 "$file" -R uinaf/wax --format json |
  jq -e --arg digest "$digest" --arg commit "$commit" --arg file "$file" '
    .verificationResult.statement |
    .predicateType=="https://in-toto.io/attestation/release/v0.2" and
    .predicate.repository=="uinaf/wax" and .predicate.tag=="v1.2.0" and
    .predicate.repositoryId=="1512845677" and .predicate.ownerId=="261665463" and
    .predicate.databaseId=="502713384" and
    any(.subject[]; .uri=="pkg:github/uinaf/wax@v1.2.0" and .digest.sha1==$commit) and
    any(.subject[]; .name==$file and .digest.sha256==$digest)' >/dev/null
live_done=$(date +%s%3N)
mkdir bin
tar xzf "$file" -C bin wax
echo "$dir/bin" >> "$GITHUB_PATH"
echo "wax_setup_ms=$(( $(date +%s%3N) - start )) local_ms=$((local_done-start)) live_ms=$((live_done-local_done))"
