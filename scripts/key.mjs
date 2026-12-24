import fs from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
try {
  const key = fs
    .readFileSync(new URL("../runtime/dashboard.key", import.meta.url), "utf8")
    .trim();
  if (!/^(?:[\w-]{43}|(?:[a-z]{2,6}-){4}\d{4})$/.test(key)) throw Error();
  execFileSync(path.join(process.env.SystemRoot, "System32", "clip.exe"), [], {
    input: Buffer.from(key, "ascii"),
    stdio: ["pipe", "ignore", "ignore"],
  });
  console.log(
    "Dashboard key copied. Paste into the Flappy unlock form, then clear the clipboard.",
  );
} catch {
  console.error("Could not copy the local key. Start Flappy first.");
  process.exitCode = 1;
}
