import fs from "node:fs";
import { execFileSync } from "node:child_process";
import dotenv from "dotenv";
const git = (...args) => execFileSync("git", args, { maxBuffer: 12000000 });
const files = git("ls-files", "-z").toString().split("\0").filter(Boolean);
const env = fs.existsSync(".env") ? dotenv.parse(fs.readFileSync(".env")) : {};
const values = [env.OPENAI_API_KEY, env.GEMINI_API_KEY];
for (const file of [
  "agent-data/token.private",
  "runtime/backup.key",
  "runtime/dashboard.key",
])
  if (fs.existsSync(file)) values.push(fs.readFileSync(file, "utf8").trim());
if (fs.existsSync("runtime/control.private"))
  values.push(JSON.parse(fs.readFileSync("runtime/control.private")).control);
for (const file of files) {
  if (
    /^(agent-data|logs|knowledge|private-data|runtime|memory|backups|node_modules|test-results)\/|^\.env(?!\.example$)|\.(db|sqlite|zip|tar|tgz|private|key|pem)$/i.test(
      file,
    )
  )
    throw Error("Private filename in index");
  const bytes = git("show", ":" + file);
  if (
    values.some((v) => v && bytes.includes(v)) ||
    (!file.endsWith(".png") &&
      /(sk-[\w-]{20,}|AIza[\w-]{30,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|[a-f0-9]{64})/i.test(
        bytes.toString(),
      ))
  )
    throw Error("Potential secret in " + file);
}
console.log(
  "Reviewed",
  files.length,
  "indexed paths and blobs. No matches for known credentials or blocked paths.",
);
