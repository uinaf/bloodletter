Run Blood commands one at a time within each package. They share a store.
Use `blood guide` for syntax and laws, `blood guide std` for signatures and `blood guide list` for other topics.
While editing Blood, run `blood test`. Finish with `blood check` then `blood test`.
Before pushing, run [`mise run verify`](README.md#build-and-test).
Test recovery with the compiled CLI on the [local socket](test/lab/README.md).
Keep `mise run live` opt-in and read-only.

Only the [release workflow](.github/workflows/release.yml) may run `publish-track` against GitHub.
Never move a release tag or replace a draft.
