# bloodletter

An experimental GitHub release inspector and recovery simulator written in [Blood](https://github.com/anomalyco/blood).

**GitHub access is read-only.** The simulator sends tag, draft, upload and publication requests to a local Unix socket. There is no release workflow.

## Build and test

Use [mise](https://mise.jdx.dev/), Clang 16 or newer, `curl` and `shasum` on Linux or macOS.

```sh
mise trust
mise install
mise run verify
```

`mise run build` produces `./bloodletter`. Verification runs the Blood tests and exercises the binary against simulated GitHub responses. Node, Bun and Tear are test tools. CI uses synthetic asset bytes and needs no publication credentials.

For the optional read-only trial, install Python 3 and authenticate [GitHub CLI](https://cli.github.com/) with read access to the two fixture repositories. Run `mise run live` to verify historical release signatures, build provenance, stored hashes and workflow histories. The trial downloads archives into `test/inputs/` without executing them.

## Inspect a release

Run `bloodletter inspect` in a fresh private directory containing a trusted `verified.json`. It needs `repo`, a stable `tag`, the full commit `sha`, and an `assets` array of `{name, digest}` objects. Include every asset and prefix each SHA-256 digest with `sha256:`. See [the live trial](test/live/live.py) for an example.

The inspector checks lightweight tags, immutable releases and `.tar.gz` provenance from `release.yml` on `main`. It downloads the release to `received/`. Only `{"state":"complete"}` exits successfully. It expects the caller to supply an independently verified plan.

## Recovery boundary

The [simulator](test/lab.ts) assumes one serialized publisher and a stable run ID. [`deliver`](github.blood) can start on the first attempt. On attempts 2–9, [every prior attempt](history.blood) must have failed with the sole `publish` job explicitly skipped. Missing or ambiguous evidence forces read-only reconciliation. A partial draft may need manual recovery.

The low-level `resume` test deliberately demonstrates a duplicate request when both release reads are stale. The [delivery tests](test/delivery.ts) check that the workflow entry point avoids that retry. Keep these commands confined to the test harness.
