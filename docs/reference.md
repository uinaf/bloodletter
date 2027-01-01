# Wax configuration and command reference

[Quick start](../README.md) · [Tracks](#project-release-tracks) ·
[Grants](#check-an-owner-grant) · [Inspection](#check-a-release) ·
[Publication](#publish-from-github-actions) · [Recovery](recovery.md)

## CLI compatibility

`wax --version` prints `wax X.Y.Z` and a newline. An unstamped source build
reports `wax 0.0.0-dev`. Use `wax --help`, `wax -h` or `wax help` for usage.
These commands print plain text. Other commands report a JSON object on
stdout. Read `state` and the fields documented for that command. Diagnostics
go to stderr and their wording can change.

| Exit | Meaning |
| --- | --- |
| 0 | Help, version, `checked`, `planned`, `skip`, `complete`, `superseded`, `reserved`, or `eligible` from `authorize` or `decide-npm`. |
| 1 | Invalid usage, a refusal, unresolved evidence or another unsuccessful command outcome. |
| 2 | Wax could not write help, version, the final state report or the `publish-track` state output. |

Stop on a nonzero exit. A write may already have succeeded. Follow the
[recovery guide](recovery.md) before retrying. A successful exit can also
mean Wax skipped publication.

Within v1, existing commands keep their argument order, documented JSON
fields and types, state meanings and exit behavior. Readers should ignore
additional result fields and stop on unknown states. Wax keeps reading v1
track files and existing v1 bindings. Preserve the original bytes of pinned
artifacts, including whitespace. New commands and optional features can
require a newer reader. Authorization checks still apply on every run.

## Project release tracks

For opt-in planning, put `wax.json` at the repository root. Associate
[`wax.schema.json`](../wax.schema.json) with that filename in your editor.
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

### Check a project offline

```text
wax check [TRACK [VERSION]] [--grant FILE REPO ID OP]
```

Wax 1.1 reads `wax.json` in the current directory. It validates all tracks,
then expands the selected track (default `stable`) at the supplied version
without a `v` prefix. If omitted, the example version is `initialVersion`
or `1.0.0`. This command does not predict the next release.

`checked` includes `track`, the example `tag`, sorted `files` including
the manifest and pins, `package` and `destination`. For npm-only releases, `files` is
empty. With `--grant`, pass an owner policy file, `owner/repo`, numeric
repository ID and operation. Wax checks the track against that grant and
reports its `operation`, caller `workflow` and `event`. These three fields
are empty strings without a grant. Compare the reported caller to your
workflow. Wax does not verify repository identity, policy authenticity,
release history, credentials, signatures or actual files offline.
`checked` never substitutes for `authorize`.
For a [group of npm packages](#name-a-group-of-npm-packages), `package` is
empty and the result adds `packages` with all names.

### Release on demand

By default every push to `main` can release. If `main` moves before Wax
creates the tag, Wax returns `superseded` and expects the newer push to
release both changes.

Some repositories release only when somebody asks, with a
[manual run](#start-a-release-by-hand) or with a commit whose subject starts
with `release:`. There the newer push releases nothing. Set
`"onDemand": true` on the track. Wax then releases the planned commit even
if `main` has newer commits. They wait for the next release.

Just before the tag, Wax checks in this order:

1. The latest release is still the one that the plan follows, and no newer
   `v` tag exists. Otherwise the version or the notes can be wrong.
2. `main` is the planned commit, or GitHub reports `main` as ahead of it
   with that commit as the merge base.

| Wax finds | Result |
| --- | --- |
| Both are true | The release goes ahead. |
| `main` no longer contains the commit | `conflict` |
| A newer release or tag, or this version's tag | `conflict` |
| GitHub does not answer, or the answer is incomplete | `unresolved` |

A refusal exits with 1 and creates no tag. All other checks stay the same.
`publish-track` never returns `superseded` for an on-demand track. A formula or
cask update still does, if a newer release exists by then. `main` can also move
between the last read and the tag. The release then still goes ahead.

- The track must be `latest`. Npm-only tracks cannot use `onDemand`, because
  `reserve-npm` still expects the newest commit.
- Serialize the whole workflow, from the plan to the release. Then a second
  release commit is planned after the first release. Without this, the
  second one is refused if the first release finishes after its plan.
- For the first release, `main` must not move before the plan is ready.
  Otherwise `plan-track` returns `reconcile`. Start a new run.
- The setting is in the release commit. `binding.json` gains a `previous`
  field. The npm commands require the same value in `PREVIOUS`. Every job
  needs a Wax version that knows both. Older versions refuse them.

#### Start a release by hand

An on-demand track can release from a `workflow_dispatch` run on `main`:

```sh
gh workflow run release.yml --ref main
```

Wax releases the commit of that run, `GITHUB_SHA`. Conventional Commits still
give the version. To allow it, set `"event": "workflow_dispatch"` on every
grant of the track: `publish` or `empty`, `npm`, `formula` and `cask`. Each
grant allows one event. The change therefore stops releases from pushes.

| Manual run | Result |
| --- | --- |
| Nothing to release since the last release | `skip`, exit 0, no output |
| On another branch or on a tag | `usage` |
| The grant still has `"event": "push"` | `conflict` |
| No owner policy, or no `onDemand` on the track | `conflict` |
| A grant of the track names this workflow file with another event | `conflict` |
| No grant for the npm package or the `destination` of the track | `conflict` |
| A second run after the first one released the same commit | `skip` |
| A second run that was planned before the first one released the same commit | `complete` with the same notes and files, otherwise `conflict`. It writes nothing. |
| A second run for another commit, planned before the first one released | `conflict` |

Before the tag, Wax makes the checks above. They replace the approval
branch, so an on-demand track refuses a grant with `manualBranch`. Everyone
with write access to the repository can start a run, but only a commit that
is on `main` can be released.

Reruns, npm, Homebrew, `firstRelease` and `retirement` follow the same rules
as on a push. A rerun keeps its event and its commit. Change the grants only
when no release is running or waiting for recovery. Wax pins the policy for
the whole run.

### Plan from a checkout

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

### Name a group of npm packages

A group releases several npm packages with one version, one tag and one
GitHub release. The commands are below in [npm](#npm). The shared
[`publish-npm` workflow](https://github.com/uinaf/.github#release-a-group-of-npm-packages)
runs them.

In the track, leave `package` empty and list the names in `packages`:

```json
"package": "",
"packages": ["@example/core", "@example/cli"]
```

- List 2 to 50 different names. For one package, use `package`.
- Use the `latest` track with the prefix `v`.
- Leave `assets` empty. Omit `packageDirectory`.
- For the first release, see [First npm release](#first-npm-release).

In the owner's `npm` grant, use the same two fields. Other operations
cannot have `packages`. The grant and the track must have the same names.
The order does not matter. Wax refuses a missing, extra or renamed package.

`authorize npm` checks only the grant, so it can return `eligible` for a
group. Its `package` output is then empty. This does not permit an upload.

#### Archives of a group

Put all archives in `payload/`, next to `SHA512SUMS`. That file has one line
per archive, in the format of `sha512sum`: the hash, two spaces and a file
name that ends in `.tgz`. Set `DIGEST` to the SHA-512 of `SHA512SUMS`.

Every npm command first checks the whole group. Wax refuses it if one of
these is not true:

- Each listed archive is present and matches its hash. `payload/` has no
  other archive.
- The archives contain exactly the packages of the track.
- Each package has the release version, `publishConfig.access` set to
  `public` and no other registry.
- No package has `private` set to `true`.
- `repository.url` is `https://github.com/OWNER/REPO`, with or without
  `git+` and `.git`. Upper and lower case must match.
- A package that needs another package of the group uses exactly the release
  version, for example `1.3.0` and not `^1.3.0`. This applies to
  `dependencies`, `optionalDependencies` and `peerDependencies`. An `npm:`
  alias for a package of the group is refused.
- The packages do not depend on each other in a cycle.

A package comes after the packages that it needs. Otherwise Wax keeps the
order of `wax.json`.

### Publish a configured GitHub track

Use a clean directory in each job. Pass the original `binding.json` and
`notes.md` as artifacts. Provide `authority.json` independently from the
credential owner. Keep its digest pinned in the trusted workflow.

This section is for tracks without npm packages. For npm, see
[First npm release](#first-npm-release).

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
   For one checksum file per archive, set `manifest` to `"{archive}.sha256"`
   and list only the archives in `assets` (up to 32, no pins). Each companion
   file contains the lowercase SHA-256, two spaces and the exact filename,
   optionally followed by one LF. Both files are signed release subjects.
2. Name the serialized job `publish`. For a reusable workflow use `publish`
   for both the caller job and the inner writer (`publish / publish`).
   A different job name prevents Wax from proving a skipped writer and
   restricts reruns to inspection. Restore the original inputs and run
   `wax publish-track "$POLICY" "$BINDING" "$PLAN"`. Only this job needs
   write access. Use the repository token. Keep the planning and preparation
   digests in separate job outputs. A track without
   [`onDemand`](#start-a-release-by-hand) can release on manual dispatch only
   with an approval branch. The credential owner sets it, for example
   `"manualBranch": "verified"`, on a `workflow_dispatch` grant for `publish`
   or `empty` in the pinned `authority.json`. Use a single branch name without
   slashes, distinct from `main`. Before the tag, Wax requires both `main` and
   that branch to point to the bound source commit. Without `manualBranch`, Wax
   refuses the grant.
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
An [on-demand](#start-a-release-by-hand) track can use a `workflow_dispatch` grant.
An `npm` grant accepts the same object for an npm-only track after its first
release. See [Skip a stopped npm version](recovery.md#skip-a-stopped-npm-version).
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

## Check a release

Release checks require an authenticated `gh` and `shasum` on your `PATH`.
Wax hashes configuration, notes and policy bytes in private temporary
directories under `/tmp`. It hashes release archives directly.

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

Run `wax inspect` in a fresh directory with the build's [`verified.json`](../packaging/archive.blood).
It compares the downloads with the digests in that file.

The plan needs `repo`, `tag`, `sha` and an `assets` array. Give each file a `name`
and a `digest` starting with `sha256:`. Include the checksum file.

</details>

### npm

<details>
<summary><code>inspect-npm</code> · Check the package tagged <code>latest</code></summary>

Run `wax inspect-npm "$POLICY" "$BINDING"` in a fresh directory with the
tested `payload/package.tgz`, original binding and notes, and the pinned owner
policy. Restore the [inspection job's environment](https://github.com/uinaf/.github/blob/f89458c79eb9485db2f36e3822fdb153c245a831/.github/workflows/publish-npm.yml#L106-L119)
from the original run.

Use `GITHUB_REPOSITORY`, `GITHUB_REF` and `GITHUB_SHA` from the caller.
Set `SIGNER_SHA` to the reusable workflow's commit and `DIGEST` to the
tarball's SHA-512 digest in lowercase hex. For example, a patch release
from `v1.2.3` uses `PREVIOUS=v1.2.3` and `VERSION=1.2.4`.

For historical checks with bare `wax inspect-npm`, the package name must
match `@owner/repo` in lowercase and the caller must be
`.github/workflows/release.yml`. Only `uinaf/react-json-logic` must use the
unscoped name `react-json-logic` and `.github/workflows/ci.yml`.

This checks the Git tag, registry tarball and signed provenance. It doesn't publish to npm.

The following limits apply to the current source. Check the pinned Wax
version when recovering an older run. If evidence is still pending at the
[wait limit](#wait-for-npm), Wax returns `reconcile`.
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
<summary><code>prepare-npm</code> · Check the archives before the tag exists</summary>

Run `wax prepare-npm "$POLICY" "$BINDING"` with the same files and environment
as `inspect-npm`. It needs no tag. It writes nothing to GitHub and does not
contact npm. For a single package it checks the archive and the manifest.

On `complete`, Wax appends `packages` to `GITHUB_OUTPUT`. This is a JSON array
of the package names in upload order. A single package gives an array with
one name.

</details>

<details>
<summary><code>reserve-npm</code> · <code>decide-npm</code> · <code>finalize-npm</code></summary>

For a stable track with both `assets` and `package`, build and retain the
tested npm archive before publishing the binaries. Use the `publish` grant
for the GitHub release. After `inspect-track` succeeds, run only `decide-npm`,
the conditional npm upload and `inspect-npm` with the same binding and
both `publish` and `npm` grants. Wax checks the latest immutable release,
notes, tag, commit and signed subjects. It refuses `reserve-npm` and
`finalize-npm` for this track. Keep the original attempt for retry checks.

For npm-only tracks, keep the tag, npm upload, inspection and GitHub release in separate jobs.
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

Run `wax decide-npm "$POLICY" "$BINDING"` on a serialized main push after reserving the tag,
or in the [manual run](#start-a-release-by-hand) that released the archives.
Use the same archive and environment as `inspect-npm`. Keep the caller’s
`GITHUB_EVENT_NAME`, `GITHUB_RUN_ID` and `GITHUB_RUN_ATTEMPT`. Set
`RESERVED_ATTEMPT` from the tag job that created the tag in this run.
If `reserve-npm` finds an existing tag, it returns `reconcile`. Stop there.

For an archive track, run `decide-npm` after `inspect-track` succeeds.
Leave `RESERVED_ATTEMPT` unset. Wax checks every prior attempt for a skipped
upload or a skipped calling job before allowing the first upload.

On success, Wax appends `state` to `GITHUB_OUTPUT`. Only `eligible` permits
the step named `Publish tested npm archive` to run. `complete` means the
registry already lists the tested digest. Run `inspect-npm` after either path.

Attempts 2–9 can reuse an earlier reservation only when every prior attempt
explicitly skipped the npm job or its upload step. Wax reads public Actions
history without credentials. Private or unavailable history makes retries
read-only. Wax waits for npm up to the [wait limit](#wait-for-npm).
On any nonzero exit, stop without uploading.

#### Wait for npm

npm can list a version minutes after it accepted the upload. One Wax command
starts no new wait after eight minutes, including slow requests. It continues
as soon as npm shows the version. Give each job that runs `decide-npm`,
`inspect-npm` or `finalize-npm` at least 15 minutes. Wax then stops by itself
before GitHub stops the job.

If a package of a group never appears, the job of each later package waits that
long too, one after another. With 14 packages, the run can take almost two
hours to fail.

#### Plan an npm track

Run `wax plan-track stable CHECKOUT "$POLICY"` with the pinned owner policy.
For a track with npm packages and no `assets`, Wax uses the `npm` grant.
The command is the same for the first and for later releases, and for one
package and a group. Wax refuses the plan if:

- no `npm` grant has the same repository, workflow, track and packages
- only one of `initialVersion` and `firstRelease` is set
- both are set and the repository already has a release

Without a policy, `plan-track` can plan later releases but not the first
one. The plan is the same, and `reserve-npm` still needs the `npm` grant.
A track with `assets` and a package uses its `publish` grant.

#### First npm release

The owner must create every package on npm first. GitHub cannot create
it. npm's [staged publishing](https://docs.npmjs.com/staged-publishing/)
leaves one version, `0.0.0-stage`. Wax calls this the placeholder.

Wax reads the npm record of each package before the upload:

| npm shows | Result |
| --- | --- |
| `latest` is the previous release | The package is free. This does not apply to the first release of a repository. |
| Only `0.0.0-stage`, and `latest` is that version or absent | The package is free. |
| The placeholder and any other version, also a deprecated or unpublished one | `conflict` |
| 404 | Refused. Stderr says that the owner must create the package first. |

Wax finds unpublished versions in the `time` field of the npm record. A
placeholder record without that field is refused.

**A new package in a repository with releases.** Create the package on npm.
Then add its name to the track and to the grant. Do not set `initialVersion`
or `firstRelease`. The other packages continue from the previous release.

**The first release of a repository.** This works for one package and for a
group:

1. Create every package on npm.
2. Set `initialVersion` in the track, for example `"initialVersion": "0.1.0"`.
   Leave `assets` empty.
3. The owner sets `"firstRelease": true` in the `npm` grant.
4. [Plan with the policy](#plan-an-npm-track). The `previous` output is
   empty. Pass it on as an empty `PREVIOUS`. `VERSION` must be `initialVersion`.
5. Continue with the normal npm steps.
6. After the release, remove `initialVersion` and `firstRelease`. Wax refuses
   the next release while they are still there.

The repository must have no releases and no tags. This includes drafts if
the token can see them. Wax checks this before it creates the tag, before
each upload and before it creates the release. After the tag exists, Wax
accepts only that tag on the release commit.

On a retry, the placeholder means only that npm does not show the upload.
The job history still decides whether an upload is permitted.

#### Release a group

1. Run `prepare-npm`, then `reserve-npm`. It creates the tag only if this
   version of every package is free on npm.
2. Upload with one matrix job per package, in the order from `prepare-npm`.
   Name the job `npm` and let GitHub add the package: `npm (@example/core)`.
   Use `max-parallel: 1` and `fail-fast: false`.
3. In each job, run `wax decide-npm "$POLICY" "$BINDING" "$PACKAGE"`. Only
   `eligible` permits the step `Publish tested npm archive`. Upload the
   archive in the `file` output.
4. Run `wax inspect-npm "$POLICY" "$BINDING"` for all packages, or add one
   package name. All packages share one wait budget.
5. Run `finalize-npm`. It creates the GitHub release only after every package
   passed the registry and provenance checks.

`decide-npm` checks one package in this order:

| npm or job history shows | Result |
| --- | --- |
| The same archive | `complete`. Do not upload. |
| Another archive or an unexpected `latest` version | `conflict` |
| An earlier package is still missing at the [wait limit](#wait-for-npm) | `reconcile`. Nothing was uploaded for this package in this attempt. |
| The upload of this package never started in an earlier attempt | `eligible` |
| Anything else | `reconcile`. Do not repeat the upload. |

On a retry, only the job of the same package counts. Its upload never
started if the job was skipped, if the upload step was skipped after a
failure, or if the job was cancelled before it had a runner. A cancelled
job counts only if GitHub reports no steps and a `runner_id` of `null` or `0`.
This rule needs the package name in the job name. A single package can also
use the name `npm (PACKAGE)`.

The calling job can have any name. GitHub adds it in front, for example
`publish / npm (@example/core)`. If two jobs of an attempt match, Wax refuses.
If an earlier attempt skipped the whole calling job, GitHub lists only that
name. Wax then takes the name from the unfinished job in the current attempt.

#### Finish the release

After independent inspection, run `wax finalize-npm "$POLICY" "$BINDING"` with `payload/notes.md`
and the planner’s `NOTES_DIGEST`. Wax checks the archive and npm provenance
again, then publishes the notes and verifies the immutable release signature.
This second registry check has its own [wait limit](#wait-for-npm).
On retries, each GitHub writer needs proof that its job or named write step
skipped on every prior attempt. Preserve the original run and artifacts.
If a tag exists without a reservation output, stop and reconcile it manually.

</details>

### Container images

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
a push to `main`, or on `main` in a manual run of an on-demand track. Check out the caller at `project` with full history and tags.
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

Use the [offline example](../README.md#wax). Pass commits since the last stable tag,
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

See [Wax's release workflow](../.github/workflows/release.yml) for a working example.
Enable immutable releases and protect release tags. Follow the
[configured workflow](#publish-a-configured-github-track) to restore the original
artifacts and pinned digests from the same run. In the serialized `publish` job,
use a pinned, verified binary and `curl` 8.3+. Never check out the caller in
this job. Set `GH_TOKEN` to the job token with `contents: write`, `actions: read`
and `attestations: read`.

Run `wax publish-track "$POLICY" "$BINDING" "$PLAN"` as its own step.
It writes `state` to `GITHUB_OUTPUT`.
Only `complete` should start inspection and Homebrew updates. If the final read
of `main` sees a newer commit, `superseded` exits successfully without publishing.
A track that [releases on demand](#release-on-demand) checks ancestry instead.
A push after that read can still leave the tag on the verified commit.

</details>

<details>
<summary>What if the job stops halfway through?</summary>

Choose **Re-run failed jobs**. Keep the original artifacts. On attempts 2–9,
Wax can publish only if [every earlier attempt](../publication/history.blood) failed and
skipped the writer. Otherwise it can only confirm a completed release.

If the writer failed during setup, even before a write, a retry only reads.
If no tag or draft exists, the next eligible push can publish the pending changes.

For a configured release with assets, Wax scans the release list before
creating the tag, before the first upload, before publishing and after
publication. Between uploads it checks the tag and reads the same private
draft by ID. Its owner, marker, source and uploaded assets must still
match. A stale read requires a full scan before another upload. First
releases and retirement recovery keep scanning before every upload.

A second draft for the same tag can appear during uploads. Wax may finish
uploading to its original draft before detecting the duplicate. A duplicate
visible in the pre-publication scan blocks publication. A transient duplicate
between scans can go unseen. GitHub pagination does not provide a snapshot.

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

When publication stops, `phase=stopped` can narrow the search. `stage` shows
where Wax stopped. `verified` records the last tag or draft it confirmed in
this attempt. The draft asset count comes from GitHub metadata. It does
not establish that every download matched.

`write` describes only this attempt's last request to change GitHub.
`none` says nothing about previous attempts. `unknown` means the request
may have taken effect. `refused` records a 409 or 422. `accepted` means
GitHub acknowledged the request and Wax still needs to check the result.
`verified` means Wax confirmed that step. Check the release separately
before treating publication as complete.

Compare any tag or draft with the run's `verified.json`. Match the draft ID
to `Draft creation response ID` in the original publisher log. If the response
was lost or the ID differs, stop and escalate. A completed release
must also match the original `notes.md` byte for byte. Never move the tag or
replace uploads. Use `resume` only in the local simulator. It can repeat a request after a stale read.

</details>

<details>
<summary><code>sign-macos</code> and <code>verify-macos</code> · Sign a standalone executable</summary>

Before packaging, use a separate Linux job with a pinned [Quill](https://github.com/anchore/quill).
Give only this step the [signing credentials](../distribution/signing.blood).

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

### Homebrew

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

For a main push or a manual release, restore the original binding and notes, supply `VERSION`
and the pinned owner policy, and pass `"$POLICY" "$BINDING"` after each
`formula` subcommand. The grant must allow `Formula/<repository>.rb` in the
exact target repository. By default the stable track supplies the checksum
manifest and three platform archives.

For a formula with a GitHub source tarball and platform
blocks, list its binary URLs in `formula` on the track. For example,
`[{"os":"linux","arch":"intel","archive":"tool-{version}-amd64.tar.gz"}]`
selects the archive inside `on_linux` / `on_intel`. Each pair must be unique
and refer to a declared archive. Other release files still undergo verification.
Wax reads the stable version from the source URL ending in
`/archive/refs/tags/vX.Y.Z.tar.gz`. An existing `version` line must match
that tag. Wax omits it on update because Homebrew infers the version.
Wax hashes the tagged source tarball during preparation and staging. It leaves
the tap's installation and test code intact.

Run `wax formula prepare "$POLICY" "$BINDING"` against a clean `homebrew-tap`
checkout. Audit and install the proposed formula on macOS.
`wax formula stage "$POLICY" "$BINDING"` verifies the release again and stages
only the audited bytes. An unrelated tap update can proceed. A changed
formula stops the push unless it already matches or is newer.

After the signed push, `wax formula readback "$POLICY" "$BINDING"` checks the parent, path and
blob. If the reply is lost, keep the audited proposal and inspect the signed
history before any further action. Confirm that the expected commit is on
the destination branch and changes only the audited file. Never repeat an
uncertain push. Wax checks signed delivery before installation.

The [primary](https://github.com/uinaf/homebrew-wax-canary),
[secondary](https://github.com/uinaf/homebrew-wax-canary-secondary) and
[cross-owner](https://github.com/altaywtf/homebrew-wax-canary) canary taps
can dispatch `formula.yml` on main to check the latest immutable `uinaf/wax-canary` release.
The tap and CLI have different commits. Wax resolves the CLI tag before
verifying the archives. It checks that the signed review commit is reachable
from the isolated tap’s `wax-review` branch. Production formula and cask
updates require the signed commit on `main`.

For a single ZIP, use `wax cask` with the same steps and digests. The
owner grants `Casks/<repository>.rb`. The cask token matches the repository
name. Declare one `app` with a fixed path in the ZIP, such as
`app "Download/Desk.app"`. The URL must use the declared ZIP name, with
`#{version}` in place of `{version}`. Keep the first five lines in this
order, including the blank line before `url`. For `forge/desk` with
`Desk-{version}.zip`:

```ruby
cask "desk" do
  version "1.3.0"
  sha256 "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

  url "https://github.com/forge/desk/releases/download/v#{version}/Desk-#{version}.zip"
  app "Desk.app"
end
```

Use `wax cask prepare "$POLICY" "$BINDING"` for a configured cask. The older `wax tap`
command reads a plan without grants and cannot restore cask authority.

On a push or a manual release, run `wax formula route "$POLICY" "$BINDING"` before checkout.
Isolated tap dispatch uses `wax formula route "$REVIEW_POLICY"`. Both write `destination`, `tap` and
`writer` to `GITHUB_OUTPUT`. [Formula routes](../distribution/formula.blood)
check the caller's repository ID, event and workflow. Every step verifies
the destination name and repository ID against GitHub.
The checkout must have one HTTPS `origin` for that destination and the
same push URL. Callers cannot select a destination. [The delivery test](../distribution/formula_tests.blood)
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
