import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { ports, check } from "../src/security.mjs";
const dir = path.resolve(import.meta.dirname, "..");
dotenv.config({ path: path.join(dir, ".env"), quiet: true });
const [action, name] = process.argv.slice(2);
try {
  const { web, agent } = ports(process.env),
    url = "http://127.0.0.1:" + web;
  const file = path.join(dir, "runtime/control.private");
  const fetchLocal = (route, config = {}) =>
    fetch(url + route, {
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      ...config,
    });
  const status = async () => {
    try {
      const state = await (
        await fetchLocal("/health", { signal: AbortSignal.timeout(1000) })
      ).json();
      return state.app === "Flappy" && state.ready;
    } catch {
      return false;
    }
  };
  const running = await status();
  if (action === "status") {
    console.log(
      "Flappy " +
        (running ? "online" : "unavailable") +
        " | " +
        url +
        " | agent port " +
        agent,
    );
    process.exitCode = running ? 0 : 2;
  } else if (action === "ports") {
    console.log(web, agent);
  } else {
    check(running && fs.existsSync(file), "No managed instance is running");
    const info = JSON.parse(fs.readFileSync(file));
    check(
      info.port === web && typeof info.control === "string",
      "Instance does not match",
    );
    const res = await fetchLocal("/control", {
      method: "POST",
      headers: {
        "X-Control": info.control,
        "X-Action": action,
        ...(name ? { "X-Snapshot": name } : {}),
      },
    });
    check(res.ok, "Management request rejected");
    const response = await res.json();
    if (action === "stop") {
      for (let i = 0; fs.existsSync(file) && i < 100; i++)
        await new Promise((r) => setTimeout(r, 100));
      check(!fs.existsSync(file), "Shutdown timed out");
    }
    console.log(response.name || "Operation complete");
  }
} catch (e) {
  console.error(
    e.safe
      ? e.message
      : "Management failed. Check configuration and local service.",
  );
  process.exitCode = 1;
}
