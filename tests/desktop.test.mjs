import test from "node:test";
import assert from "node:assert/strict";
import { computer } from "../src/computer.mjs";
import { fixture } from "./fixture.mjs";
test("desktop shortcuts require explicit per-channel approval and never interpret free text", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const { store, engine } = f.service;
  const sent = [];
  const pc = computer(store, engine, (item) => sent.push(item.id));
  const call = await f.connect();
  assert.equal((await call("desktop/run", { id: "calculator" })).status, 403);
  assert.equal(
    (await call("desktop/access", { id: "calculator", access: "dashboard" }))
      .status,
    200,
  );
  await assert.rejects(pc.voice("Open calculator"));
  await pc.run({ id: "calculator" });
  assert.equal(pc.voice("Open calculator and delete files"), undefined);
  await assert.rejects(pc.run({ id: "calculator", args: ["custom"] }));
  assert.throws(() => pc.configure({ id: "lock", access: "both" }));
  pc.configure({ id: "calculator", access: "both" });
  await pc.voice("Flappy, open calculator.");
  engine.stop(true);
  await assert.rejects(pc.voice("Open calculator"));
  assert.deepEqual(sent, ["calculator", "calculator"]);
});

test("LOOI polite calculator requests keep the same permissions", async () => {
  const sent = [];
  let access = "off";
  const pc = computer(
    { get: () => ({ calculator: access }), audit: () => {} },
    { permitLocal: () => {} },
    (item) => sent.push(item.id),
  );
  await assert.rejects(pc.voice("Please open the calculator."));
  access = "both";
  for (const text of [
    "Please open the calculator.",
    "Can you open the calculator?",
    "Flappy, launch calculator please.",
  ])
    await pc.voice(text);
  for (const text of [
    "the calculator",
    "Do not open calculator",
    "Please open the calculator and open Chrome",
  ])
    assert.equal(pc.voice(text), undefined);
  assert.deepEqual(sent, ["calculator", "calculator", "calculator"]);
});
