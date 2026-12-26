![bloodletter — verify GitHub releases and rehearse recovery.](https://uinaf.dev/og/banner/bloodletter.png)

# bloodletter

An experimental GitHub release inspector and recovery simulator written in [Blood](https://github.com/anomalyco/blood).

`inspect` reads GitHub releases. `publish` writes from a trusted GitHub Actions job. All simulation commands use a local Unix socket.

## Install on Linux

Download the [latest release](https://github.com/uinaf/bloodletter/releases/latest) for x64 or ARM64.
With [GitHub CLI](https://cli.github.com/) authenticated, run this in an empty directory. Set `arch=arm64` for ARM64.

```sh
export GH_REPO=uinaf/bloodletter
arch=x64
tag=$(gh release view --json tagName --jq .tagName)
archive="bloodletter-${tag#v}-linux-$arch.tar.gz"
gh release download "$tag" --pattern "$archive"
gh release verify "$tag"
gh release verify-asset "$tag" "$archive"
gh attestation verify "$archive" -R "$GH_REPO" --signer-workflow "$GH_REPO/.github/workflows/release.yml" --source-ref refs/heads/main
tar -xzf "$archive"
```

Keep `gh` and `shasum` on `PATH` when running `./bloodletter`.

## Build and test

Use [mise](https://mise.jdx.dev/), Clang 16 or newer, Python 3, `curl` 8.3 or newer and `shasum` on Linux or macOS.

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

## Publish from GitHub Actions

Run `bloodletter publish` once in a serialized `publish` job in `.github/workflows/release.yml` on a push to `main`.
Use a pinned binary from an earlier verified release. Never check out the caller in the writer job.
Supply `GH_TOKEN` from the job token with `contents: write`, `actions: read` and `attestations: read`.
Enable immutable releases and protect release tags. Use a fresh private directory containing:

- `verified.json` from the same run, in the [inspection format](#inspect-a-release).
- `input/` with the tested `.tar.gz` archives and one `SHA256SUMS` or `checksums.txt` file.
- `notes.md` with the release notes.

The publisher checks provenance and hashes, reserves the tag, uploads the draft and downloads every asset before publication.
It stops at 100 visible releases. After an ambiguous write, rerun only failed jobs with the original artifacts. A rerun can confirm an immutable release. It never replaces a draft, moves a tag or repeats an upload.

## Recovery boundary

The [simulator](test/lab.ts) and [publisher](github.blood) assume one serialized publisher and a stable run ID. On attempts 2–9, [every prior attempt](history.blood) must have failed with the sole `publish` job explicitly skipped. Missing or ambiguous evidence forces read-only reconciliation. A partial draft may need manual recovery.

The low-level `resume` test deliberately demonstrates a duplicate request when both release reads are stale. The [delivery tests](test/delivery.ts) check that the workflow entry point avoids that retry. Keep these commands confined to the test harness.

## Releasing bloodletter

The [release workflow](.github/workflows/release.yml) plans stable versions from Conventional Commits on `main`. It tests each Linux archive and attests both builds. GitHub CLI reserves the tag, uploads a draft and compares its downloads before publishing. Two read-only jobs check the immutable release, including one running the packaged inspector.

If publication stops after tag creation, inspect the tag, draft and original run artifacts before proceeding. Never move the tag or replace assets. Rerun failed inspection jobs independently of publication.
