import assert from "node:assert/strict";
import { open } from "./lab.ts";

for (const name of ["recall", "git-ship"]) {
  for (const event of ["normal", "kill", "loss", "stale"]) {
    for (const boundary of event === "normal" ? [0] : [1, 2, 3, 4, 5, 6]) {
      const { act, state: s, close, dir, other, files } = await open(name);
      try {
        const changes = ["create", ...Array.from(files.keys(), (key) => "upload:" + key), "publish"];
        s.interruptAt = boundary;
        if (event === "loss") s.loseAt = boundary;
        if (event === "stale") s.staleAt = boundary;
        const first = await act("123", dir, event === "kill", "deliver", "1");
        const expected =
          event === "normal"
            ? "complete"
            : event === "kill"
              ? "killed"
              : event === "loss"
                ? "unresolved"
                : "reconcile";
        assert.equal(first, expected, `${event} ${boundary}`);
        const count = boundary || 6;
        assert.deepEqual(s.changes, changes.slice(0, count));
        s.invisible = s.staleDetail = true;
        assert.equal(await act("123", other, false, "deliver", "2"), "reconcile");
        assert.equal(await act("123", other, false, "resume", "2"), "usage");
        s.invisible = s.staleDetail = false;
        assert.equal(
          await act("123", other, false, "deliver", "3"),
          count === 6 ? "complete" : "reconcile",
        );
        assert.equal(s.received.length, count);
        assert.equal(s.tagRequests, 1);
        assert.equal(s.unsafe, false);
      } finally {
        await close();
      }
    }
    console.log(name, event, event === "normal" ? 1 : 6, "cases; no repeat requests");
  }
}
for (const attempt of ["", "0", "01", "2", "invalid"]) {
  const { act, state, dir, close } = await open();
  try {
    assert.equal(await act("456", dir, false, "deliver", attempt), "reconcile");
    assert.equal(state.tagRequests + state.received.length, 0);
  } finally {
    await close();
  }
}
console.log("Missing, malformed and later attempts sent no writes");
