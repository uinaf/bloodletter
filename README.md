![wax · a vampire biting a sealed letter](https://uinaf.dev/og/banner/wax.png)

# wax

Wax plans, publishes and verifies software releases. It’s a command-line tool
written in [Blood](https://github.com/anomalyco/blood).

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

The project declares what to release in [`wax.json`](#project-release-tracks).
The credential owner pins the [operations it allows](#check-an-owner-grant)
in a trusted workflow. Wax checks the request against those grants before
the publisher can use a credential.

```text
Project                          Credential owner
wax.json                         authority.json
    │                                  │
    ▼                                  ▼
Release intent ────────► Wax ◄──── Approved operations
                          │
                     Bound plan
                          │
                  Trusted publisher
                          │
                Independent inspection
                          │
                  Verified delivery
```

For example, changing the npm package name in `wax.json` stops publication
until the owner approves that name. After an upload, inspection compares
the registry archive with the tested bytes and verifies its provenance.

## Project release tracks

For opt-in planning, put `wax.json` at the repository root. Associate
[`wax.schema.json`](wax.schema.json) with that filename in your editor.
Wax validates the committed file before reading release history.
Write the schema version as the integer literal `1`. Wax rejects `1.0`
and `1e0` even when an editor treats them as equivalent. It also checks
the 64 KiB file limit, duplicate keys, unique track names and prefixes,
pin targets and collisions between expanded filenames.

```json
{
  "version": 1,
  "tracks": [{
    "name": "stable",
    "prefix": "v",
    "preset": "conventionalcommits",
    "patch": ["build"],
    "preOne": true,
    "latest": true,
    "title": "{tag}",
    "notes": "commits",
    "manifest": "SHA256SUMS",
    "assets": ["tool-{version}.zip"],
    "package": "",
    "destination": ""
  }]
}
```

`wax plan-track stable CHECKOUT` compares GitHub's `wax.json` at the push
SHA with the Git object in the checkout. By default it requires a previous immutable
release. One track may own `latest` and uses `v`. `patch` adds commit types
to the usual fixes and performance changes. Set `literalPatch: true` for
case-sensitive extra types. `noteTypes` defaults to `patch`; use `[]` to
keep the preset’s sections even when an extra type triggers a release.
Breaking notes remain visible. `preOne` turns breaking changes
into minor releases before 1.0.

Secondary tracks use distinct prefixes such as `tools/v`, `latest: false`
and notes containing `{sha}`. In a manual main workflow, `wax bind-version
TRACK VERSION` records the selected version without creating a tag.

Both paths write `binding.json` and `notes.md`. Pass `binding_digest`
separately through the planning job output. In a fresh job, run
`wax check-binding "$DIGEST"` with that output and the two original files.
It checks the source revision, committed configuration and exact notes bytes.
These commands grant no publication or signing authority. Existing writers
still require their original plans. Keep previous plans with their pinned Wax
version for inspection.

### Check an owner grant

Run `wax authorize OPERATION POLICY_DIGEST BINDING_DIGEST` in a trusted
workflow before exposing credentials. The credential owner supplies
`authority.json`, its pinned SHA-256 digest and the requested operation.
Keep all three outside caller control. Use the binding digest from the
planning job. Pass each hash as `sha256:` followed by lowercase hex.

```json
{
  "version": 1,
  "grants": [{
    "repo": "example/project",
    "repositoryId": 42,
    "track": "stable",
    "event": "push",
    "workflow": "build.yml",
    "signer": "example/project/.github/workflows/build.yml",
    "operation": "formula",
    "package": "",
    "destination": "public",
    "target": "example/tap",
    "targetId": 57,
    "path": "Formula/tool.rb"
  }]
}
```

Each repository ID, track and operation has at most one grant. `formula`
and `cask` require a matching destination name in the project track.
Wax checks the caller and target IDs with GitHub. The trusted job must
use the returned target, path and signer for checkout and verification.
For `publish`, `sign`, `empty` and `npm`, leave the destination, target
and path empty and use target ID zero. `npm` requires the exact package
name. `empty` permits an asset-free release and requires an empty signer.

`eligible` only confirms the grant. It does not verify an attestation,
issue a token, stage a file or push a commit. Keep the existing artifact,
origin and signed readback checks in the job that performs the operation.

### Publish a configured GitHub track

Use a clean directory in each job. Pass the original `binding.json` and
`notes.md` as artifacts. Provide `authority.json` independently from the
credential owner. Keep its digest pinned in the trusted workflow.

For a repository without tags or releases, set `"initialVersion": "0.1.0"`
on the latest `v` track and `"firstRelease": true` on its owner-controlled
`push` grant for `publish` or `empty`. Run `wax plan-track stable project
"$POLICY"` with that pinned policy and a full checkout. The first plan uses
the exact version, an empty `previous` and the full history for commit notes.
Without a `firstPolicy` binding or reviewed recovery, the latest-track push
writer requires an older immutable, published stable `v` release in the
inventory before creating a tag. Drafts and prereleases do not qualify.

Enable immutable releases, protect tags and serialize writers before the
first push. Wax requires a signed main head and checks all tags and releases
again with the writer token, including drafts. Only attempt one can write.
If interrupted, inspect the original run and reconcile any tag or draft.
Remove both opt-ins after onboarding.

1. In the preparation job, put the declared archives and manifest in
   `input/`. For an `empty` grant omit that directory. Run `wax prepare-track
   "$POLICY" "$BINDING"` and retain `verified.json` and the `plan_digest`
   output. Existing v1 tracks can still list `.pin` files in `assets` for
   planning. For publication, map each pin to its archive in `pins`.
   Each entry names a `file` ending in `.pin` and
   an `archive` from the asset list. A pin holds the version, archive SHA-256
   and binary SHA-256 separated by spaces.
2. Name the serialized job `publish`. For a reusable workflow use `publish`
   for both the caller job and the inner writer (`publish / publish`).
   A different job name prevents Wax from proving a skipped writer and
   restricts reruns to inspection. Restore the original inputs and run
   `wax publish-track "$POLICY" "$BINDING" "$PLAN"`. Only this job needs
   write access. Use the repository token. Keep the planning and preparation
   digests in separate job outputs. Before creating a tag on manual dispatch,
   Wax requires both `main` and `verified` to point to the bound source commit.
   The credential owner can replace `verified` by setting `"manualBranch":
   "release-ready"` on a `workflow_dispatch` grant for `publish` or `empty`
   in the pinned `authority.json`. Use a single branch name without slashes,
   distinct from `main`. Neither check can be disabled.
3. After `complete`, run `wax inspect-track "$POLICY" "$BINDING" "$PLAN"`
   with read access. It checks the original plan, title, notes, signed subjects
   and whether GitHub marks this release as latest, as configured.

All three jobs check the same grant and source revision. Never substitute
another policy, binding or plan to recover a draft.

Outside Actions, restore `authority.json`, `binding.json`, `notes.md` and
`verified.json` in a clean directory. Get the three digests independently
from the trusted policy and original job outputs. With read-only `gh` access,
run `wax verify-track "$POLICY" "$BINDING" "$PLAN"`. Wax fetches `wax.json`
at the bound commit, checks the numeric repository ID and downloads assets
to `received/` for digest and archive signer checks. For a superseded release,
append `--historical` to skip only the current `latest` comparison.

### Move past an interrupted configured release

First inspect the original run, tag, draft and uploads. If GitHub published
the release, verify it. Never replay an uncertain write or move a tag.
For an unpublished version, the credential owner can permanently reserve
that version on a `push` grant for a latest `publish` or `empty` track.
Keep the writer serialized and wait for the original run to finish.

1. Retain the original artifacts. In the trusted `authority.json`, add a
   `retirement` object to that grant. Copy `repo`, `tag` and `sha` from
   the original plan. Set `previous` to the last immutable release tag,
   or `""` for an interrupted first release. In that case keep
   `"firstRelease": true` in the grant and the original `initialVersion` in the project. Only
   that version’s tag and optional draft may exist. Set `run` to the
   original run ID as a string, and `plan`, `binding` and
   `policy` to the three original `sha256:` digests. Review the tag target
   and the draft marker against those records before approving the change.
2. Set `id` to the numeric draft ID, or `0` for a tag without a release.
   Set `assets` to the uploaded entries in GitHub order, each with numeric
   `id`, `name`, `state` (`uploaded`) and `digest` (`sha256:` plus hex).
   Use `[]` for no uploads. Stop if an upload is incomplete or ambiguous.
3. Pin the new owner policy independently in the trusted workflow. Give
   the read-only planner `authority.json` and run
   `wax plan-track stable project "$POLICY"`. Use the same pin in preparation,
   publication and inspection. Keep the original policy for historical checks.

Only later release-worthy commits trigger a successor. Its version starts
from the reserved tag and its notes cover all changes since `previous`
(the full history for a first release). The reserved tag and draft stay untouched.
The writer rechecks the predecessor, protected tag and draft inventory
before creating the successor. A missing or changed draft, unexpected
upload or another outstanding version blocks publication. Once a newer
immutable release is latest, the reservation no longer affects planning.
Remove the record in the next owner policy update.

## Install

<details>
<summary>Linux · x64 or ARM64</summary>

Sign in with [GitHub CLI](https://cli.github.com/) (`gh auth login`).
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
)
```

</details>

<details>
<summary>Build from source · macOS or Linux</summary>

With [mise](https://mise.jdx.dev/) and Clang 16 or newer:

```sh
git clone https://github.com/uinaf/wax.git
cd wax
mise trust
mise install
mise run build
```

The build produces `./wax`. Put it on your `PATH` to use it from other directories.

</details>

## Check a release

Sign in with `gh auth login` and keep `shasum` on your `PATH`.

<details>
<summary><code>verify</code> · Check a commit and a list of files</summary>

```sh
wax verify OWNER/REPO TAG COMMIT CHECKSUMS ARCHIVE...
```

Use a fresh private directory. Supply a lightweight tag such as `v1.2.3`, the
full commit SHA, `SHA256SUMS` or `checksums.txt`, and every `.tar.gz` or `.zip` filename.
Actions can pass the filenames as one quoted argument, one per line.

The release must be immutable. Each archive needs a build attestation from
`.github/workflows/release.yml` on `main`.

On `complete`, the downloads are in `received/` and their digests are in
`verified.json`. For releases through v0.9.1, use `uinaf/bloodletter` and the
original filenames. The signatures bind those names.

</details>

<details>
<summary><code>inspect</code> · Compare a release with a trusted build</summary>

Run `wax inspect` in a fresh directory with the build's [`verified.json`](packaging/archive.blood).
It compares the downloads with the digests in that file.

The plan needs `repo`, `tag`, `sha` and an `assets` array. Give each file a `name`
and a `digest` starting with `sha256:`. Include the checksum file.

</details>

<details>
<summary><code>inspect-npm</code> · Check the package tagged <code>latest</code></summary>

Run `wax inspect-npm` in a fresh directory with the tested `payload/package.tgz`
and the [publishing job's environment](https://github.com/uinaf/.github/blob/v4.18.0/.github/workflows/publish-npm.yml#L90-L95).

Use `GITHUB_REPOSITORY`, `GITHUB_REF` and `GITHUB_SHA` from the caller.
Set `SIGNER_SHA` to the reusable workflow's commit and `DIGEST` to the
tarball's SHA-512 digest in lowercase hex. For example, a patch release
from `v1.2.3` uses `PREVIOUS=v1.2.3` and `VERSION=1.2.4`.

For historical checks without a policy and binding, the package name must
match `@owner/repo` in lowercase and the caller must be
`.github/workflows/release.yml`. Only `uinaf/react-json-logic` must use the
unscoped name `react-json-logic` and `.github/workflows/ci.yml`.

This checks the Git tag, registry tarball and signed provenance. It doesn't publish to npm.

If evidence is still pending after 12 reads of the registry metadata,
Wax returns `reconcile`. The delays total 240 seconds, plus request time.
Check stderr for the last pending step:

| Step | What Wax still needs |
| --- | --- |
| `metadata` | A registry record for the expected version and `latest` tag |
| `tarball` | The archive at the verified registry URL |
| `provenance` | An attestation for the tested archive |

If the upload succeeded and inspection timed out, rerun just the inspection
job in the original run. Its downstream GitHub job can then check the same
archive and finish the release. Never repeat an uncertain upload.

</details>

<details>
<summary><code>reserve-npm</code> · <code>decide-npm</code> · <code>finalize-npm</code></summary>

Keep the tag, npm upload, inspection and GitHub release in separate jobs.
Give only the tag and GitHub release jobs `contents: write`. Both require
the original Actions push context and the `inspect-npm` environment.

For a workspace, set `packageDirectory` to the directory containing the
package manifest, for example `modules/fern`. Omit it for the repository
root. Only npm tracks accept this field. The packaging job must reject
symlinks that would redirect the manifest outside the checkout.

For publication, pass `"$POLICY" "$BINDING"` to `reserve-npm`,
`decide-npm`, `inspect-npm` and `finalize-npm`. Restore `binding.json` and
`notes.md` under `payload/` in every job and supply `authority.json` from
the trusted workflow revision. Keep the original `NOTES_DIGEST` and
`SIGNER_SHA` job inputs. The owner grant binds the package, caller workflow
and provenance signer. The project supplies the release title.

Without those arguments, `decide-npm` can confirm an existing publication
(`complete`) but never returns `eligible`. `reserve-npm` and `finalize-npm`
require both arguments.

Run `wax reserve-npm "$POLICY" "$BINDING"` before uploading. It checks the previous release,
commit signature, registry and main branch. A newer main returns `superseded`.
Only `reserved` permits the next job. Wax appends `attempt` to `GITHUB_OUTPUT`
only when it creates the tag and verifies its target.

Run `wax decide-npm "$POLICY" "$BINDING"` on a serialized main push after reserving the tag.
Use the same archive and environment as `inspect-npm`. Keep the caller’s
`GITHUB_EVENT_NAME`, `GITHUB_RUN_ID` and `GITHUB_RUN_ATTEMPT`. Set
`RESERVED_ATTEMPT` from the tag job that created the tag in this run.
If `reserve-npm` finds an existing tag, it returns `reconcile`. Stop there.

On success, Wax appends `state` to `GITHUB_OUTPUT`. Only `eligible` permits
the step named `Publish tested npm archive` to run. `complete` means the
registry already lists the tested digest. Run `inspect-npm` after either path.

Attempts 2–9 can reuse an earlier reservation only when every prior attempt
explicitly skipped the npm job or its upload step. Wax reads public Actions
history without credentials. Private or unavailable history makes retries
read-only. Wax waits up to 180 seconds between registry checks in total.
On any nonzero exit, stop without uploading.

After independent inspection, run `wax finalize-npm "$POLICY" "$BINDING"` with `payload/notes.md`
and the planner’s `NOTES_DIGEST`. Wax checks the archive and npm provenance
again, then publishes the notes and verifies the immutable release signature.
On retries, each GitHub writer needs proof that its job or named write step
skipped on every prior attempt. Preserve the original run and artifacts.
If a tag exists without a reservation output, stop and reconcile it manually.

</details>

<details>
<summary><code>inspect-ghcr</code> · Check container tags before pinning an image</summary>

Use `gh` with package read access for the organization. Supply the digest from
the build and the tags that must still identify it:

```sh
wax inspect-ghcr example/tool "$DIGEST" "$VERSION" "sha-$GITHUB_SHA"
```

Only `complete` confirms the tag mapping in GitHub Container Registry. A tag on
another digest returns `conflict`. Missing tags get 30 seconds of backoff before
`reconcile`. The same retry budget covers timeouts and HTTP 502–504.
An inaccessible package (including HTTP 404) or rate limit stops the check
with `unresolved`. Check package visibility, access and any retry deadline.
After a tag move, compare the original build and repeat the read before
pinning by digest. This command doesn't run the image or check the deployment.

</details>

## Publish from GitHub Actions

<details>
<summary><code>plan-track</code> · Select a release from a full checkout</summary>

Run `wax plan-track stable project` for the `stable` track in `wax.json` on
a push to `main`. Check out the caller at `project` with full history and tags.
Give `gh` read access to the repository. Wax reads the Actions repository,
SHA, event, ref and attempt. It checks the latest immutable release, its tag,
and ancestry against `origin/main`.

On `planned`, save `notes.md`, `binding.json` and the `previous`, `version`,
`notes_digest` and `binding_digest` step outputs. Check the binding after
packaging. On `skip`, leave downstream jobs idle.
On `reconcile`, inspect the original run and tags. A full rerun of a tagged
commit cannot recreate the original artifacts.

Planning stops at outstanding tags. Only the credential owner can
[reserve a configured version](#move-past-an-interrupted-configured-release).

Put `BREAKING CHANGE:` before any Git metadata. A line like `- see docs -`
starts a metadata block in the shared parser. Indent examples such as
`  Example: rename oldKey to newKey` inside a breaking note. An unindented
`Example:` starts a trailer and ends the note.

</details>

<details>
<summary><code>plan-version</code> · Preview a version offline</summary>

Use the [offline example](#wax). Pass commits since the last stable tag,
newest first, with full hashes and messages. Both `planned` and `skip` exit successfully.
Choose `angular` or `conventionalcommits`. Use `semver` for standard bumps,
`cli` for minor bumps on breaking changes below 1.0, or `app` for standard
bumps plus patches on refactors.

Use this preview for comparisons only. It trusts the supplied history and tag.
It returns `conflict` for GPG log output and metadata blocks such as `-tag-`.
Use `plan-track` to check Git history before selecting a release.

To compare Markdown, use `wax plan-notes conventionalcommits semver v1.2.3 org/project 2026-12-27`
with the same input. The result includes `notes` when a version is planned.
To include extra commit types, append a comma-separated list such as
`chore,build,refactor`. This affects only the Markdown. The repository
argument supplies the link destination.
Skip directives affect version selection only. Use the same date as the workflow
when comparing output. Sorting and Markdown links can differ outside the tested histories.

</details>

<details>
<summary><code>prepare</code> · Check local archives for historical inspection</summary>

Put the tested archives and checksum file in `input/`. Run this in the parent directory:

```sh
wax prepare OWNER/REPO TAG COMMIT CHECKSUMS ARCHIVE...
```

Use the same arguments as `verify`. `prepare` checks the filenames and hashes
locally and writes `verified.json`. It leaves the archives alone.
For new releases use `prepare-track` with the owner policy and binding.

</details>

<details>
<summary><code>prepare-workflow</code> · Prepare historical workflow records</summary>

For historical releases without assets from [uinaf/.github](https://github.com/uinaf/.github)
or the regular [dotfiles](https://github.com/altaywtf/dotfiles) track, use `prepare-workflow`.
In a fresh directory with no `input/`, run:

```sh
wax prepare-workflow uinaf/.github TAG SHA
```

This writes `verified.json` with an empty `assets` array. Keep the original
`notes.md` beside it for `inspect`. Wax checks the exact release body,
immutability, signed source commit and absence of uploaded assets.

For historical native releases, `prepare` accepts `native/vX.Y.Z`, `SHA256SUMS`,
three platform archives and their three `.pin` files. It checks each pin against
the version and archive hash and writes `notes.md`.

</details>

<details>
<summary><code>publish-track</code> · Publish a configured release</summary>

See [Wax's release workflow](.github/workflows/release.yml) for a working example.
Enable immutable releases and protect release tags. Follow the
[configured workflow](#publish-from-github-actions) to restore the original
artifacts and pinned digests from the same run. In the serialized `publish` job,
use a pinned, verified binary and `curl` 8.3+. Never check out the caller in
this job. Set `GH_TOKEN` to the job token with `contents: write`, `actions: read`
and `attestations: read`.

Run `wax publish-track "$POLICY" "$BINDING" "$PLAN"` as its own step.
It writes `state` to `GITHUB_OUTPUT`.
Only `complete` should start inspection and Homebrew updates. If the final read
of `main` sees a newer commit, `superseded` exits successfully without publishing.
A push after that read can still leave the tag on the verified commit.

</details>

<details>
<summary>What if the job stops halfway through?</summary>

Choose **Re-run failed jobs**. Keep the original artifacts. On attempts 2–9,
Wax can publish only if [every earlier attempt](publication/history.blood) failed and
skipped the writer. Otherwise it can only confirm a completed release.

If the writer failed during setup, even before a write, a retry only reads.
If no tag or draft exists, the next eligible push can publish the pending changes.

Wax discards overlapping release pages and starts again at page one. All
visibility checks share three retries (1, 2 and 4 seconds). The publisher
reserves up to 2,400 reads for the release transaction, counting possible
curl retries and download redirects in advance. Before creating a tag it
checks that the observed inventory plus the new draft leaves room for every
upload, both asset checks and all remaining retries at the most expensive step.
History, identity and provenance checks are separate. Inventory growth and
slow requests can still interrupt publication. Wax stops scheduling requests when their timeouts would
reach the five-minute deadline. A rescan never repeats a write.

Look for `phase=publish` in stderr. A response includes the HTTP status and
GitHub request ID when available. A sending line alone leaves the outcome
unknown. Missing logs cannot rule out a request. Never replay an uncertain write.

Compare any tag or draft with the run's `verified.json`. Match the draft ID
to `Draft creation response ID` in the original publisher log. If the response
was lost or the ID differs, stop and escalate. A completed release
must also match the original `notes.md` byte for byte. Never move the tag or
replace uploads. Use `resume` only in the local simulator. It can repeat a request after a stale read.

</details>

<details>
<summary><code>sign-macos</code> and <code>verify-macos</code> · Sign a standalone executable</summary>

Before packaging, use a separate Linux job with a pinned [Quill](https://github.com/anchore/quill).
Give only this step the [signing credentials](distribution/signing.blood).

```sh
wax sign-macos BINARY IDENTIFIER /absolute/path/to/quill
```

Wax signs and notarizes a copy, checks its entitlements, then replaces
the original. After a timeout, check Apple's submission history before retrying.

On macOS, verify the binary against your expected identifier and team before installation:

```sh
wax verify-macos BINARY IDENTIFIER TEAM_ID
```

</details>

<details>
<summary><code>tap</code> · Prepare a Homebrew formula or cask update</summary>

After `verify`, run `wax tap /path/to/Formula/tool.rb` in the same directory.
Use the [recall or git-ship layout](https://github.com/uinaf/homebrew-tap/tree/main/Formula)
for macOS ARM64, Linux ARM64 and Linux x64.

For [slopwake](https://github.com/uinaf/homebrew-tap/blob/main/Casks/slopwake.rb),
pass `Casks/slopwake.rb`. The proposal in `proposal/Casks/slopwake.rb` changes
only the version and universal ZIP digest.

If the release is newer, test `proposal/Formula/tool.rb` before pushing it to
the tap. A matching or newer formula produces no file. Different hashes for
the same version stop the update.

For a main push, restore the original binding and notes, supply `VERSION`
and the pinned owner policy, and pass `"$POLICY" "$BINDING"` after each
`formula` subcommand. The grant must allow `Formula/<repository>.rb` in the
exact target repository. The stable track supplies the checksum manifest
and three platform archives.

Run `wax formula prepare "$POLICY" "$BINDING"` against a clean `homebrew-tap`
checkout. Audit and install the proposed formula on macOS.
`wax formula stage "$POLICY" "$BINDING"` verifies the release again and stages
only the audited bytes. An unrelated tap update can proceed. A changed
formula stops the push unless it already matches or is newer.

After the signed push, `wax formula readback "$POLICY" "$BINDING"` checks the parent, path and
blob. If the reply is lost, re-run failed jobs. Wax checks the signed history
for an existing update before the workflow installs from the tap.

The [primary](https://github.com/uinaf/homebrew-wax-canary),
[secondary](https://github.com/uinaf/homebrew-wax-canary-secondary) and
[cross-owner](https://github.com/altaywtf/homebrew-wax-canary) canary taps
can dispatch `formula.yml` on main to check the latest immutable `uinaf/wax-canary` release.
The tap and CLI have different commits. Wax resolves the CLI tag before
verifying the archives. It checks that the signed review commit is reachable
from the isolated tap’s `wax-review` branch. Production formula and cask
updates require the signed commit on `main`.

For a single ZIP, use `wax cask` with the same steps and digests. The
owner grants `Casks/<repository>.rb`. The cask token and app name match
the repository name. Its URL must use the declared ZIP name, with
`#{version}` in place of `{version}`. Keep the first five lines in this
order, including the blank line before `url`. For `forge/desk` with
`Desk-{version}.zip`:

```ruby
cask "desk" do
  version "1.3.0"
  sha256 "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

  url "https://github.com/forge/desk/releases/download/v#{version}/Desk-#{version}.zip"
  app "desk.app"
end
```

Use `wax cask prepare "$POLICY" "$BINDING"` for a configured cask. The older `wax tap`
command reads a plan without grants and cannot restore cask authority.

On push, run `wax formula route "$POLICY" "$BINDING"` before checkout.
Isolated tap dispatch uses `wax formula route "$REVIEW_POLICY"`. Both write `destination`, `tap` and
`writer` to `GITHUB_OUTPUT`. [Formula routes](distribution/formula.blood)
check the caller's repository ID, event and workflow. Every step verifies
the destination name and repository ID against GitHub.
The checkout must have one HTTPS `origin` for that destination and the
same push URL. Callers cannot select a destination. [The delivery test](distribution/formula_tests.blood)
uses separate local taps for two synthetic owners. It requires Git with SSH
signing support and `ssh-keygen`. Each tap accepts its own disposable test
key and rejects the other signer before creating a branch.

For isolated reviews the credential owner pins the SHA-256 digest of
`release/formula-reviews.json` in the trusted workflow tools. Pass that same
`sha256:…` digest to `formula prepare`, `formula stage` and `formula readback`.
The file is an array of grants, for example:

```json
[
  {"source":"forge/mill","sourceId":12,"target":"coast/homebrew-tools","targetId":34,"path":"Formula/mill.rb"}
]
```

Only the target's `formula.yml` dispatch on `main` may use that grant.
Wax checks both repository identities against GitHub and requires the exact
source formula path. The review branch is always `wax-review`. For read-only
push inspection, `formula route` and `formula readback` accept a pinned
`authority.json` without a binding. Production preparation and staging still
require both digests. Keep the original Wax pin for older workflow runs.

</details>

## Build and test

The required `verify` job runs on every PR. A merge that changes only this
README, `AGENTS.md` or the lab and first-release READMEs gets a Git whitespace
check. Other PRs run `mise run verify:fast` for package checks, lint and
unit tests. They also run `mise run recovery` against the compiled CLI for
interrupted GitHub writes, npm inspection and Homebrew delivery. Changes
confined to the documentation above and the separate `packaging`, `test/first`
and `test/live` packages skip this extra step. If the merge comparison is
uncertain, both checks run.

Pushes to `main` and manual runs use the full suite. Both release
architectures must pass the compiled recovery lab before packaging.

From a [source checkout](#install), run `mise run verify`. The tests use a local
Unix socket, `zip`, `/usr/bin/curl` 8.3 or newer and `/usr/bin/shasum`. They need no
GitHub credentials.

Run `mise run planner` to check [generated histories](test/lab/planner.blood)
with local Git, a fixed date and simulated GitHub reads. See the
[lab guide](test/lab/README.md) for timings and negative controls.

For a read-only check against GitHub, sign in with `gh auth login` and run `mise run live`. It downloads
[historical releases](test/live/live.blood) into `test/inputs/` without running them.
