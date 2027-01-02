![wax · a vampire biting a sealed letter](https://uinaf.dev/og/banner/wax.png)

# wax

Wax plans, publishes and verifies software releases. It’s a command-line tool
written in [Blood](https://github.com/anomalyco/blood).

[Install](#install) · [Configure a project](#project-release-tracks) ·
[Recover a release](docs/recovery.md) · [Command reference](docs/reference.md)

What comes after `v1.2.3` if the only change is a fix?
[Install Wax](#install), then run this offline from the directory containing `wax`:

```sh
echo '[{"hash":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","message":"fix: restore"}]' |
  ./wax plan-version conventionalcommits semver v1.2.3
```

```json
{"state":"planned","version":"1.2.4"}
```

Change `fix:` to `docs:` and Wax returns `{"state":"skip"}`.
The preview trusts your input. In [GitHub Actions](#publish-from-github-actions),
Wax checks Git history and the previous release before it writes notes.

## Who can publish a release?

The project lists releases in [`wax.json`](#project-release-tracks). The
credential owner pins [grants](#check-an-owner-grant) in a trusted workflow.
Changing an npm package name blocks publication until the owner approves it.
After upload, Wax checks the archive against the tested bytes and verifies provenance.

## Install

### GitHub Actions · Ubuntu 24.04 x64

Pin [setup/pinned](setup/pinned) to a reviewed full Wax commit SHA.
The action includes the Linux x64 archive and its build attestation. It
checks the build locally and verifies the release with GitHub before adding
`wax` to `PATH`. Each job needs network access and its own read token.

```yaml
permissions:
  contents: read
  attestations: read
steps:
  - uses: uinaf/wax/setup/pinned@<full-commit-sha>
  - run: wax --version
```

The original [setup](setup/action.yml) action still accepts `version` and
`sha256` for callers that select the release separately.

### Linux · x64 or ARM64

These commands require an authenticated [GitHub CLI](https://cli.github.com/).
Run in an empty directory. Set `arch=arm64` for ARM64.

```sh
(
  set -e
  export GH_REPO=uinaf/wax
  arch=x64
  tag=$(gh release view --json tagName --jq .tagName)
  archive="wax-${tag#v}-linux-$arch.tar.gz"
  gh release download "$tag" --pattern "$archive"
  gh release verify "$tag"
  gh release verify-asset "$tag" "$archive"
  gh attestation verify "$archive" -R "$GH_REPO" \
    --signer-workflow "$GH_REPO/.github/workflows/release.yml" \
    --source-ref refs/heads/main
  tar -xzf "$archive" wax
  ./wax --version
)
```

### Build from source · macOS or Linux

With [mise](https://mise.jdx.dev/) and Clang (if yours is too old, Blood names the
version it needs):

```sh
git clone https://github.com/uinaf/wax.git
cd wax
mise trust
mise install
mise run build
```

The build produces `./wax`. Put it on your `PATH` to use it outside the checkout.
See [CLI compatibility](docs/reference.md#cli-compatibility) for the unstamped
version, exit codes and JSON results.

## Project release tracks

Run `wax check` from the directory containing [`wax.json`](docs/reference.md#project-release-tracks).
It works offline. To see the exact filenames for a proposed version, try
`wax check stable 1.1.0` in this repository.

### First GitHub release

The [first release example](examples/first) publishes source and notes with
no binary assets. Try it from a checkout with Wax 1.1 or newer on `PATH`:

```sh
cd examples/first
wax check
wax check --grant authority.json coast/atlas 789 empty
```

Both commands should return `checked` for `v1.3.1`. Change `789` to `790`
to see a refusal. This compares local declarations only.

1. Copy [wax.json](examples/first/wax.json) to your project root. Choose
   `initialVersion` for an empty repository with no tags or releases.
   For a project with an immutable stable release, omit `initialVersion`.
2. Give the credential owner [the sample grant](examples/first/authority.json).
   Replace the example name and ID with the values from
   `gh api repos/OWNER/REPO --jq '[.full_name, .id]'`. Omit `firstRelease`
   if you omitted `initialVersion`. The owner reviews and pins the grant
   in the [shared workflows](https://github.com/uinaf/.github#publish-cli-archives).
3. Enable immutable releases, protect release tags and require signed
   commits on `main`. Copy [build.yml](examples/first/build.yml) to
   `.github/workflows/build.yml`. **Replace both example pins** with the
   same reviewed workflow release containing your grant. The example pin
   cannot authorize a new repository. Keep the matching tag comments for Renovate.
4. On the first intended release push, check that planning, publication
   and inspection pass. Run `gh release verify TAG` for the published tag.
   Remove `initialVersion` and have the owner remove `firstRelease` after
   the first successful release. Update both pins together.

For npm, follow [First npm release](docs/reference.md#first-npm-release).

### Adopt Wax for an existing npm package

The [npm example](examples/npm) assumes a public Vite+ package with an
immutable stable GitHub release, a pnpm lockfile, `.node-version` and a
`verify` script. From `examples/npm`, run:

```sh
wax check --grant npm-authority.json coast/atlas 789 npm
```

Replace the package name in both JSON files. Put `wax.json` in the project
root and `release.yml` under `.github/workflows/`. For an external organization,
the release owner adds the grant with the real repository name and ID to
`release/npm-authority.json` on `main` in the organization’s public `.github`
repository. Restrict edits to release owners. Configure [npm trusted publishing
and the release environment](https://github.com/uinaf/.github#release-an-npm-package)
before enabling the workflow. Keep the filename `release.yml` consistent
in the grant, caller and npm settings.

### Check an owner grant

Before exposing credentials, [check the owner’s grant](docs/reference.md#check-an-owner-grant)
against the bound plan. The project cannot authorize its own signing, publication
or tap updates.

## Publish from GitHub Actions

- [Publish npm packages and verify provenance](docs/reference.md#npm)
- [Update a Homebrew formula or cask](docs/reference.md#homebrew)

### Publish a configured GitHub track

For binaries, start with [Wax’s track](wax.json) and [release workflow](.github/workflows/release.yml).
Follow the [GitHub release steps](docs/reference.md#publish-a-configured-github-track)
for archives or notes only. The project and owner must both approve the first release.

## Check a release

Use the [inspection commands](docs/reference.md#check-a-release) to check
downloaded files against trusted inputs. Keep the original Wax version
and workflow pins for historical releases.

### Move past an interrupted configured release

Preserve the tag, draft and original artifacts. [Identify the last confirmed
operation](docs/recovery.md) before retrying anything. Never replay an
uncertain write.

## Build and test

The `verify` job runs on every PR. For changes limited to the
[listed docs](.github/verify-scope.sh), it checks the merge diff with
`git diff --check`. Other PRs run `mise run verify:fast` and `mise run recovery`.
Changes confined to the listed docs and `packaging`, `test/first` or `test/live`
skip recovery. An uncertain merge comparison runs both. Every PR also runs the
shared scan.

Pushes to `main` and manual verification run the full suite. Each release
architecture must pass it, including the compiled recovery lab, before packaging.
Only the full suite runs the npm group and on-demand trials.

From a [source checkout](#install), run `mise run verify`. The tests use a local
Unix socket, `zip`, `/usr/bin/curl` 8.3 or newer and `/usr/bin/shasum`. They need no
GitHub credentials.

Run `mise run planner` to check [generated histories](test/lab/planner.blood)
with local Git, a fixed date and simulated GitHub reads. See the
[lab guide](test/lab/README.md) for timings and negative controls.

With an authenticated `gh`, run `mise run live` for a read-only check against GitHub. It downloads
[historical releases](test/live/live.blood) into `test/inputs/` without running them.
