# Recover a release

Find the original run and the last operation you can confirm. Save the
attempt logs, job outputs and artifacts before they expire. Keep the original
workflow and Wax pins. A missing response leaves the write uncertain.

## GitHub

Check the protected tag against the source commit. Match the draft ID to
`Draft creation response ID` in the writer log. Check uploaded names and
digests against `verified.json`. Stop if the ID is missing or the records disagree.
Never move a tag, replace a draft or repeat an uncertain write.

If the release is already public, restore `authority.json`, `binding.json`,
`notes.md` and `verified.json` in a fresh directory. Obtain the digests from
the trusted policy and original job outputs. With read-only access, run:

```sh
wax verify-track "$POLICY" "$BINDING" "$PLAN"
```

Use `--historical` only if a newer release has superseded this one.
For an interrupted writer, [check the retry rules](reference.md#publish-from-github-actions).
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
release then continues with the next package. GitHub keeps at most nine
attempts that Wax can use.

If npm never shows it, or the original run cannot finish, the group stays
incomplete and has no GitHub release. Do not upload the archive, move the tag
or create the release yourself. Skip the version instead.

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
4. Remove the entry after that release. Until then it changes nothing.

For each package, npm must show the last complete version, the stopped version
or only npm's placeholder. Wax creates no tag in these cases:

- The stopped tag moved, or the stopped version has a GitHub release.
- The original run is active, or GitHub does not show it.
- Another version also stopped.
- npm shows any other version as `latest`.

If someone re-runs the original run after the next release, Wax refuses its
uploads, because npm then shows the newer version.

### The first npm release stopped

Use the same rules. Keep `initialVersion` and `firstRelease` until the
release is complete. The version `0.0.0-stage` on npm does not prove that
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

The [npm reference](reference.md#npm) lists the exact inputs and retry limits.
In [Design 1.20.3](https://github.com/uinaf/wax/issues/51#issuecomment-8176879525),
inspection timed out after a successful upload. The second attempt verified
the same archive and finalized GitHub without repeating the upload.

## Homebrew

Keep the published release. Compare the audited proposal, signed commit,
destination and current tap history. If a push response was lost, use
[signed readback](reference.md#homebrew) to check whether the commit landed.
Stop if the formula or cask changed. Never overwrite a newer version.
