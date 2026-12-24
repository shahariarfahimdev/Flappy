import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { start } from "../agent.mjs";

async function free() {
  const s = net.createServer();
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const port = s.address().port;
  await new Promise((r) => s.close(r));
  return port;
}
export const mock = {
  configured: () => true,
  probe: async () => [{ name: "llama3.2:latest" }],
  async *generate(p, c, messages, signal) {
    const text = messages.at(-1).content;
    if (text.endsWith("slow")) await delay(30000, null, { signal });
    if (text.endsWith("error") || p === "openai") throw Error();
    yield "Test response " + c[p] + " ".repeat(180);
    yield "\n\n**Markdown**\n\n<script>alert(1)</script>\n\n";
    yield "Complete";
  },
};
export async function fixture(real = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "flappy-tests-"));
  const env = { LOOI_PORT: await free(), DASHBOARD_PORT: await free() };
  fs.mkdirSync(path.join(root, "memory"));
  fs.writeFileSync(
    path.join(root, "memory/conversations.json"),
    JSON.stringify([
      { role: "user", content: "My favorite programming language is Java." },
      { role: "assistant", content: "You like Java." },
    ]),
  );
  const opts = { root, env, ...(real ? {} : { adapters: mock }) };
  let service = await start(opts);
  const url = "http://127.0.0.1:" + env.DASHBOARD_PORT;
  const key = fs.readFileSync(path.join(root, "runtime/dashboard.key"), "utf8");
  async function connect() {
    const res = await fetch(url + "/api/login", {
      method: "POST",
      headers: {
        connection: "close",
        origin: url,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ key }),
    });
    if (!res.ok) throw Error("Login failed");
    const headers = {
      connection: "close",
      cookie: res.headers.get("set-cookie").split(";")[0],
      "X-CSRF": (await res.json()).csrf,
      origin: url,
    };
    return (route, body, extra = {}) =>
      fetch(url + "/api/" + route, {
        headers: {
          ...headers,
          ...(body
            ? {
                "Content-Type": Buffer.isBuffer(body)
                  ? "application/octet-stream"
                  : "application/json",
              }
            : {}),
          ...extra,
        },
        ...(body
          ? {
              method: "POST",
              body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
            }
          : {}),
      });
  }
  return {
    url,
    key,
    root,
    env,
    opts,
    get service() {
      return service;
    },
    connect,
    async restart() {
      await service.shutdown();
      service = await start(opts);
    },
    async close() {
      await service.shutdown();
      if (
        path.dirname(root) === os.tmpdir() &&
        path.basename(root).startsWith("flappy-tests-")
      )
        fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
    },
  };
}
