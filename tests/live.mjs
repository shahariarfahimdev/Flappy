import { fixture } from "./fixture.mjs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import assert from "node:assert/strict";
const f = await fixture(true);
try {
  const config = path.join(f.root, "agent-data/connect.looi-agent.json");
  for (const args of [
    ["check"],
    [
      "test",
      "--conversation",
      "default",
      "--text",
      "What is my favorite programming language? Reply with only its name.",
      "--wait",
      "120",
    ],
  ]) {
    const child = spawn(
      process.execPath,
      [
        "node_modules/@looi/agent-sdk/bin/looi-agent.mjs",
        ...args,
        "--config",
        config,
      ],
      { stdio: ["ignore", "inherit", "inherit"] },
    );
    const [code] = await once(child, "close");
    assert.equal(code, 0);
  }
  const content = f.service.store.one(
    "SELECT content FROM messages WHERE thread='default' ORDER BY id DESC LIMIT 1",
  ).content;
  assert.ok(/\bjava\b/i.test(content), "Recall failed");
  console.log("Official SDK and local Ollama recalled synthetic preference");
  const call = await f.connect();
  const response = await call("chat", {
    thread: "demo",
    text: "Explain recursion in about 90 words.",
  });
  const stream = (await response.text()).trim().split("\n").map(JSON.parse);
  assert.ok(stream.at(-1).answer?.length > 0);
  console.log("Live dashboard response received, stream frames", stream.length);
} finally {
  await f.close();
}
