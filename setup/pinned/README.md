# Refresh the pinned Wax action

Update this action **after** an immutable release is available. Its commit
selects one release. The release cannot include its own signed archive.

1. Check the repository and owner IDs, release ID and tag commit against
   GitHub. Download the Linux x64 archive and compare its SHA-256 with the
   published checksums. Run `gh release verify-asset` and `gh attestation
   verify` online with the repository, source commit, `refs/heads/main` and
   `.github/workflows/release.yml` signer pinned as in `install.sh`.
2. Download the archive's attestations with `gh attestation download`.
   Save only the verified SLSA provenance bundle as `build.json`. Refresh
   `roots.jsonl` with `gh attestation trusted-root` and review trust changes
   independently of the artifact. Never use a root supplied by the archive.
3. Replace the old archive, update the pins in `install.sh`, the action
   description and the expected version in the verification workflow and
   setup test. Check that the archive and roots in Git have the reviewed
   hashes. The Ubuntu x64 verification job runs the action and rejection
   tests. Exercise the full action SHA in a read-only canary before rollout.

If any proof fails, keep the previous action pin. A release deletion or a
GitHub API outage can prevent installation even with all files present.
