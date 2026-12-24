import { computer } from "./src/computer.mjs";
import dotenv from "dotenv";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { serveAgent } from "@looi/agent-sdk";
import {
  ports,
  defaults,
  key,
  protect,
  random,
  check,
} from "./src/security.mjs";
import { openStore } from "./src/memory.mjs";
import { providers } from "./src/providers.mjs";
import { createEngine } from "./src/brain.mjs";
import { dashboard } from "./src/server.mjs";

const base = import.meta.dirname;
const json = (file) =>
  JSON.parse(fs.readFileSync(path.join(base, file), "utf8"));
export async function start({
  root = base,
  env = process.env,
  adapters = providers(env),
} = {}) {
  const address = ports(env);
  defaults(env);
  const dist = path.join(base, "dashboard/dist");
  check(fs.existsSync(path.join(dist, "index.html")), "Run npm.cmd run build");
  const runtime = path.join(root, "runtime");
  fs.mkdirSync(runtime, { recursive: true });
  const directory = path.join(root, "agent-data");
  const login = key(path.join(runtime, "dashboard.key")),
    control = random();
  const filter = protect(root, env);
  const clean = (value) =>
    typeof value === "string" && value.includes(control)
      ? "[redacted]"
      : filter(value);
  let ready = false,
    server,
    agent,
    store,
    engine,
    web,
    timer,
    closing;
  const lock = net.createServer((socket) => socket.destroy());
  // A per-installation named pipe prevents a second process even with changed ports.
  const pipe =
    "\\\\.\\pipe\\flappy-" +
    Buffer.from(path.resolve(root).toLowerCase()).toString("base64url");
  await new Promise((resolve, reject) =>
    lock.once("error", reject).listen(pipe, resolve),
  );
  const controlFile = path.join(runtime, "control.private");
  async function shutdown() {
    if (closing) return closing;
    closing = (async () => {
      ready = false;
      clearInterval(timer);
      engine?.cancel();
      web?.dispose();
      if (server)
        await new Promise((resolve) => {
          server.close(resolve);
          server.closeAllConnections();
        });
      await agent?.close();
      for (let i = 0; engine?.active.size && i < 40; i++)
        await new Promise((r) => setTimeout(r, 50));
      store?.close();
      if (fs.existsSync(controlFile)) fs.unlinkSync(controlFile);
      await new Promise((r) => lock.close(r));
    })();
    return closing;
  }
  try {
    store = openStore(root, env, clean);
    engine = createEngine(store, adapters, clean);
    const desktop = computer(store, engine);
    web = dashboard({
      desktop,
      root,
      dist,
      store,
      engine,
      ports: address,
      clean,
      login,
      control,
      shutdown,
      pkg: json("package.json"),
      sdk: json("node_modules/@looi/agent-sdk/package.json").version,
      adapters,
      agentReady: () => ready,
    });
    await new Promise((resolve, reject) => {
      server = web.app.listen(address.web, "127.0.0.1", (err) =>
        err ? reject(err) : resolve(),
      );
    });
    server.headersTimeout = 10000;
    server.requestTimeout = 30000;
    agent = await serveAgent({
      directory,
      port: address.agent,
      description: "Flappy - Personal Intelligent AI Assistant",
      usageGuidance:
        "Use Flappy for conversation, learning, planning and assistance.",
      listConversations: async () => [{ id: "default", title: "Flappy" }],
      execute: async ({ text, emit, signal }) => {
        try {
          engine.permitLocal();
          signal.throwIfAborted();
          const shortcut = desktop.voice(text);
          if (shortcut) return await shortcut;
          emit({ status: "running", text: "Flappy is thinking..." });
          const body = await engine.enqueue({ text, signal, source: "looi" });
          signal.throwIfAborted();
          return { body };
        } catch (err) {
          if (!signal.aborted)
            emit({
              status: "failed",
              text: err.safe
                ? err.message
                : "Flappy could not complete the request.",
            });
        }
      },
    });
    fs.writeFileSync(
      controlFile,
      JSON.stringify({ port: address.web, control }),
      { mode: 0o600 },
    );
    store.audit("Services started");
    ready = true;
    await engine.probe("ollama");
    timer = setInterval(() => {
      store.prune();
      void engine.probe("ollama");
    }, 30000);
    return { shutdown, store, engine, address };
  } catch (error) {
    await shutdown();
    throw error;
  }
}
if (import.meta.main) {
  dotenv.config({ path: path.join(base, ".env"), quiet: true });
  try {
    const service = await start();
    console.log("Flappy 3.0 ready · http://127.0.0.1:" + service.address.web);
    process.once("SIGINT", service.shutdown);
    process.once("SIGTERM", service.shutdown);
  } catch (err) {
    console.error(
      err.code === "EADDRINUSE"
        ? "Flappy or a required port is already in use"
        : err.safe
          ? err.message
          : "Startup failed. Check configuration, data and dependencies.",
    );
    process.exitCode = 1;
  }
}
