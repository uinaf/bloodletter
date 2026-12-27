# First CLI canary release

Use only the [Linux archive](https://github.com/uinaf/wax-canary/actions/runs/52162609023) and [notarized Mac archive](https://github.com/uinaf/wax-canary/actions/runs/52162642881) built from the [same signed source](https://github.com/uinaf/wax-canary/commit/4e19c10e20c2214aae813597e8bc7fdf719bd50c). Verify owner-enforced immutability outside Actions before merging. The [settings endpoint](https://docs.github.com/en/rest/repos/repos#check-if-immutable-releases-are-enabled-for-a-repository) needs administration read access.

Build with `mise run first` in a pinned Wax checkout. In the workspace root, put the full canary checkout at `project/` and the original archives and combined `SHA256SUMS` at `original/`. `test/first/.blood/first inspect` checks all three files without credentials.

Only attempt one of the main push to [the canary](https://github.com/uinaf/wax-canary) may write. Run `plan` and `apply` in the same workspace. Archive each intent before applying it. Keep all responses for subsequent checks.

| Phase | Evidence before writing |
| --- | --- |
| `draft` | Empty inventories, protected head and exact source |
| `tag` | Returned draft ID, author, notes and target match both reads |
| `linux`, `mac`, `sums` | Exact tag and all preceding uploads |
| `publish` | All asset IDs, names and digests match. Downloaded bytes match the tested inputs. |

Stop on any interruption. Compare the original intents with the release list, draft ID, tag and downloaded bytes. Never rerun a write. After publication verify the immutable release and all three assets independently. Track evidence in [Wax #40](https://github.com/uinaf/wax/issues/40).
