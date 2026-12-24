import { integrations } from "./integrations.mjs";
import express from "express";
import helmet from "helmet";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  check,
  required,
  id,
  provider,
  limiter,
  settings,
  same,
  random,
} from "./security.mjs";
import { fact, task } from "./memory.mjs";
import { suggestions } from "./retrieval.mjs";
import { search, indexDocument } from "./knowledge.mjs";

const row = z.number().int().positive();
function cpu() {
  const times = os.cpus().map((c) => c.times);
  return {
    total: times.reduce(
      (a, c) => a + Object.values(c).reduce((s, n) => s + n, 0),
      0,
    ),
    idle: times.reduce((a, c) => a + c.idle, 0),
  };
}
export function dashboard({
  root,
  dist,
  store: s,
  engine: e,
  adapters,
  ports,
  clean,
  login,
  shutdown,
  control,
  pkg,
  sdk,
  desktop,
  agentReady,
}) {
  const tools = integrations(e);
  tools.register("task", (b) =>
    s.saveTask(b.value, row.optional().parse(b.id)),
  );
  tools.register("index", (name, bytes) =>
    indexDocument(s, name, bytes, clean, e.permitLocal),
  );
  const app = express(),
    host = "127.0.0.1:" + ports.web,
    origin = "http://" + host;
  const sessions = new Map(),
    attempt = limiter(),
    limit = limiter(),
    uploads = limiter();
  let prev = cpu(),
    cpuUsage = null,
    uploading = false;
  const sample = setInterval(() => {
    const now = cpu();
    if (now.total > prev.total)
      cpuUsage = Math.round(
        100 * (1 - (now.idle - prev.idle) / (now.total - prev.total)),
      );
    prev = now;
  }, 3000);
  sample.unref();
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          objectSrc: ["'none'"],
          baseUri: ["'none'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          imgSrc: ["'self'", "data:"],
        },
      },
      strictTransportSecurity: false,
    }),
  );
  app.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    check(
      req.headers.host === host &&
        (!req.headers.origin || req.headers.origin === origin) &&
        (req.headers["sec-fetch-site"] !== "cross-site" ||
          (req.method === "GET" &&
            req.path === "/" &&
            req.headers["sec-fetch-mode"] === "navigate" &&
            req.headers["sec-fetch-dest"] === "document")),
      "Origin denied",
      403,
    );
    if (
      req.method === "POST" &&
      req.path === "/control" &&
      !req.headers.origin &&
      same(req.get("X-Control"), control)
    ) {
      const command = req.get("X-Action");
      if (command === "stop") {
        res.json({ ok: true });
        setImmediate(shutdown);
        return;
      }
      e.permitLocal();
      if (command === "backup") return res.json({ name: s.backup() });
      check(
        command === "restore" &&
          !uploading &&
          [...e.active.keys()].every((k) => k.startsWith("probe:")),
        "Cannot restore now",
        409,
      );
      s.restore(req.get("X-Snapshot"));
      return res.json({ ok: true });
    }
    if (req.method !== "GET" && req.method !== "HEAD")
      check(
        req.method === "POST" && req.headers.origin === origin,
        "Origin denied",
        403,
      );
    next();
  });
  app.use(express.static(dist, { index: "index.html", redirect: false }));
  app.get("/health", (_, res) =>
    res.json({ app: "Flappy", ready: agentReady() }),
  );
  app.use("/api", (req, res, next) => {
    check(agentReady(), "Starting", 503);
    const sid = req.headers.cookie?.match(/(?:^|;\s*)flappy=([\w-]+)/)?.[1];
    const session = sessions.get(sid);
    if (req.path === "/login" && req.method === "POST") {
      attempt(12);
      return next();
    }
    check(session && session.until > Date.now(), "Unlock the dashboard", 401);
    if (req.method === "POST")
      check(same(req.get("X-CSRF"), session.csrf), "CSRF check failed", 403);
    if (req.path !== "/stop") limit(300);
    res.locals.sid = sid;
    res.locals.csrf = session.csrf;
    next();
  });
  app.use(express.json({ limit: "512kb", strict: true }));
  app.post("/api/login", (req, res) => {
    if (!same(req.body?.key, login)) {
      s.audit("Unlock denied", "security");
      check(false, "Invalid dashboard key", 401);
    }
    const sid = random(),
      csrf = random();
    if (sessions.size >= 12) sessions.delete(sessions.keys().next().value);
    sessions.set(sid, { csrf, until: Date.now() + 43200000 });
    res.cookie("flappy", sid, {
      sameSite: "strict",
      httpOnly: true,
      path: "/api",
      maxAge: 43200000,
    });
    s.audit("Dashboard unlocked", "security");
    res.json({ csrf });
  });
  app.post("/api/logout", (_, res) => {
    sessions.delete(res.locals.sid);
    res.clearCookie("flappy", { path: "/api" });
    res.json({ ok: true });
  });
  app.get("/api/state", (_, res) => {
    s.prune();
    const cfg = s.config();
    const counts = s.one(
      "SELECT count(*) requests, round(avg(CASE WHEN event LIKE 'Reply%' THEN ms END)) latency,sum(event LIKE 'Reply%') replies FROM events WHERE ms IS NOT NULL",
    );
    res.json({
      csrf: res.locals.csrf,
      desktop: desktop.list(),
      cfg,
      counts,
      cloud: e.cloud(),
      keys: Object.fromEntries(
        ["openai", "gemini"].map((p) => [p, adapters.configured(p)]),
      ),
      health: e.health,
      stopped: e.stopped(),
      ports,
      version: pkg.version,
      sdk,
      agent: agentReady(),
      descriptor: fs.existsSync(
        path.join(root, "agent-data/connect.looi-agent.json"),
      ),
      dependencies: { ...pkg.dependencies, ...pkg.devDependencies },
      node: process.version,
      platform: os.type() + " " + os.release(),
      cpu: cpuUsage,
      ram: Math.round((1 - os.freemem() / os.totalmem()) * 100),
      uptime: Math.floor(process.uptime()),
      events: s.all("SELECT * FROM events ORDER BY id DESC LIMIT 100"),
      requests: s.all(
        "SELECT * FROM events WHERE ms IS NOT NULL ORDER BY id DESC LIMIT 40",
      ),
      looi: s.all(
        "SELECT * FROM events WHERE source='looi' ORDER BY id DESC LIMIT 30",
      ),
      threads: s.all(
        "SELECT thread,substr(content,1,65) title,count(*) count,max(time) time FROM messages WHERE role='user' GROUP BY thread ORDER BY time DESC",
      ),
      facts: s.all(
        "SELECT id,text,category,time FROM facts ORDER BY time DESC",
      ),
      tasks: s
        .all("SELECT * FROM tasks ORDER BY done, due='',due,time DESC")
        .map((t) => ({ ...t, done: !!t.done })),
      docs: s.all(
        "SELECT docs.*,count(chunks.id) parts FROM docs JOIN chunks ON docs.id=doc GROUP BY docs.id ORDER BY time DESC",
      ),
      backups: s.backups(),
    });
  });
  app.get("/api/history/:id", (req, res) => {
    const thread = id.parse(req.params.id);
    res.json({
      messages: s.all(
        "SELECT * FROM messages WHERE thread=? ORDER BY id",
        thread,
      ),
      summary: s.summary(thread),
    });
  });
  app.get("/api/suggestions", (_, res) => res.json(suggestions(s, clean)));
  app.get("/api/passage/:doc/:part", (req, res) => {
    const p = s.one(
      "SELECT text FROM chunks WHERE doc=? AND part=?",
      row.parse(Number(req.params.doc)),
      row.parse(Number(req.params.part)),
    );
    check(p, "Passage unavailable", 404);
    res.json(p);
  });
  app.get("/api/search", (req, res) =>
    res.json(search(s, required().parse(req.query.q))),
  );
  function action(route, fn, guard = false) {
    app.post("/api/" + route, async (req, res) => {
      if (guard) e.permitLocal();
      check(
        req.is("application/json") &&
          req.body &&
          clean(JSON.stringify(req.body)) !== "[redacted]",
        "Invalid data or possible credential",
      );
      const result = await fn(req.body);
      if (!["stop", "cloud", "backup", "restore"].includes(route))
        s.audit(route + " updated", "dashboard");
      res.json(result ?? { ok: true });
    });
  }
  action("desktop/access", (b) => desktop.configure(b));
  action("desktop/run", (b) => desktop.run(b), true);
  action("stop", (b) => e.stop(z.boolean().parse(b.stopped)));
  action("cloud", (b) =>
    e.authorize(provider.parse(b.provider), z.boolean().parse(b.allow)),
  );
  action("probe", (b) => e.probe(provider.parse(b.provider)));
  action(
    "settings",
    (b) => {
      const patch = settings.partial().parse(b);
      const cfg = settings.parse({ ...s.config(), ...patch });
      if (cfg.provider !== "ollama")
        check(
          e.cloud().includes(cfg.provider) && adapters.configured(cfg.provider),
          "Authorize provider and set its API key",
          403,
        );
      if (
        cfg.provider !== s.config().provider ||
        cfg.memory !== s.config().memory
      )
        e.cancel();
      s.set("settings", cfg);
      s.prune();
    },
    true,
  );
  action("fact", (b) => s.saveFact(b.value, row.optional().parse(b.id)), true);
  action(
    "import",
    (b) =>
      s.transaction(() => {
        for (const m of z.array(fact).min(1).max(500).parse(b.items))
          s.saveFact(m);
      }),
    true,
  );
  action("task", (b) => tools.run("task", b), true);
  action(
    "delete",
    (b) => {
      check(
        !e.active.size ||
          [...e.active.keys()].every((k) => k.startsWith("probe:")),
        "Wait for generation to finish",
        409,
      );
      const table = z
        .enum(["tasks", "facts", "docs", "messages", "allMemory"])
        .parse(b.table);
      if (table === "messages")
        s.run("DELETE FROM messages WHERE thread=?", id.parse(b.id));
      else if (table === "allMemory") {
        check(b.confirm === "CLEAR");
        s.transaction(() => {
          s.run("DELETE FROM messages");
          s.run("DELETE FROM facts");
        });
      } else
        check(
          s.run("DELETE FROM " + table + " WHERE id=?", row.parse(b.id))
            .changes,
          "Item unavailable",
          404,
        );
    },
    true,
  );
  action("backup", () => ({ name: s.backup() }), true);
  action(
    "restore",
    (b) => {
      check(
        !uploading && [...e.active.keys()].every((k) => k.startsWith("probe:")),
        "Wait for running requests",
        409,
      );
      check(b.confirm === "RESTORE");
      s.restore(b.name);
    },
    true,
  );
  app.post(
    "/api/upload",
    express.raw({ type: "application/octet-stream", limit: "4mb" }),
    async (req, res) => {
      uploads(10);
      e.permitLocal();
      check(!uploading, "Another upload is running", 409);
      uploading = true;
      try {
        const doc = await tools.run("index", req.query.name, req.body);
        s.audit("Document indexed", "dashboard");
        res.json({ doc });
      } finally {
        uploading = false;
      }
    },
  );
  app.post("/api/chat", async (req, res) => {
    const { thread, text, doc, cloudConsent } = z
      .strictObject({
        thread: id,
        text: required(10000),
        doc: z.union([row, z.literal("all")]).optional(),
        cloudConsent: z.enum(["openai", "gemini"]).optional(),
      })
      .parse(req.body);
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    const send = (value) => {
      if (!res.destroyed) {
        if (!res.headersSent) res.type("application/x-ndjson");
        res.write(JSON.stringify(value) + "\n");
      }
    };
    try {
      const answer = await e.ask({
        thread,
        text,
        doc,
        cloudConsent,
        signal: controller.signal,
        onText: (partial) => send({ partial }),
      });
      send({ answer });
      res.end();
    } catch (error) {
      if (!res.headersSent) throw error;
      send({ error: error.safe ? error.message : "Request failed" });
      res.end();
    }
  });
  app.use((_, res) => res.status(404).json({ error: "Not found" }));
  app.use((err, req, res, next) => {
    const status = err.safe
      ? err.status
      : err instanceof z.ZodError || err.status === 400
        ? 400
        : err.status === 413
          ? 413
          : 500;
    if (status === 403 || status === 429 || status >= 500)
      try {
        s.audit("HTTP " + status, status < 500 ? "security" : "system");
      } catch {}
    res.status(status).json({
      error: err.safe
        ? err.message
        : status === 413
          ? "Payload too large"
          : status === 400
            ? "Invalid input"
            : "Operation failed",
    });
  });
  return { app, dispose: () => clearInterval(sample) };
}
