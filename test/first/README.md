# Record the first npm canary

This fixture can only record [the owner-approved package](https://www.npmjs.com/package/@uinaf/wax-canary-npm/v/0.1.0). It cannot publish to npm. It is a separate Blood package outside the Wax executable.

Before merging the [canary workflow](https://github.com/uinaf/wax-canary-npm), check that the owner still enforces immutable releases. The [settings endpoint](https://docs.github.com/en/rest/repos/repos#check-if-immutable-releases-are-enabled-for-a-repository) needs administration read access. Keep that access outside Actions. Check the signed source, protected branch, empty tag and release inventories, and original Actions artifact against the registry.

The only eligible push has the original source as its sole parent. Use attempt one of `release.yml` on `main`. Compile the pinned fixture outside the caller checkout. For each step, archive the intent before applying it. Both commands verify the inventory and tarball.

Run all commands from the same workspace. Put the full checkout of the push at `./project` and the [tested tarball](https://github.com/uinaf/wax-canary-npm/actions/runs/52157843854) at `./original/uinaf-wax-canary-npm-0.1.0.tgz`. Keep each response and intent in the workspace root. `first inspect` needs only the tarball and public registry access.

| Step | Required evidence | Operation |
| --- | --- | --- |
| `draft` | Empty inventories on both reads | Create the actual release draft for the published source |
| `tag` | The returned draft ID in both the list and the direct read, with the expected author, target, notes and no assets | Create `v0.1.0` on the original source |
| `publish` | Same draft and exactly the expected tag | Publish that draft by ID |

The draft is the visibility check. No tag or publication can precede it. A missing or ambiguous response stops the workflow. Do not rerun a write. Compare the intent artifacts with the original run, tag, draft ID, published bytes and `gh release verify` before any further change. See [Wax #40](https://github.com/uinaf/wax/issues/40).
