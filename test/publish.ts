import assert from "node:assert/strict";
import { open } from "./lab.ts";

const invalid: Record<string, string>[] = [
  { GITHUB_REPOSITORY: "other/repo" }, { GITHUB_SHA: "0".repeat(40) },
  { GITHUB_REF: "refs/heads/other" }, { GITHUB_EVENT_NAME: "pull_request" },
  { GITHUB_WORKFLOW_REF: "other" }, { GITHUB_ACTIONS: "" }, { GH_TOKEN: "" },
];
for (const env of invalid) {
  const app = await open();
  try {
    assert.equal(await app.publish("1", env), "usage");
    assert.equal(app.state.tagRequests, 0);
  } finally {
    await app.close();
  }
}

for (const scenario of ["success", "stale", "changed draft", "lost upload", "corrupt download", "lost publication"]) {
  const { state, close, publish } = await open("recall");
  try {
    if (scenario === "stale") state.main = "0".repeat(40);
    state.wrongDraftId = scenario === "changed draft";
    state.damage = scenario === "corrupt download";
    state.loseAt = scenario === "lost upload" ? 2 : scenario === "lost publication" ? 6 : 0;
    assert.equal(await publish("1"), state.loseAt ? "unresolved" : scenario === "success" ? "complete" : "conflict");
    const writes = state.received.length;
    assert.equal(writes, scenario === "stale" ? 0 : scenario === "changed draft" ? 1 :
      state.damage ? 5 : scenario === "lost upload" ? 2 : 6);
    assert.equal(await publish("10"), writes === 6 ? "complete" : "reconcile");
    assert.equal(state.received.length, writes);
    assert.equal(state.tagRequests, scenario === "stale" ? 0 : 1);
    assert.equal(state.unsafe, false);
  } finally {
    await close();
  }
}
console.log("Publisher: rejected seven invalid contexts; six socket trials with read-only reconciliation");
