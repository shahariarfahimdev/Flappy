import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
import { retrieve, search } from "../src/retrieval.mjs";
test("library ranking, follow-up, cloud consent and review-only memory suggestions", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const call = await f.connect();
  const s = f.service.store;
  const upload = () =>
    call(
      "upload?name=examples.md",
      Buffer.from("Orchids thrive in filtered light."),
    );
  assert.equal((await upload()).status, 200);
  assert.equal((await upload()).status, 409);
  await call("upload?name=notes.txt", Buffer.from("Orchid potting mix."));
  assert.equal(search(s, "orchid").length, 2);
  assert.equal(retrieve(s, "Summarize this", "all", []).length, 2);
  assert.equal(
    retrieve(s, "Tell me more", "all", [{ role: "user", content: "Orchid" }])
      .length,
    2,
  );
  const answer = await (
    await call("chat", { doc: "all", thread: "library", text: "Orchid" })
  ).text();
  assert.ok(answer.includes("examples.md") && answer.includes("notes.txt"));
  assert.equal((await (await call("suggestions")).json()).length, 1);
  assert.equal(s.one("SELECT count(*) n FROM facts").n, 0);
  const snap = s.backup();
  await call("delete", { table: "docs", id: 1 });
  assert.equal(search(s, "orchid").length, 1);
  s.restore(snap);
  assert.equal(search(s, "orchid").length, 2);
  await call("cloud", { provider: "gemini", allow: true });
  await call("settings", { provider: "gemini" });
  assert.equal(
    (await call("chat", { doc: "all", thread: "library", text: "Orchid" }))
      .status,
    403,
  );
  await call("settings", { memory: false });
  assert.deepEqual(await (await call("suggestions")).json(), []);
});
