import assert from "node:assert/strict";
import { writeFileSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { open } from "./lab.ts";

for (const name of ["recall", "git-ship"]) {
  for (const interrupt of [false, true]) {
    const { act, state: s, dir, other, close, files, draft } = await open(name);
    try {
      const expected = ["create", ...Array.from(files.keys(), (k) => "upload:" + k), "publish"];
      s.lost = !interrupt;
      for (const [i, change] of expected.entries()) {
        const writer = i % 2 ? other : dir;
        const next = i % 2 ? dir : other;
        assert.equal(
          await act("run1", writer, interrupt, i === 0 ? "start" : "resume"),
          interrupt ? "killed" : "unresolved",
          change,
        );
        assert.deepEqual(s.changes, expected.slice(0, i + 1));
        s.invisible = true;
        assert.equal(await act("run1", next), "wait");
        s.invisible = false;
        if (change !== "publish") {
          assert.equal(await act("other", next), "conflict");
          const current = draft();
          const body = current.body;
          current.body = "unknown";
          assert.equal(await act("run1", next), "conflict");
          current.body = body;
        }
        if (i === 0) {
          s.duplicate = true;
          assert.equal(await act(), "conflict");
          s.duplicate = false;
          const plan = join(next, "verified.json");
          const text = readFileSync(plan, "utf8");
          const changed = JSON.parse(text);
          changed.assets.reverse();
          writeFileSync(plan, JSON.stringify(changed));
          assert.equal(await act("run1", next), "conflict");
          writeFileSync(plan, text);
        }
        if (i === expected.length - 2 || change === "publish") {
          s.damage = true;
          assert.equal(await act(), "conflict");
          s.damage = false;
        }
        assert.equal(s.received.length, i + 1);
      }
      assert.equal(await act(), "complete");
      assert.equal(await act("another", other), "complete");
      assert.equal(s.received.length, expected.length);
      assert.equal(s.unsafe, false);
      console.log(
        name,
        interrupt ? "SIGKILL" : "reply loss",
        expected.length,
        "release writes, alternating workspaces, stale lists, complete",
      );
    } finally {
      await close();
    }
  }
}

{
  const { act, dir, other, state, close } = await open();
  try {
    state.hold = true;
    const results = await Promise.all([
      act("run1", dir, false, "start"),
      act("run2", other, false, "start"),
    ]);
    assert.deepEqual(results.sort(), ["inspect", "reconcile"]);
    assert.equal(state.rejected, 1);
    assert.deepEqual(state.changes, ["create"]);
    console.log("Two concurrent tag claims: one draft");
  } finally {
    await close();
  }
}

for (const fault of ["tag response", "before draft", "rejection"]) {
  const { act, dir, other, state, close } = await open();
  try {
    state.loseTag = fault === "tag response";
    state.before = fault === "before draft";
    state.reject = fault === "rejection";
    assert.equal(await act("run1", dir, false, "start"), state.reject ? "reconcile" : "unresolved");
    assert.ok(state.tag);
    assert.equal(await act("run1", other), "wait");
    assert.equal(await act("run2", other, false, "start"), "reconcile");
    assert.equal(state.changes.length, 0);
    console.log(fault, "reserved tag without draft requires reconciliation");
  } finally {
    await close();
  }
}

for (const phase of ["upload", "publish"]) {
  const { act, dir, state, other, close } = await open();
  try {
    assert.equal(await act("run1", dir, false, "start"), "inspect");
    if (phase === "publish") assert.equal(await act(), "inspect");
    state.lost = true;
    assert.equal(await act(), "unresolved");
    state.invisible = state.staleDetail = true;
    const count = state.received.length;
    assert.equal(await act("run1", other, false, "reconcile"), "reconcile");
    assert.equal(state.received.length, count);
    state.invisible = state.staleDetail = false;
    assert.equal(
      await act("run1", other, false, "reconcile"),
      phase === "publish" ? "complete" : "reconcile",
    );
    assert.equal(state.received.length, count);
    console.log("Read-only reconciliation after ambiguous", phase, "sent zero mutations");
    state.invisible = state.staleDetail = true;
    assert.equal(await act("run1", other), "reconcile");
    assert.equal(state.rejected, 1);
    assert.equal(state.received.at(-1), state.received.at(-2));
    console.log("Known limit:", phase, "request repeated when list and detail were stale");
  } finally {
    await close();
  }
}

{
  const { act, dir, state, other, close } = await open();
  try {
    state.readError = true;
    assert.equal(await act("run1", dir, false, "start"), "unresolved");
    state.readError = false;
    writeFileSync(join(dir, "input", "sample"), "changed");
    assert.equal(await act("run1", dir, false, "start"), "conflict");
    assert.equal(state.tag, "");
    assert.equal(await act("run1", other, false, "start"), "inspect");
    unlinkSync(join(other, "verified.json"));
    assert.equal(await act("run1", other), "unresolved");
    state.tag = "0".repeat(40);
    assert.equal(await act(), "conflict");
    assert.deepEqual(state.changes, ["create"]);
    console.log("Failed reads, corrupt input, expired plan, moved tag stopped");
  } finally {
    await close();
  }
}
