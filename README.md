![bloodletter — verify GitHub releases and rehearse recovery.](https://uinaf.dev/og/banner/bloodletter.png)

# bloodletter

Publish tested CLI archives and verify immutable GitHub releases with [Blood](https://github.com/anomalyco/blood).

## Install on Linux

Download the [latest release](https://github.com/uinaf/bloodletter/releases/latest) for x64 or ARM64.
With [GitHub CLI](https://cli.github.com/) authenticated, run this in an empty directory. Set `arch=arm64` for ARM64.

```sh
(
  set -e
  export GH_REPO=uinaf/bloodletter
  arch=x64
  tag=$(gh release view --json tagName --jq .tagName)
  archive="bloodletter-${tag#v}-linux-$arch.tar.gz"
  gh release download "$tag" --pattern "$archive"
  gh release verify "$tag"
  gh release verify-asset "$tag" "$archive"
  gh attestation verify "$archive" -R "$GH_REPO" --signer-workflow "$GH_REPO/.github/workflows/release.yml" --source-ref refs/heads/main
  tar -xzf "$archive"
)
```

Keep `gh` and `shasum` on `PATH` when running `./bloodletter`.

## Build and test

Use [mise](https://mise.jdx.dev/) and Clang 16 or newer on Linux or macOS.
The socket tests use `/usr/bin/curl` 8.3 or newer and `/usr/bin/shasum`.

```sh
mise trust
mise install
mise run verify
```

`mise run build` produces `./bloodletter`. Verification exercises the compiled binary against a local Unix socket without GitHub credentials.

For the optional read-only trial, authenticate [GitHub CLI](https://cli.github.com/) and run `mise run live`. It downloads historical archives into `test/inputs/` without executing them.

## Inspect a release

To verify a release from its expected source and filenames, start in an empty private directory:

```sh
bloodletter verify uinaf/bloodletter v0.2.0 5d6a519d627f7f14af8b7e9fe8388357e4efbf59 \
  SHA256SUMS bloodletter-0.2.0-linux-arm64.tar.gz bloodletter-0.2.0-linux-x64.tar.gz
```

For Actions, pass the archive names as one quoted argument with one name per line.
`verify` checks the signed source, exact asset set, downloaded bytes, checksum rows and archive provenance.
Use its `verified.json` only after a successful exit.

Run `bloodletter inspect` in a fresh private directory containing a trusted `verified.json`. It needs `repo`, a stable `tag`, the full commit `sha`, and an `assets` array of `{name, digest}` objects. Include every asset and prefix each SHA-256 digest with `sha256:`. See [the live trial](test/live/live.blood) for an example.

The inspector checks lightweight tags, immutable releases and `.tar.gz` provenance from `release.yml` on `main`. It matches the signed commit and every signed asset against the plan, then downloads the release to `received/`. Only `{"state":"complete"}` exits successfully. It expects the caller to supply an independently verified plan.

## Sign a standalone macOS executable

Use a dedicated Linux signing job with a pinned [Quill](https://github.com/anchore/quill) executable.
Supply the [Quill credentials](signing.blood) only to `bloodletter sign-macos BINARY IDENTIFIER /absolute/path/to/quill`.
The command signs and notarizes a copy, then replaces the input after checking the signature and entitlements.
If notarization times out, check Apple’s submission history before retrying.

On macOS, run `bloodletter verify-macos BINARY IDENTIFIER TEAM_ID` before installation tests.
Supply the expected identifier and Apple team from trusted configuration.

## Inspect an npm publication

Run `bloodletter inspect-npm` in a fresh private directory containing the tested `payload/package.tgz`.
Pass the [publisher’s environment](https://github.com/uinaf/.github/blob/v4.10.0/.github/workflows/publish-npm.yml):
`GITHUB_REPOSITORY`, `GITHUB_SHA`, `GITHUB_REF`, `SIGNER_SHA`, `PREVIOUS`, `VERSION` and `DIGEST`.
`DIGEST` is the lowercase SHA-512 hex digest. `PREVIOUS` includes the `v` prefix and `VERSION` omits it.
The command checks the current `latest` version, downloaded bytes, tag and provenance. It never publishes.

## Prepare a Homebrew update

After `verify` succeeds, run `bloodletter tap /path/to/Formula/tool.rb` in the same directory.
For a newer release, it writes `proposal/Formula/tool.rb` with updated archive URLs and hashes.
An equal or newer formula produces no file. A checksum conflict at the same version fails.
Test the proposed formula before pushing it to the tap. Only the three-platform layout used by
[recall and git-ship](https://github.com/uinaf/homebrew-tap/tree/main/Formula) is supported.

## Publish from GitHub Actions

Run `bloodletter publish` once in a serialized `publish` job in `.github/workflows/release.yml` on a push to `main`.
Use a pinned binary from an earlier verified release. Never check out the caller in the writer job.
Supply `GH_TOKEN` from the job token with `contents: write`, `actions: read` and `attestations: read`.
Enable immutable releases and protect release tags. Use a fresh private directory containing:

- `verified.json` from the same run, in the [inspection format](#inspect-a-release).
- `input/` with the tested `.tar.gz` archives and one `SHA256SUMS` or `checksums.txt` file.
- `notes.md` with the release notes.

Use the [shared publisher](https://github.com/uinaf/.github#publish-cli-archives) only for repositories with fewer than 99 visible releases. The writer needs room for a draft on the first page.

## Recovery boundary

Rerun failed jobs with the original artifacts. A rerun can start publication only when [the history](history.blood) proves every earlier attempt skipped the writer. Otherwise it can only confirm a complete release.

If publication stops after tag creation, inspect the tag, draft and original run artifacts before proceeding. Never move the tag or replace assets. Keep `resume` in the local simulator: stale reads can cause duplicate requests.
