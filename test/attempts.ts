import { open } from "./lab.ts";
import assert from "node:assert/strict";

type Lab = Awaited<ReturnType<typeof open>>;
function seed(app: Lab, n: number) {
  const head_sha = app.state.tag || "a54eba31ccb35f6d009a358e5aa279612e0f7bff";
  const path = `123/attempts/${n}`;
  const attempt = {
    id: 123,
    run_attempt: n,
    head_sha,
    repository: { full_name: "uinaf/recall" },
    head_branch: "main",
    path: ".github/workflows/release.yml",
    event: "push",
    status: "completed",
    conclusion: "failure",
  };
  const writer = {
    run_id: 123,
    run_attempt: n,
    head_sha,
    name: "publish",
    status: "completed",
    conclusion: "skipped",
    steps: [] as { name: string }[],
  };
  const page = { total_count: 2, jobs: [{ ...writer, name: "build", conclusion: "failure" }, writer] };
  app.state.history.set(path, attempt);
  app.state.history.set(`${path}/jobs?per_page=100`, page);
  return { attempt, writer, page };
}

for (const n of [2, 3, 9]) {
  const app = await open("recall");
  try {
    for (let i = 1; i < n; i++) {
      const { writer } = seed(app, i);
      if (n === 3) writer.name = "publish / publish";
    }
    assert.equal(await app.act("123", app.other, false, "deliver", String(n)), "complete");
    assert.equal(app.state.historyReads.length, 2 * (n - 1));
    assert.equal(app.state.tagRequests, 1);
    assert.equal(app.state.received.length, 6);
    assert.equal(app.state.unsafe, false);
    app.state.invisible = app.state.staleDetail = true;
    seed(app, n).writer.conclusion = "failure";
    assert.equal(await app.act("123", app.dir, false, "deliver", String(n + 1)), "reconcile");
    assert.equal(app.state.tagRequests, 1);
    assert.equal(app.state.received.length, 6);
    console.log(
      `Attempt ${n}: prior failed builds with skipped writer allowed first publication, stale rerun withheld`,
    );
  } finally {
    await app.close();
  }
}

const cases: Record<string, (data: ReturnType<typeof seed>, app: Lab) => void> = {
  "writer failed": ({ writer }) => (writer.conclusion = "failure"),
  "writer succeeded": ({ writer }) => (writer.conclusion = "success"),
  "writer cancelled": ({ writer }) => (writer.conclusion = "cancelled"),
  "writer ran a step": ({ writer }) => writer.steps.push({ name: "Publish" }),
  "nested publisher ran": ({ writer }) => {
    writer.name = "publish / publish";
    writer.conclusion = "success";
  },
  "renamed writer": ({ writer }) => (writer.name = "ship"),
  "duplicate writer": ({ page, writer }) => {
    page.jobs.push(writer);
    page.total_count++;
  },
  "missing jobs": ({ page }) => {
    page.jobs = [];
    page.total_count = 0;
  },
  "partial page": ({ page }) => (page.total_count = 101),
  "missing history": (_, app) => app.state.history.delete("123/attempts/1"),
  "missing jobs endpoint": (_, app) => app.state.history.delete("123/attempts/1/jobs?per_page=100"),
  malformed: (_, app) => app.state.history.set("123/attempts/1", {}),
  "wrong run": ({ writer }) => writer.run_id++,
  "wrong job SHA": ({ writer }) => (writer.head_sha = "0".repeat(40)),
  "wrong attempt": ({ attempt }) => attempt.run_attempt++,
  "wrong commit": ({ attempt }) => (attempt.head_sha = "0".repeat(40)),
  "other repo": ({ attempt }) => (attempt.repository.full_name = "other/recall"),
  "wrong workflow": ({ attempt }) => (attempt.path = ".github/workflows/verify.yml"),
  "wrong branch": ({ attempt }) => (attempt.head_branch = "other"),
  PR: ({ attempt }) => (attempt.event = "pull_request"),
  unfinished: ({ attempt }) => (attempt.status = "in_progress"),
  "successful no-op": ({ attempt }) => (attempt.conclusion = "success"),
  cancelled: ({ attempt }) => (attempt.conclusion = "cancelled"),
};
for (const [label, alter] of Object.entries(cases)) {
  const app = await open();
  try {
    alter(seed(app, 1), app);
    seed(app, 2);
    assert.equal(await app.act("123", app.other, false, "deliver", "3"), "reconcile", label);
    assert.equal(app.state.tagRequests + app.state.received.length, 0, label);
  } finally {
    await app.close();
  }
}
console.log(
  Object.keys(cases).length,
  "unsafe or incomplete histories refused, including a later skip masking an earlier write",
);
