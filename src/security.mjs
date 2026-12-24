import { z } from "zod";
import { timingSafeEqual, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function check(ok, message = "Invalid request", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { safe: true, status });
}
export const same = (a, b) =>
  typeof a === "string" &&
  typeof b === "string" &&
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const random = () => randomBytes(32).toString("base64url");
export function key(file) {
  if (!fs.existsSync(file))
    fs.writeFileSync(file, random(), { flag: "wx", mode: 0o600 });
  const s = fs.readFileSync(file, "utf8").trim();
  check(/^[\w-]{43}$/.test(s) || (path.basename(file) === "dashboard.key" && /^(?:[a-z]{2,6}-){4}\d{4}$/.test(s)), "Invalid local key");
  return s;
}
const sensitive =
  /(?:\b(?:password|passwd|passphrase|api[ _-]?key|auth(?:entication)?[ _-]?token|access[ _-]?token|secret|token|pin|private[ _-]?key)\b["']?\s*(?:is\b|[:=]|was\b)\s*\S+|bearer\s+\S+|sk-[\w-]{12,}|AIza[\w-]{20,}|gh[pousr]_\w{20,}|github_pat_\w+|AKIA[A-Z0-9]{16}|-----BEGIN [\w ]*PRIVATE KEY|[a-f\d]{48,}|eyJ[\w-]+\.[\w-]+\.[\w-]+|:\/\/[^/\s:]+:[^/\s]+@)/i;
export function protect(root, env) {
  const secrets = [env.OPENAI_API_KEY, env.GEMINI_API_KEY];
  for (const file of [
    "agent-data/token.private",
    "runtime/dashboard.key",
    "runtime/backup.key",
  ]) {
    const p = path.join(root, file);
    if (fs.existsSync(p)) secrets.push(fs.readFileSync(p, "utf8").trim());
  }
  return (value) => {
    if (
      typeof value !== "string" ||
      sensitive.test(value) ||
      secrets.some((s) => s && value.includes(s))
    )
      return "[redacted]";
    return value;
  };
}
export const required = (n = 200) =>
  z
    .string()
    .trim()
    .min(1)
    .max(n)
    .refine((x) => !x.includes("\0"));
export const id = z.string().regex(/^[a-z0-9-]{1,48}$/i);
export const provider = z.enum(["ollama", "openai", "gemini"]);
const model = z
  .string()
  .regex(/^[\w][\w.:/-]{0,119}$/)
  .refine((x) => !x.includes(".."));
const num = (a, b) => z.number().int().min(a).max(b);
export const settings = z.strictObject({
  provider,
  ollama: model,
  openai: model,
  gemini: model,
  fallback: z.boolean(),
  timeout: num(5, 300),
  tokens: num(32, 4096),
  temperature: z.number().min(0).max(2),
  memory: z.boolean(),
  days: num(0, 3650),
  context: num(2, 100),
  rate: num(1, 120),
  name: required(40),
  style: required(120),
  tone: required(100),
  length: required(80),
  humor: num(0, 10),
  formality: num(0, 10),
  instructions: z.string().max(3000),
  preset: required(80),
  theme: z.enum(["dark", "light"]),
});
export function defaults(e) {
  check(
    !e.OLLAMA_HOST ||
      /^http:\/\/(127\.0\.0\.1|localhost):11434\/?$/.test(e.OLLAMA_HOST),
    "Only loopback Ollama on 11434 is allowed",
  );
  return settings.parse({
    provider: "ollama",
    ollama: e.OLLAMA_MODEL || "llama3.2",
    openai: e.OPENAI_MODEL || "gpt-4.1-mini",
    gemini: e.GEMINI_MODEL || "gemini-2.5-flash",
    fallback: false,
    timeout: 120,
    tokens: 512,
    temperature: 0.6,
    memory:
      z.enum(["true", "false"]).parse(e.MEMORY_ENABLED || "true") === "true",
    days: 0,
    context: Number(e.MEMORY_LIMIT || 50),
    rate: 20,
    name: e.FLAPPY_NAME || "Flappy",
    style: "Natural conversation",
    tone: "Warm and encouraging",
    length: "Concise",
    humor: 4,
    formality: 3,
    instructions: "",
    preset: "Friendly Companion",
    theme: "dark",
  });
}
export function ports(e) {
  const port = z.coerce.number().int().min(1024).max(65535);
  const agent = port.parse(e.LOOI_PORT || 8879),
    web = port.parse(e.DASHBOARD_PORT || 8880);
  check(
    new Set([agent, web, 11434]).size === 3,
    "Choose distinct service ports",
  );
  return { agent, web };
}
export function limiter() {
  let hits = [];
  return (limit) => {
    const now = Date.now();
    hits = hits.filter((t) => now - t < 60000);
    check(
      hits.length < limit,
      "Rate limit reached. Try again in a minute.",
      429,
    );
    hits.push(now);
  };
}
