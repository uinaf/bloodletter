import { assert, choice, host, test } from "@anomaly/tear/mbt";
import { open } from "./lab.ts";

type Act = { op: "resume" | "replacement" | "rival" | "stale" | "fresh" | "lost" | "normal" };
type App = Awaited<ReturnType<typeof open>>;
const api = host<App, Act, string, { changes: string[]; requests: number; unsafe: boolean }>({
  open: async () => {
    const app = await open();
    assert(
      (await app.act("run1", app.dir, false, "start")) === "inspect",
      "created",
      "could not create",
    );
    return app;
  },
  act: async (app, a) => {
    switch (a.op) {
      case "stale":
      case "fresh":
        app.state.invisible = a.op === "stale";
        return a.op;
      case "lost":
      case "normal":
        app.state.lost = a.op === "lost";
        return a.op;
      case "rival":
        return app.act("run2", app.other);
      case "resume":
        return app.act();
      case "replacement":
        return app.act("run1", app.other);
    }
  },
  observe: async (app) => ({
    changes: [...app.state.changes],
    requests: app.state.received.length,
    unsafe: app.state.unsafe,
  }),
  close: (app) => app.close(),
});
export default test<Act, { progress: number; visible: boolean }, { api: typeof api }>({
  id: "serialized-recovery",
  maxSteps: 10,
  hosts: { api },
  state: () => ({ progress: 1, visible: true }),
  choices: () => [
    choice<Act>({ op: "resume" }, 3),
    choice<Act>({ op: "replacement" }, 2),
    choice<Act>({ op: "rival" }),
    choice<Act>({ op: "stale" }),
    choice<Act>({ op: "fresh" }),
    choice<Act>({ op: "lost" }),
    choice<Act>({ op: "normal" }),
  ],
  act(w, a) {
    if (a.op === "stale" || a.op === "fresh") w.state.visible = a.op === "fresh";
    if (w.state.visible && (a.op === "resume" || a.op === "replacement"))
      w.state.progress = Math.min(w.state.progress + 1, 3);
    w.hosts.api.send(a);
  },
  check(w) {
    const { changes, requests, unsafe } = w.snapshots.api;
    const expected = ["create", "upload:sample", "publish"].slice(0, w.state.progress);
    assert(JSON.stringify(changes) === JSON.stringify(expected), "progress", JSON.stringify(changes));
    assert(requests === changes.length, "one-request-per-change", String(requests));
    assert(!unsafe, "verified-writes", "unexpected mutation");
  },
});
