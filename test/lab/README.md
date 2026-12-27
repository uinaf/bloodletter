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
   six plus one Git call per commit, unchanged provider counts and a slowdown.
3. In [start](../../publication/github.blood), change `json: body` to
   `json: body.clone()` in the tag write. Immediately after it insert
   `if source is .Simulator { let _ = write(source, "$base/git/refs", .Create { json: body })? }`.
   From `test/lab`, with `WAX_FIXTURES` unset, run
   `mise exec -- blood run --release -- delivery`. Expect the
   [single tag request assertion](delivery.blood) to fail.
