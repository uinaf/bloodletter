This is a Blood package (`package.blood` + `.blood` files).
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood test` while editing. Finish with `blood check` and `blood test` (both auto-sync disk).
Run [`mise run verify`](mise.toml) before pushing. Run Blood commands in sequence within a package: they share a store.
Test recovery with the compiled binary against the local socket. Keep [`mise run live`](README.md#build-and-test) opt-in and read-only.
Only the [release workflow](.github/workflows/release.yml) may run `publish` against GitHub. Never move a release tag or replace a draft.
