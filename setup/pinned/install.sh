#!/bin/bash
set -euo pipefail
start=$(date +%s%3N)
[[ $RUNNER_OS/$RUNNER_ARCH == Linux/X64 ]]
dir=$(mktemp -d "$RUNNER_TEMP/wax.XXXXXXXX")
cd "$dir"
archive=("$GITHUB_ACTION_PATH"/wax-*-linux-x64.tar.gz)
file=${archive[0]##*/}
version=${file#wax-}
version=${version%-linux-x64.tar.gz}
digest=be36ff062a190fcb6c5f0d5888f1c377b43d2d0ac1f44b9d61b55a02184333ae
commit=d2219c1db5d0ce56b04ce93587d4bdca805208a5
cp "$GITHUB_ACTION_PATH/$file" "$GITHUB_ACTION_PATH/roots.jsonl" "$GITHUB_ACTION_PATH/build.json" .
echo "$digest  $file" | sha256sum --check
echo "b751601b8a079b8cbacff365715fa4f4dd769f90aed105cf517debc3903fcd91  roots.jsonl" | sha256sum --check
timeout 30s env -u GH_TOKEN -u GITHUB_TOKEN gh attestation verify "$file" -R uinaf/wax --bundle build.json --custom-trusted-root roots.jsonl \
  --source-digest "$commit" --source-ref refs/heads/main \
  --signer-workflow uinaf/wax/.github/workflows/release.yml --format json |
  jq -e 'length==1 and (.[0].verificationResult.signature.certificate |
    .sourceRepositoryIdentifier=="1512845677" and .sourceRepositoryOwnerIdentifier=="261665463")' >/dev/null
local_done=$(date +%s%3N)
timeout 90s gh release verify-asset "v$version" "$file" -R uinaf/wax --format json |
  jq -e --arg digest "$digest" --arg commit "$commit" --arg file "$file" --arg tag "v$version" '
    .verificationResult.statement |
    .predicateType=="https://in-toto.io/attestation/release/v0.2" and
    .predicate.repository=="uinaf/wax" and .predicate.tag==$tag and
    .predicate.repositoryId=="1512845677" and .predicate.ownerId=="261665463" and
    .predicate.databaseId=="506633852" and
    any(.subject[]; .uri=="pkg:github/uinaf/wax@\($tag)" and .digest.sha1==$commit) and
    any(.subject[]; .name==$file and .digest.sha256==$digest)' >/dev/null
live_done=$(date +%s%3N)
mkdir bin
tar xzf "$file" -C bin wax
echo "$dir/bin" >> "$GITHUB_PATH"
echo "wax_setup_ms=$(( $(date +%s%3N) - start )) local_ms=$((local_done-start)) live_ms=$((live_done-local_done))"
