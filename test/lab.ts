import { Effect } from "effect";
import { createHash } from "node:crypto";
import {
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  rmSync,
  readFileSync,
  symlinkSync,
  existsSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

type Asset = { name: string; digest: string; id: number; state: string };
type Release = {
  id: number;
  tag_name: string;
  target_commitish: string;
  draft: boolean;
  immutable: boolean;
  prerelease: boolean;
  author: { login: string };
  body: string;
  assets: Asset[];
};
const digest = (data: Buffer) => "sha256:" + createHash("sha256").update(data).digest("hex");

export async function open(name = "tiny") {
  const tiny = name === "tiny";
  const dir = mkdtempSync(join(tmpdir(), "bl-"));
  const fixture = tiny ? "recall" : name;
  const captured: Release = JSON.parse(readFileSync(join(import.meta.dir, fixture + ".json"), "utf8"));
  const repo = `uinaf/${fixture}`;
  const sha =
    fixture === "recall"
      ? "a54eba31ccb35f6d009a358e5aa279612e0f7bff"
      : "2b52d6d3404dc88ede6ea77768e5cfba0b181463";
  const tag = captured.tag_name;
  const base = `/repos/${repo}`;
  mkdirSync(join(dir, "input"));
  const files = new Map<string, Buffer>();
  if (tiny) files.set("sample", Buffer.from("trial"));
  else
    for (const a of captured.assets) {
      const live = process.env.BLOODLETTER_FIXTURES === "live";
      const bytes = live
        ? readFileSync(join(import.meta.dir, "inputs", fixture, a.name))
        : Buffer.concat([Buffer.from([0, 255, 128]), Buffer.from(a.name)]);
      if (live) assert.equal(digest(bytes), a.digest);
      else a.digest = digest(bytes);
      files.set(a.name, bytes);
    }
  if (!tiny && process.env.BLOODLETTER_FIXTURES !== "live") {
    const manifest = captured.assets.find((asset) => !asset.name.endsWith(".tar.gz"));
    assert.ok(manifest);
    const sums = captured.assets.filter((asset) => asset !== manifest)
      .map((asset) => `${asset.digest.slice(7)}  ${asset.name}\n`).join("");
    const bytes = Buffer.from(sums);
    manifest.digest = digest(bytes);
    files.set(manifest.name, bytes);
  }
  const assets = Array.from(files, ([name, bytes]) => ({ name, digest: digest(bytes) }));
  for (const [file, data] of files) writeFileSync(join(dir, "input", file), data);
  writeFileSync(join(dir, "verified.json"), JSON.stringify({ repo, sha, tag, assets }));
  const state = {
    history: new Map<string, unknown>(),
    historyReads: [] as string[],
    release: null as Release | null,
    tag: "",
    changes: [] as string[],
    lost: false,
    invisible: false,
    readError: false,
    damage: false,
    duplicate: false,
    before: false,
    reject: false,
    stale: null as Release | null,
    downloads: new Map<number, Buffer>(),
    received: [] as string[],
    unsafe: false,
    slow: false,
    reads: new Set<number>(),
    hold: false,
    staleDetail: false,
    loseTag: false,
    tagRequests: 0,
    interruptAt: 0,
    staleAt: 0,
    loseAt: 0,
    kill: undefined as undefined | (() => void),
    rejected: 0,
    wrongDraftId: false,
    main: sha,
  };
  const gate = Promise.withResolvers<void>();
  let arrivals = 0;
  const server = createServer(async (req, res) => {
    if (process.env.TRACE) console.error(req.method, req.url, dir);
    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;
    const reply = (status: number, value: unknown) => {
      res.writeHead(status, { Connection: "close" });
      res.end(Buffer.isBuffer(value) ? value : JSON.stringify(value));
    };
    if (req.method === "GET") {
      const r = state.release;
      if (path === "/ready") return reply(200, { ready: true });
      if (path.startsWith(`${base}/actions/runs/`)) {
        const key = path.slice(`${base}/actions/runs/`.length) + url.search;
        state.historyReads.push(key);
        return state.history.has(key) ? reply(200, state.history.get(key)) : reply(404, {});
      }
      if (state.slow) await Bun.sleep(80);
      if (state.readError) return reply(503, {});
      if (path === `${base}/git/ref/heads/main`)
        return reply(200, { object: { type: "commit", sha: state.main } });
      if (path === `${base}/git/ref/tags/${tag}`)
        return reply(200, { object: { type: "commit", sha: state.tag } });
      if (path === `${base}/releases`) {
        const item = state.invisible ? state.stale : r;
        return reply(200, item ? (state.duplicate ? [item, item] : [item]) : []);
      }
      if (r && path === `${base}/releases/${r.id}`)
        return reply(200, state.staleDetail ? state.stale : r);
      const data = state.downloads.get(Number(path.split("/").at(-1)));
      if (path.startsWith(`${base}/releases/assets/`) && data) {
        state.reads.add(Number(path.split("/").at(-1)));
        return reply(200, state.damage ? Buffer.from("bad") : data);
      }
      return reply(404, {});
    }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (path === `${base}/git/refs` && req.method === "POST") {
      state.tagRequests++;
      assert.deepEqual(JSON.parse(body.toString()), { ref: `refs/tags/${tag}`, sha });
      if (state.hold) {
        if (++arrivals === 2) gate.resolve();
        await gate.promise;
      }
      if (state.tag) {
        state.rejected++;
        return reply(422, {});
      }
      state.tag = sha;
      if (state.loseTag) return res.destroy();
      return reply(201, { object: { sha } });
    }
    const r = state.release;
    state.stale = structuredClone(r);
    state.received.push(req.method + " " + url.pathname + url.search);
    if (state.reject) return reply(422, {});
    if (state.before) return res.destroy();
    if (!r && req.method === "POST" && path === `${base}/releases`) {
      assert.equal(state.tag, sha);
      const draft = JSON.parse(body.toString());
      assert.equal(draft.draft, true);
      assert.equal(draft.target_commitish, sha);
      assert.equal(draft.tag_name, tag);
      state.release = { ...captured, ...draft, immutable: false, assets: [] };
      state.changes.push("create");
    } else if (r?.draft && path === `${base}/releases/${r.id}/assets` && req.method === "POST") {
      const key = url.searchParams.get("name") ?? "";
      if (r.assets.some((a) => a.name === key)) {
        state.rejected++;
        return reply(422, {});
      }
      if (!files.get(key)?.equals(body)) state.unsafe = true;
      const id = 101 + r.assets.length;
      r.assets.push({ name: key, digest: digest(body), id, state: "uploaded" });
      state.downloads.set(id, body);
      state.reads.clear();
      state.changes.push("upload:" + key);
    } else if (r?.draft && path === `${base}/releases/${r.id}` && req.method === "PATCH") {
      assert.deepEqual(JSON.parse(body.toString()), req.headers.authorization
        ? { draft: false, body: "Release notes\n", name: tag }
        : { draft: false });
      if (r.assets.length !== files.size || state.damage || state.tag !== sha) state.unsafe = true;
      if (r.assets.some((a) => !state.reads.has(a.id))) state.unsafe = true;
      r.draft = false;
      r.immutable = true;
      state.changes.push("publish");
    } else if (r?.immutable && req.method === "PATCH" && path === `${base}/releases/${r.id}`) {
      state.rejected++;
      return reply(422, {});
    } else {
      state.unsafe = true;
      return reply(422, {});
    }
    if (state.changes.length === state.staleAt) state.invisible = state.staleDetail = true;
    if (state.kill && (state.interruptAt === 0 || state.changes.length === state.interruptAt)) {
      state.kill();
      state.kill = undefined;
      return res.destroy();
    }
    if (state.lost || state.changes.length === state.loseAt) return res.destroy();
    reply(req.method === "POST" ? 201 : 200, state.wrongDraftId ? { ...state.release, id: 7 } : state.release);
  });
  await new Promise<void>((resolve, reject) =>
    server.once("error", reject).listen(join(dir, "github.sock"), resolve),
  );
  const ready = await fetch("http://localhost/ready", {
    unix: join(dir, "github.sock"),
    signal: AbortSignal.timeout(3000),
  });
  assert.deepEqual(await ready.json(), { ready: true });
  const other = join(dir, "runner2");
  mkdirSync(other);
  mkdirSync(join(other, "input"));
  for (const [file, data] of files) writeFileSync(join(other, "input", file), data);
  writeFileSync(join(other, "verified.json"), JSON.stringify({ repo, sha, tag, assets }));
  symlinkSync(join(dir, "github.sock"), join(other, "github.sock"));
  function act(
    owner = "run1",
    cwd = dir,
    interrupt = false,
    mode: "start" | "resume" | "reconcile" | "deliver" = "resume",
    attempt?: string,
  ) {
    return Effect.runPromise(
      Effect.promise(async () => {
        const args = mode === "deliver" ? [mode] : [mode, owner];
        const child = Bun.spawn([join(import.meta.dir, "..", "bloodletter"), ...args], {
          cwd,
          env: {
            PATH: "/usr/bin:/bin",
            HOME: cwd,
            ...(attempt === undefined ? {} : { GITHUB_RUN_ATTEMPT: attempt, GITHUB_RUN_ID: owner }),
          },
          stdout: "pipe",
          stderr: "pipe",
        });
        if (interrupt) state.kill = () => child.kill("SIGKILL");
        const [out, err, code] = await Promise.all([
          new Response(child.stdout).text(),
          new Response(child.stderr).text(),
          child.exited,
        ]);
        if (interrupt) {
          assert.equal(child.signalCode, "SIGKILL");
          return "killed";
        }
        assert.ok(out, err);
        const status = JSON.parse(out).state;
        if (status === "unresolved") {
          if (!existsSync(join(cwd, "verified.json"))) assert.match(err, /verified.json: not found/);
          else if (state.readError) assert.match(err, /503/);
          else assert.match(err, /Empty reply|reset by peer/, err);
        }
        if (process.env.TRACE) console.error(status, err);
        assert.equal(code, status === "complete" ? 0 : 1);
        return status;
      }),
    );
  }
  async function close() {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(dir, { force: true, recursive: true });
  }
  function restore() {
    state.tag = sha;
    state.release = structuredClone(captured);
    for (const asset of captured.assets)
      state.downloads.set(asset.id, readFileSync(join(dir, "input", asset.name)));
  }
  function draft() {
    const release = state.release;
    assert.ok(release?.draft);
    return release;
  }
  async function publish(attempt: string, env: Record<string, string> = {}) {
    const bin = join(dir, "bin");
    if (!existsSync(bin)) {
      mkdirSync(bin);
      for (const program of ["curl", "gh"])
        symlinkSync(join(import.meta.dir, "transport.py"), join(bin, program));
      writeFileSync(join(dir, "notes.md"), "Release notes\n");
    }
    const child = Bun.spawn([join(import.meta.dir, "..", "bloodletter"), "publish"], {
      cwd: dir,
      env: {
        PATH: `${bin}:/usr/bin:/bin`, HOME: dir, GH_TOKEN: "fixture",
        GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_RUN_ID: "123", GITHUB_RUN_ATTEMPT: attempt,
        GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main",
        GITHUB_WORKFLOW_REF: `${repo}/.github/workflows/release.yml@refs/heads/main`, ...env,
      },
      stdout: "pipe", stderr: "pipe",
    });
    const [out, err, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    const result = JSON.parse(out).state;
    assert.equal(code, result === "complete" ? 0 : 1, err);
    if (result === "unresolved") assert.match(err, /Empty reply|reset by peer/, err);
    return result;
  }
  return { state, act, publish, close, restore, files, draft, other, dir };
}
