# Publisher recovery

`mise run verify` compiles the lab once and runs up to three independent
groups at a time. Each trial has its own temporary directory and socket.
The publisher runs its normal retry logic against a lab `sleep` executable
that records each delay. The lab checks the requested schedule without
waiting for wall time. Run `blood run --release` here for a serial replay.

Build with `mise run build`. From this directory run
`mise exec -- blood run --release -- insertion`. The compiled `wax publish-track`
uses synthetic plans, notes, assets and Actions history. Each trial pins the
owner policy, binding and plan across retries. The fake `gh` reads source
configuration and repository identity locally. Socket counts cover the same
release and history requests as the original trials. The regular case
uses a main push through `verify.yml` without assets; native uses a simulated
`workflow_dispatch` through `native.yml` with seven assets and a literal
`"make_latest":"false"`. No dispatch or live attestation takes place.

The `insertion` group also replays a superseded release. Only
`verify-track --historical` may skip the latest check on that track. The
lab changes pinned files, identities, signed subjects and downloads one at
a time. Separate fixtures exercise `verify` and `inspect` without a track.

Run `blood run -- npm` here to exercise configured reservation, upload
decisions, inspection and finalization. The lab packs a local archive,
then simulates the workflow upload by exposing its bytes on the socket.
The fake `gh` checks verification arguments and returns synthetic statements.
Controls change the binding, archive, caller workflow and release title.
Lost responses after accepted tag and release writes must never cause another
POST. A failed upload step blocks a retry; a skipped step permits it.
Separate trials hold back metadata, the tarball or provenance until the
inspection budget expires. Each checks the diagnostic and request count,
then restores the evidence and repeats only inspection on attempt two.

For a combined track the lab packs the npm archive before publishing the
GitHub release. It checks both grants, the signed release and the prior
attempts before allowing an upload. An ambiguous upload stays blocked even
if a later attempt skipped the upload step. Once the original package
appears, only read requests are allowed.

Run `blood run -- npm-group` here for a release of three packages. The third
needs the second and the second needs the first. `wax.json` lists them in
reverse. The lab runs one job per package, like the GitHub matrix, and writes
the job history that the next attempt reads. Each stop is tried at the first,
middle and last package:

| Stop | Retry |
| --- | --- |
| `setup`: the job failed before the upload step | uploads and finishes |
| `queue`: the jobs were cancelled without a runner | uploads and finishes |
| `lost`: the upload step failed and npm has nothing | `reconcile` on attempts two and three, later packages stay blocked |
| `cancelled`: the job had a runner and npm has nothing | the same |
| `late`: npm took the archive but shows it later | `complete`, then continues |
| `died`: the job died after the upload | `complete`, then continues |

After `lost` and `cancelled`, the lab lets the version appear. Attempt four
then finishes, which shows that the later packages were still unstarted.
A second upload step for one package fails the trial. Each trial ends with
one upload per package, one tag and one release. Bad payloads and versions
that are already on npm are refused without a tag.

The same trials also run for two other starts:

- `first`: the repository has no release and no tag. Every package has only
  `0.0.0-stage` on npm. The stops run at the first and last package.
- `joined`: the repository has releases and the second package is new.

For both, one silent attempt follows `lost`, so attempt three finishes.
The tag job and the release job also stop before or during their write.
A single package runs from `plan-track` to the GitHub release. Then the lab
plans again with the leftover opt-ins and expects `conflict`. Missing
packages, other npm versions, existing tags or releases and declarations
that disagree are refused without a tag.

For controls, edit Wax one line at a time and rebuild. Ignore the result of
`npm_history`, skip the earlier packages in `decide_npm`, let `npm_inspection`
finish with a missing package, or drop the `runner_id` check. Each must fail
with `expected reconcile`. For the first release, drop the version count in
`npm_placeholder` or the checks in `npm_first_inventory` (`expected conflict`),
or let `decide_npm` ignore the job history when `p.first` is set (`expected
reconcile`).

Run `blood run -- on-demand` here for a track with `onDemand`. `main` moves
before or after the last check, and the release commit still gets the tag.
An ordinary track stays `superseded` without a comparison. Every refusal
must leave no tag: a replaced `main`, a newer release or tag, a failed or
partial read, a wrong binding, commit, workflow, policy or archive. All
trials run once on a push and once on a manual run. A manual run without
`onDemand` still needs the approval branch. The `planner` group plans manual
runs. The `npm`, `tap` and `recovery` groups also repeat their trials on
one. For controls, remove one condition at a time from `contains_commit`,
`still_next` or `valid_previous` and rebuild. Each must fail with
`unexpected child state`.

Run `blood run -- tap` here for the configured formula and cask lifecycles.
The compiled Wax routes, prepares and stages each update in a local Git
repository. The lab commits the staged file locally. A fake `gh` supplies
release evidence, signature status and a separate view of remote `main`.
Readback checks both an exact tip and a later descendant. When the tap
already matches, the lab holds `index.lock` and checks that staging verifies
the signed commit, parent and blob without changing the index. Controls include
swapped digests, a different push URL, incorrect proposals, unsigned changes
and divergent history. No signing, push or live GitHub request takes place.

With 101 prior releases, `old first` returns IDs 1–100, then 100–101 after
insertion. At v0.20.0 the duplicate stops the writer at `reconcile`, exit 1,
with a draft and **0/0 attempted/accepted PATCHes**. HTTP 422 yields the same
state and draft with **1/0**. Neither identifies a historical request.
The same two faults are checked at 876 prior releases. This models the
observed inventory size without assuming its historical order. A stale first
page only after publication (`post shift`) gave `reconcile` with **1/1** and
an immutable release. The opposite shift (`old second`) silently omits ID 100. A successful result
there does not establish uniqueness across snapshots.

`old first` requires a new scan from page one, direct
verification of the original draft, `complete` and **1/1** on the first run.
The one stale page has already been consumed; v0.20.0 fails that expectation.
`duplicate id` persists throughout attempt one. The lab expects four scans
starting at page one and `reconcile` with **0/0** if duplicates persist.
After `post shift` only reads may repeat, including on restart after a failed
writer. For transient stale detail at either check the lab
requires a new inventory and both fresh detail reads before PATCH.

The concurrent case holds the first PATCH open while an unfinished attempt
is inspected from another workspace. A competing fresh run must see the
original ID and conflict. The socket then closes without applying the PATCH.
After restart the prior writer has failed. The lab checks history, all pages,
tag and detail for each inspection separately. This tests a specific
interleaving, not durable writer exclusion. A skipped writer permits attempt
two on both tracks. Native publication requires one attestation check per
archive before tag creation. A divergent verified branch blocks it even
when main matches.

## Publisher counts and controls

`scans` runs under `mise run verify`. The socket records every request before
handling it. The lab compares methods and paths in order, including the final
short or empty listing page. With no assets, a successful run has three scans
(before creation, after creation, after publication) plus twelve other requests:
one main read, five tag reads, three detail reads and three writes.

| Prior releases | Result | Listing pages | Total HTTP requests |
| ---: | --- | ---: | ---: |
| 875 | complete | 27 | 39 |
| 999 | complete | 32 | 44 |
| 4,998 | complete | 150 | 162 |
| 4,999 | reconcile | 50 | 50 |
| 5,000 | reconcile | 50 | 50 |

For a seven-asset configured dispatch the `uploads` group expects four scans:
before creation, before upload one, before publication and after publication.
At 1, 99 and 875 prior releases that takes 52, 55 and 84 requests respectively.
The 99 case needs an empty second page after insertion. The 875 case includes
36 listing requests, 14 downloads and 10 writes. The lab also inserts a
duplicate on page nine after upload three and requires zero publish requests.

The `uploads` group also tests a push with 84 of the first 100 historical
rows missing an author or login, including the only published predecessor.
The same missing metadata on a target draft must stop the writer. A second
matching tag across the page boundary must still report a conflict. Both
cases require zero writes.

For a timing comparison, build the current lab once in `test/lab` with
`blood build --release -o .blood/lab`. In a disposable checkout, alternate
the two compiled Wax binaries at `../../wax` and run `.blood/lab publisher-profile`
for each. The socket serves 875 prior releases and seven synthetic assets
(about 8.46 MB). The test curl wrapper delays each invocation by 75 ms.
Phase boundaries are receipt of the first and last upload bodies. The output
reports request counts and elapsed milliseconds before, between and after
those boundaries. This excludes independent inspection and real network
conditions. Only counts and safety checks gate CI.

The `boundary` trials run the local simulator, which reads at most 10 listing
pages for every repository and refuses at 999 prior releases. The configured
publisher reads at most 50. `insertion` checks the regular and native
success sequences separately, including all seven uploads and both sets of
downloads. Local attestation and checksum commands are outside HTTP counts.

Build the lab once with `blood build --release -o /absolute/path/to/lab`
here. In a disposable checkout, edit [step](../../publication/github.blood)
one control at a time. Rebuild Wax with the pinned compiler after each edit
and restoration. From that checkout's `test/lab`, run the compiled lab with
`scans`. Save patches, revisions, compiler version, binary hashes and logs.

1. Send `.Publish` twice and return the first status. Expect 40 requests
   instead of 39, even though the second PATCH is rejected.
2. Repeat the listing GET for every page, discarding the extra response.
   Expect 66 requests instead of 39.
3. Call `digest("verified.json")?` once more before computing `owner` in
   each step. Counts must still pass. Use `publisher-sample` separately
   to measure the three extra checksum processes.

`publisher-sample` times one compiled `wax publish-track` at 875 prior releases,
from socket setup through exit and output checks. Fixture creation and the
request comparison are outside `wall_ns`. Use separate checkout paths for
baseline, slowdown and restored binaries. On one idle host, record first
runs separately, then two baseline/baseline batches, baseline/slowdown and
baseline/restored. Each batch has 30 pairs, alternating AB and BA. Keep
raw samples and exit codes. Use the paired median and bootstrap rules below
(`lower_bound` in [measure.blood](measure.blood)). Withhold comparisons on
excessive baseline noise. Never gate routine verification on wall time.

# Planner measurements

On an idle Mac, run `mise run build` in two clean checkouts with the same
pinned compiler. Record both `git rev-parse HEAD` values, `mise exec -- blood --version`,
`/usr/bin/git version` and `sw_vers`. Use distinct absolute paths:

```sh
WAX_BASELINE=/path/to/baseline/wax WAX_CANDIDATE=/path/to/candidate/wax mise run measure > planner.log 2>&1
```

Keep the log and exit status. To repeat an interrupted case, keep the original
log and prepend `WAX_WORKLOAD=skip-1000` or `WAX_WORKLOAD=planned-1000` to the
command. Other names: `skip-10`, `planned-10`, `skip-100`, `planned-100`.
Each case runs full batches with a 120-second limit per planner invocation.

The [lab](measure.blood) checks each binary's first invocation on each fixture
before collecting 30 alternating pairs per batch. OS caches may be warm.
Summary columns are Q1, median and Q3. Wall time includes `/usr/bin/time -l`
and children. CPU is in centiseconds and peak RSS in bytes. There are no
intentional waits. The separate client samples time a local fake `gh release verify`.

Git counts come from `GIT_TRACE` built-in entries. The fixture logs `gh`,
fixed-date and checksum calls. The checksum recorder adds one process to
planned releases and runs `/usr/bin/shasum`. These are instrumented local
times. Counts cover those commands, not arbitrary children or network latency.

Both baseline batches must stay below 10 ms in absolute median paired difference.
The lower bound of the paired 95% bootstrap interval must exceed 10 ms and
both noise measurements for a slowdown. Changed counts fail independently.

## Negative controls

Use a fresh disposable checkout of the candidate for each edit. Run `mise run build`
after editing. A build failure invalidates the control. Save the patch and log,
undo the edit, rebuild and repeat the same check. Require a clean pass.

1. In [release_history](../../planning/history.blood), add `"--first-parent",`
   immediately after `"log",` in the Git arguments. From `test/lab`, run
   `mise exec -- blood run --release -- planner`. Expect 1.2.4 instead of 1.3.0.
   For the packed case alone, change `[false, true]` to `[true]` in
   [planner_trials](planner.blood) in that scratch checkout.
2. In the same function, insert
   `let _ = git(dir, ["rev-parse", fields[i * 2].clone()])?` immediately
   before `commits.push`. Measure against the untouched baseline. Expect
   seven plus one Git call per commit, unchanged provider counts and a slowdown.
3. In [start](../../publication/github.blood), change `json: body` to
   `json: body.clone()` in the tag write. Immediately after it insert
   `if source is .Simulator { let _ = write(source, "$base/git/refs", .Create { json: body })? }`.
   From `test/lab`, with `WAX_FIXTURES` unset, run
   `mise exec -- blood run --release -- delivery`. Expect the
   [single tag request assertion](delivery.blood) to fail.

## ZIP failure capture

Keep stderr and the exit status from `mise exec -- blood run --release -- publish`
in this directory. Substitute `delivery` or `recovery` for those groups. Use the
compiled local Wax with `WAX_FIXTURES` unset. On failure, save the JSON after
`ZIP replay: ` and the adjacent error. `archive` contains the synthetic
`sample.zip` bytes in order. Restore those bytes and write `checksum` verbatim
as `SHA256SUMS`. Verify with `shasum -a 256 -c SHA256SUMS`. Empty fields mean
the archive was unavailable. `reconstructed` marks a checksum computed
from recovered bytes after a failed read. The scenarios have no random seed.
ZIP metadata can vary between runs. The lab generates a new archive each time.
Use `group` (`publication` runs under `publish`),
`scenario` and `boundary` to locate the trial. `order` lists child attempts
and socket operations without headers, bodies or raw URLs.
`child_state` records recognized Wax states. `diagnostics` lists known
stderr messages without copying arbitrary child output.

Use one disposable edit at a time. Require a nonzero exit with the indicated
evidence, then undo the edit and repeat the same command:

- In [fixture_lab](fixture.blood), write `sample` under a missing directory.
  Run `publish`. Expect setup, `write sample`, not found and no requests.
- Change only the initial `sample.zip` read to a missing path. Run `publish`.
  Expect setup, `read sample.zip`, not found and recoverable bytes and checksum.
- In [run_child](runner.blood), read a missing output file only for the ZIP
  success case. Run `publish`. Expect publication, `read output`, not found
  and the successful request sequence through `PATCH release`.
- Apply control 3 above with the extra condition `p.assets.len() == 2`
  inside the simulator branch. Run `delivery`. Expect ZIP normal, boundary 0,
  two `POST refs` entries and `expected one tag request, got 2`. Keep the
  independent checks for four release writes and their exact order.

For a normal-path comparison use identical scratch instrumentation on both
lab revisions. Select only `zip` / `normal` in [delivery](delivery.blood).
Prepare fresh workspaces before each sample. Set the sample mtime in UTC
and use `zip -X` so every archive has the same digest. Record `zip` and `curl`
versions. Time only the first `act` call, including the child, local socket
and child wait. Keep the remaining attempts and assertions outside that interval.
Record the ZIP digest, exit, child launches, request counts and wall time.
Report CPU and peak RSS for the whole lab process, including setup and retries.
Require one tag request and four release
writes. Use the planner's first-run, alternating pairs, noise and slowdown
rules above. Keep timing out of routine verification.
