# Historical CLI canary bootstrap

This records the one-time `wax-canary` v0.1.0 release. The caller
[retired this workflow](https://github.com/uinaf/wax-canary/pull/7).
The helper now accepts only `inspect`. It cannot plan or apply writes.
For a new project, follow the [configured first release](../../docs/reference.md#publish-a-configured-github-track).

The [immutable release](https://github.com/uinaf/wax-canary/releases/tag/v0.1.0)
used the [original helper](https://github.com/uinaf/wax/tree/dc9b1044c1c82167f900a232a0435efe077f914a/test/first).
Keep the original inputs and responses for inspection. Never repeat the writes.

Build with `mise run first`. Put the original Linux and notarized Mac archives and combined `SHA256SUMS` in `original/`. Set `LINUX_SHA` and `MAC_SHA` from the archive checks and `SUMS_SHA` from the manifest check. `test/first/.blood/first inspect` checks all three files without credentials.

The original workflow recorded an intent before each write on attempt one.

| Phase | Evidence before writing |
| --- | --- |
| `draft` | Empty inventories, protected head and exact source |
| `tag` | Returned draft ID, author, notes and target match both reads |
| `linux`, `mac`, `sums` | Exact tag and all preceding uploads |
| `publish` | All asset IDs, names and digests match. Downloaded bytes match the tested inputs. |

For independent verification, compare the original intents with the release list, draft ID, tag and downloaded bytes. See [Wax #40](https://github.com/uinaf/wax/issues/40).
