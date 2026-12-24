import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
import { setTimeout as sleep } from "node:timers/promises";
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { start } from "../agent.mjs";
import { ports, defaults } from "../src/security.mjs";
import { providers } from "../src/providers.mjs";
async function setup(t) {
  const f = await fixture();
  t.after(() => f.close());
  return { ...f, call: await f.connect() };
}
test("reject unsafe configuration, paths and port overlap", () => {
  for (const overrides of [
    { LOOI_PORT: "1" },
    { DASHBOARD_PORT: "8879" },
    { DASHBOARD_PORT: "11434" },
  ])
    assert.throws(() => ports(overrides));
  for (const e of [
    { OLLAMA_HOST: "https://example.org" },
    { MEMORY_LIMIT: "xyz" },
    { MEMORY_ENABLED: "yes" },
  ])
    assert.throws(() => defaults(e));
  assert.equal(providers({}).configured("openai"), false);
});
test("HTTP authentication, origin, CSRF, security headers, sizes and validation", async (t) => {
  const { call, url, key } = await setup(t);
  const res = await fetch(url + "/api/state");
  assert.equal(res.status, 401);
  assert.match(
    res.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.equal(
    (await call("settings", { tokens: 100 }, { "X-CSRF": "bad" })).status,
    403,
  );
  assert.equal(
    (await call("settings", { tokens: 100 }, { origin: "http://example.org" }))
      .status,
    403,
  );
  assert.equal((await call("login", { key: "incorrect" })).status, 401);
  for (const bad of [
    { commands: true },
    { rate: 0 },
    { ollama: "../x" },
    { instructions: "a".repeat(4000) },
  ])
    assert.equal((await call("settings", bad)).status, 400);
  assert.equal(
    (await call("settings", { instructions: "a".repeat(600000) })).status,
    413,
  );
  assert.equal((await call("settings", { instructions: key })).status, 400);
  assert.ok(!(await (await call("state")).text()).includes(key));
  assert.equal((await fetch(url + "/.env")).status, 404);
  assert.equal((await fetch(url + "/../agent-data/token.private")).status, 404);
});
test("legacy migration is idempotent, explicit facts deduplicate, edit, persist, delete and clear", async (t) => {
  const { call, service, restart, connect } = await setup(t);
  const s = service.store;
  assert.equal(s.recall("default", "favorite").messages.length, 2);
  assert.equal(s.one("SELECT count(*) n FROM facts").n, 0);
  const value = { category: "Preference", text: "Tea" };
  assert.equal((await call("fact", { value })).status, 200);
  assert.equal(
    (await call("fact", { value: { ...value, text: " tea " } })).status,
    409,
  );
  assert.equal(
    (await call("import", { items: [{ ...value, text: "Coffee" }, value] }))
      .status,
    409,
  );
  assert.equal(s.one("SELECT count(*) n FROM facts").n, 1);
  assert.equal(
    (await call("fact", { value: { ...value, text: "password is example" } }))
      .status,
    400,
  );
  assert.equal(
    (await call("fact", { value: { ...value, text: "Green tea" }, id: 1 }))
      .status,
    200,
  );
  assert.match(s.recall("default", "tea").facts, /Green tea/);
  assert.equal((await call("settings", { memory: false })).status, 200);
  s.remember("default", "hello", "world");
  assert.deepEqual(s.recall("default", "tea").messages, []);
  await restart();
  const after = await connect();
  assert.equal(
    (await (await after("history/default")).json()).messages.length,
    2,
  );
  assert.equal(
    (await (await after("state")).json()).facts[0].text,
    "Green tea",
  );
  assert.equal((await after("delete", { table: "facts", id: 1 })).status, 200);
  assert.equal(
    (await after("delete", { table: "allMemory", confirm: "CLEAR" })).status,
    200,
  );
  await restart();
  assert.equal(
    (await (await (await connect())("history/default")).json()).messages.length,
    0,
  );
});
test("provider consent, selection, streaming, local fallback, revocation and rate limit", async (t) => {
  const { call } = await setup(t);
  const chat = (text) => call("chat", { thread: "test", text });
  assert.equal((await call("settings", { provider: "openai" })).status, 403);
  assert.equal((await call("probe", { provider: "gemini" })).status, 403);
  assert.equal((await call("settings", { ollama: "another" })).status, 200);
  const out = (await (await chat("hi")).text())
    .trim()
    .split("\n")
    .map(JSON.parse);
  assert.ok(out[0].partial);
  assert.match(out.at(-1).answer, /another/);
  assert.equal(
    (await call("cloud", { provider: "openai", allow: true })).status,
    200,
  );
  assert.equal(
    (await call("settings", { provider: "openai", fallback: true })).status,
    200,
  );
  assert.match(await (await chat("hi")).text(), /another/);
  assert.equal(
    (await call("cloud", { provider: "openai", allow: false })).status,
    200,
  );
  assert.equal((await (await call("state")).json()).cfg.provider, "ollama");
  await call("settings", { rate: 1 });
  assert.equal((await chat("hi")).status, 429);
});
test("emergency stop cancels concurrent dashboard and official SDK work, blocks new calls, survives restart", async (t) => {
  const { call, root, service, restart, connect } = await setup(t);
  const descriptor = JSON.parse(
    fs.readFileSync(path.join(root, "agent-data/connect.looi-agent.json")),
  );
  const sdk = (path, body) =>
    fetch(descriptor.url + path, {
      headers: {
        authorization: "Bearer " + descriptor.token,
        "content-type": "application/json",
      },
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    });
  const submit = (taskId) =>
    sdk("/tasks", {
      protocolVersion: 1,
      conversationId: "default",
      taskId,
      text: "slow",
    });
  const lastStatus = async (taskId) =>
    (await (await sdk("/tasks/" + taskId + "/events")).json()).events.at(-1)
      ?.status;
  const waitFor = async (fn) => {
    for (let i = 0; i < 100; i++) {
      if (await fn()) return;
      await sleep(20);
    }
    assert.fail("Condition timed out");
  };
  const pending = call("chat", { thread: "second", text: "slow" });
  assert.equal((await submit("original")).status, 202);
  await waitFor(() => service.engine.active.size === 2);
  assert.equal(
    (await call("chat", { thread: "second", text: "hi" })).status,
    409,
  );
  assert.equal((await call("stop", { stopped: true })).status, 200);
  assert.equal((await pending).status, 409);
  await waitFor(async () => (await lastStatus("original")) === "failed");
  assert.equal((await submit("blocked")).status, 202);
  await waitFor(async () => (await lastStatus("blocked")) === "failed");
  assert.equal((await call("chat", { thread: "new", text: "hi" })).status, 423);
  assert.equal(
    (await call("fact", { value: { category: "a", text: "b" } })).status,
    423,
  );
  await restart();
  const again = await connect();
  assert.equal(
    (await again("chat", { thread: "new", text: "hi" })).status,
    423,
  );
  assert.equal((await again("stop", { stopped: false })).status, 200);
  assert.equal(
    (await again("chat", { thread: "new", text: "hi" })).status,
    200,
  );
});
test("timeouts and upstream errors recover without committing failed replies", async (t) => {
  const { call } = await setup(t);
  await call("settings", { timeout: 5 });
  for (const [text, status] of [
    ["slow", 504],
    ["error", 502],
    ["good", 200],
  ])
    assert.equal((await call("chat", { thread: "x", text })).status, status);
  assert.equal((await (await call("history/x")).json()).messages.length, 2);
});
test("file restrictions, traversal, code as text, ranked source references and removal", async (t) => {
  const { call } = await setup(t);
  const upload = (name, content) =>
    call("upload?name=" + encodeURIComponent(name), Buffer.from(content));
  for (const n of ["../x.md", "..\\x.txt", "foo.exe", "invalid.pdf"])
    assert.equal((await upload(n, "abc")).status, 400);
  assert.equal((await upload("large.txt", Buffer.alloc(4194305))).status, 413);
  const res = await upload("example.js", 'throw Error("widget")');
  assert.equal(res.status, 200);
  const { doc } = await res.json();
  assert.equal((await (await call("search?q=widget")).json()).length, 1);
  assert.match(
    await (await call("chat", { thread: "doc", doc, text: "widget" })).text(),
    /example.js/,
  );
  assert.equal((await call("delete", { table: "docs", id: doc })).status, 200);
  assert.equal((await (await call("search?q=widget")).json()).length, 0);
});
test("signed recovery restores data, resets cloud authorization, rejects tampering and traversal", async (t) => {
  const { call, root } = await setup(t);
  await call("fact", { value: { category: "Note", text: "study" } });
  const { name } = await (await call("backup", {})).json();
  await call("delete", { table: "facts", id: 1 });
  await call("cloud", { provider: "gemini", allow: true });
  const restore = (name) => call("restore", { name, confirm: "RESTORE" });
  assert.equal((await restore("../oops")).status, 400);
  assert.equal((await restore(name)).status, 200);
  const state = await (await call("state")).json();
  assert.equal(state.facts.length, 1);
  assert.deepEqual(state.cloud, []);
  fs.appendFileSync(path.join(root, "backups", name), "tamper");
  assert.equal((await restore(name)).status, 400);
});
test("duplicate process and port conflicts fail safely", async (t) => {
  const { opts, restart } = await setup(t);
  await assert.rejects(start(opts), { code: "EADDRINUSE" });
  await restart();
  const server = net.createServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const root = path.join(opts.root, "other");
  await assert.rejects(
    start({
      ...opts,
      root,
      env: { ...opts.env, DASHBOARD_PORT: server.address().port },
    }),
    { code: "EADDRINUSE" },
  );
  assert.equal(server.listening, true);
});

test("external links may open the home page only as a top-level navigation", async (t) => {
  const { url } = await setup(t);
  const { get } = await import("node:http");
  const status = (route, dest = "document", more = {}) =>
    new Promise((resolve, reject) => {
      get(
        url + route,
        {
          headers: {
            "Sec-Fetch-Site": "cross-site",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Dest": dest,
            ...more,
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      ).on("error", reject);
    });
  assert.equal(await status("/"), 200);
  assert.equal(await status("/api/state"), 403);
  assert.equal(await status("/", "iframe"), 403);
  assert.equal(await status("/", "document", { Host: "example.org" }), 403);
  assert.equal(
    await status("/", "document", { "Sec-Fetch-Mode": "cors" }),
    403,
  );
});
