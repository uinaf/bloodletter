# Recover a release

Find the original run and the last operation you can confirm. Save the
attempt logs, job outputs and artifacts before they expire. Keep the original
workflow and Wax pins. A missing response leaves the write uncertain.

## GitHub

Never move a tag, replace a draft, replace an upload or repeat an uncertain write.
Use `resume` only in the local simulator. A stale read can make it repeat a request.

1. Check the protected tag and any draft against the original `verified.json`,
   including the source commit, uploaded names and digests.
2. For a draft, match its ID to `Draft creation response ID` in the original
   writer log.
   Stop and escalate if the response is missing or the records disagree.
3. For a public release, compare `notes.md` byte for byte and verify below.

### Verify a published release

Restore `authority.json`, `binding.json`, `notes.md` and `verified.json` in a
fresh directory. Obtain the three digests independently from the trusted
policy and original job outputs. With read-only `gh` access, run:

```sh
wax verify-track "$POLICY" "$BINDING" "$PLAN"
```

Use `--historical` only if a newer release has superseded this one.

### Read the writer log

Check stderr for `phase=publish`, HTTP status and GitHub request ID when
available. A sending line alone leaves the outcome unknown. Missing logs
cannot rule out a request.

At `phase=stopped`, read `stage` for where Wax stopped and `verified` for
the last tag or draft confirmed this attempt. The draft count comes from
metadata. It cannot prove that every download matched.

`write` describes only this attempt’s last write. Verify the release separately.

| Value or suffix | Meaning |
| --- | --- |
| `none` | No write this attempt. Check earlier attempts. |
| `unknown` | The request may have taken effect. |
| `refused` | GitHub returned 409 or 422. |
| `accepted` | GitHub acknowledged the request. Wax still needs to check it. |
| `verified` | Wax confirmed this step. |

See [inventory checks and limits](reference.md#inventory-checks-and-limits)
for stale reads, duplicate drafts and timeouts.

### Retry a GitHub release

Choose **Re-run failed jobs** in the original run. For a first release, only
attempt one can write. Otherwise, on attempts 2–9, [every earlier attempt](../publication/history.blood)
must have failed and skipped the writer. Even a failure during writer setup
makes the retry read-only. Wax can still confirm a completed release.

With no tag or draft, the next eligible push can publish the pending changes.
If the version must remain unpublished, the credential owner can
[reserve it permanently](reference.md#move-past-an-interrupted-configured-release).

## npm

| Last observation | Next action |
| --- | --- |
| Tag exists without a reservation output | Stop and compare the original run and tag manually. |
| Upload outcome unknown | Inspect the registry with the original archive. An absent version alone cannot authorize another upload. |
| Upload succeeded, inspection returned `reconcile` | Check the pending step on stderr. Rerun only the original inspection job and its downstream jobs. |
| Inspection returned `unresolved` | Check the inputs and restore read access before inspecting again. |
| Inspection returned `conflict` | Stop. Compare the binding, tag, tested bytes and signer with the registry evidence. |
| GitHub finalization failed | Inspect the tag and GitHub release first. Keep the original upload and notes. |

If inspection times out, stderr names the last pending step:

| Step | What Wax still needs |
| --- | --- |
| `metadata` | A registry record for the expected version and `latest` tag |
| `tarball` | The archive at the verified registry URL |
| `provenance` | An attestation for the tested archive |

### A group stopped halfway

Choose **Re-run failed jobs** in the original run. Keep all archives and
`SHA512SUMS`. Do not build again. Wax checks each package on its own.

| State of a package | What a retry does |
| --- | --- |
| npm has the tested archive | `complete`. Wax skips the upload. |
| Its upload never started | `eligible`, when all earlier packages are on npm. |
| npm still does not show an earlier package after the [wait limit](reference.md#wait-for-npm) | `reconcile`. Stderr names that package. Re-run the failed jobs when npm shows it. |
| Its upload may have started, and npm does not show it | `reconcile`. Wax never repeats this upload. |
| npm has another archive | `conflict`. Stop. Do not replace the package. |

If npm shows the uncertain package later, re-run the failed jobs again. The
release then continues with the next package. Attempt nine is the last one that can create the tag,
[upload a package](reference.md#release-a-group) or create the GitHub release.
Later attempts only read.

If npm never shows it or the run cannot finish, the group has no GitHub
release. Do not upload, move the tag or create the release yourself.
Skip the version unless this is the [first release](#the-first-npm-release-stopped).

#### Skip a stopped npm version

The owner can give up a stopped version. The next release then gets a higher
version for every package. Packages that npm already has keep the stopped
version there. Nothing is removed.

1. Make sure that the original run has ended. Do not re-run it again.
   During the next release, a re-run could still upload a package of the
   stopped version. The next release allows for that, but npm keeps the package.
2. Add a [`retirement`](reference.md#move-past-an-interrupted-configured-release)
   object to the `npm` grant. Use `0` for `id` and `[]` for `assets`.
   npm releases have no plan file, so repeat the `binding` digest in `plan`.
3. Push a commit that needs a release.
4. Remove the entry after the successor becomes the latest immutable release.
   From then on the entry no longer affects planning.

For each package, npm must show the last complete version, the stopped version
or only npm's placeholder. Wax creates no tag in these cases:

- The stopped tag moved, or the stopped version has a GitHub release.
- The original run is active, or GitHub does not show it.
- Another version also stopped.
- npm shows any other version as `latest`.

If someone re-runs the original run after the next release, Wax refuses its
uploads, because npm then shows the newer version.

### The first npm release stopped

Use the [same retry rules](#a-group-stopped-halfway), but you cannot skip a first
npm version. Keep `initialVersion` and `firstRelease` until the release is complete. The version `0.0.0-stage` on npm does not prove that
no upload started. Only the job history can prove that.

| Observation | Next action |
| --- | --- |
| npm answers 404 for a package | The owner creates the package on npm. `reserve-npm` made no tag, and it does not run again in this run. Start a new run with a new push to `main`. |
| The repository has another tag or any other release | `conflict`. Stop. Compare them with the original run. |
| The tag exists without a reservation output | `reconcile`. Stop and compare the run and the tag by hand. |
| The reply to the release write was lost | Re-run the release job. It only reads, and completes if the release is correct. |

If the tag exists and the original run cannot finish, a new run cannot make
the first release, and Wax cannot skip the version. This also happens when
Wax or the workflow has a fault, because a re-run uses the same old version.

Only the owner can then finish by hand. **Nobody has rehearsed these steps.**
They break the rules above, so the owner must approve them for this one
release. First save the artifacts, and do not re-run the original run again.

| What npm and GitHub have | Steps for the owner |
| --- | --- |
| The tag, and no package on npm | Turn off the tag protection, delete the tag and turn the protection on again. Push a new commit to `main`. Wax refuses the new run if an upload appears after all. |
| The tag and some packages | Publish the missing saved archives in the order of the group, with an npm login. They have no provenance. Then create the GitHub release. |
| The tag and all packages | Create the GitHub release for the existing tag, with the saved `notes.md` as its text. |

After the last two, remove `initialVersion` and `firstRelease`.

See [npm inputs and retry limits](reference.md#npm).

## Homebrew

Keep the published release. Compare the audited proposal, signed commit,
destination and current tap history. Never repeat an uncertain push.
If the reply was lost, keep the proposal and use [signed readback](reference.md#configured-updates)
before proceeding. Confirm the expected commit is on the destination branch
and changes only the audited file.
Stop if the formula or cask changed. Never overwrite a newer version.
