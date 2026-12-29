# Historical CLI canary bootstrap

This records the one-time `wax-canary` v0.1.0 release. The caller
[retired this workflow](https://github.com/uinaf/wax-canary/pull/7).
Keep the original inputs for inspection. Never repeat the writes below.
For a new project, follow the [configured first release](../../docs/reference.md#publish-a-configured-github-track).

Use only the tested Linux and notarized Mac archives built by the same protected push. The signed workflow commit must directly follow [the reviewed parent](https://github.com/uinaf/wax-canary/commit/8f4bf7bc53647c5a95fcc77ae2b072465c5b9792). Verify owner-enforced immutability outside Actions before merging. The [settings endpoint](https://docs.github.com/en/rest/repos/repos#check-if-immutable-releases-are-enabled-for-a-repository) needs administration read access.

Build with `mise run first` in a pinned Wax checkout. In the workspace root, put the full canary checkout at `project/` and the original archives and combined `SHA256SUMS` at `original/`. Set `LINUX_SHA` and `MAC_SHA` from the archive checks and `SUMS_SHA` from the manifest check. `test/first/.blood/first inspect` checks all three files without credentials.

Only attempt one of the main push to [the canary](https://github.com/uinaf/wax-canary) may write. Run `plan` and `apply` in the same workspace. Archive each intent before applying it. Keep all responses for subsequent checks.

| Phase | Evidence before writing |
| --- | --- |
| `draft` | Empty inventories, protected head and exact source |
| `tag` | Returned draft ID, author, notes and target match both reads |
| `linux`, `mac`, `sums` | Exact tag and all preceding uploads |
| `publish` | All asset IDs, names and digests match. Downloaded bytes match the tested inputs. |

Stop on any interruption. Compare the original intents with the release list, draft ID, tag and downloaded bytes. Never rerun a write. After publication verify the immutable release and all three assets independently. Track evidence in [Wax #40](https://github.com/uinaf/wax/issues/40).
