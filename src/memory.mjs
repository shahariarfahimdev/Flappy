import { DatabaseSync } from "node:sqlite";
import { createHmac } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { check, same, key, settings, defaults, required } from "./security.mjs";
import { z } from "zod";

export const fact = z.strictObject({
  category: required(48),
  text: required(3000),
});
export const task = z.strictObject({
  title: required(),
  category: required(48),
  priority: z.enum(["Low", "Normal", "High"]),
  due: z.union([z.literal(""), z.iso.date()]),
  done: z.boolean(),
});
export function rank(rows, query) {
  const words = [
    ...new Set(query.toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu) || []),
  ].filter(
    (w) =>
      ![
        "the",
        "and",
        "is",
        "my",
        "to",
        "what",
        "do",
        "of",
        "in",
        "you",
        "are",
        "for",
      ].includes(w),
  );
  return rows
    .map((row) => ({
      ...row,
      score: words.reduce(
        (n, w) => n + Number(row.text.toLowerCase().includes(w)),
        0,
      ),
    }))
    .filter((r) => r.score)
    .sort((a, b) => b.score - a.score);
}
export function openStore(root, env, clean) {
  const dir = path.join(root, "memory"),
    folder = path.join(root, "backups");
  for (const d of [dir, folder, path.join(root, "runtime")])
    fs.mkdirSync(d, { recursive: true });
  const secret = key(path.join(root, "runtime/backup.key"));
  const db = new DatabaseSync(path.join(dir, "flappy.sqlite"));
  const run = (q, ...a) => db.prepare(q).run(...a),
    all = (q, ...a) => db.prepare(q).all(...a),
    one = (q, ...a) => db.prepare(q).get(...a);
  const get = (k) =>
    JSON.parse(one("SELECT value FROM config WHERE k=?", k)?.value ?? "null");
  const set = (k, v) =>
    run("INSERT OR REPLACE INTO config VALUES(?,?)", k, JSON.stringify(v));
  const audit = (event, source = "system", ms = null) =>
    run(
      "INSERT INTO events(time,event,source,ms) VALUES(?,?,?,?)",
      Date.now(),
      event,
      source,
      ms,
    );
  function transaction(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const v = fn();
      db.exec("COMMIT");
      return v;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  db.exec(
    "PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA journal_mode=WAL; PRAGMA trusted_schema=OFF",
  );
  const version = one("PRAGMA user_version").user_version;
  check(version <= 1, "Unsupported database version");
  if (!version)
    transaction(() => {
      db.exec(
        "CREATE TABLE config(k TEXT PRIMARY KEY,value TEXT);" +
          "CREATE TABLE messages(id INTEGER PRIMARY KEY,thread TEXT,role TEXT,content TEXT,time INTEGER);CREATE INDEX history ON messages(thread,id);" +
          "CREATE TABLE facts(id INTEGER PRIMARY KEY,category TEXT,text TEXT,normalized TEXT UNIQUE,time INTEGER);" +
          "CREATE TABLE tasks(id INTEGER PRIMARY KEY,title TEXT,category TEXT,priority TEXT,due TEXT,done INTEGER,time INTEGER);" +
          "CREATE TABLE docs(id INTEGER PRIMARY KEY,name TEXT,time INTEGER);" +
          "CREATE TABLE chunks(id INTEGER PRIMARY KEY,doc INTEGER REFERENCES docs(id) ON DELETE CASCADE,part INTEGER,text TEXT);" +
          "CREATE TABLE events(id INTEGER PRIMARY KEY,time INTEGER,event TEXT,source TEXT,ms INTEGER);PRAGMA user_version=1",
      );
      set("settings", defaults(env));
      const old = path.join(dir, "conversations.json");
      if (fs.existsSync(old)) {
        const rows = z
          .array(
            z.object({
              role: z.enum(["user", "assistant"]),
              content: z.string(),
            }),
          )
          .parse(
            JSON.parse(fs.readFileSync(old, "utf8").replace(/^\uFEFF/, "")),
          );
        for (const m of rows)
          run(
            "INSERT INTO messages(thread,role,content,time) VALUES(?,?,?,?)",
            "default",
            m.role,
            clean(m.content),
            Math.floor(fs.statSync(old).mtimeMs),
          );
        audit("Legacy history imported");
      }
    });
  db.exec(
    "PRAGMA temp_store=MEMORY; CREATE VIRTUAL TABLE temp.lookup USING fts5(text,name,tokenize='porter unicode61'); INSERT INTO lookup(rowid,text,name) SELECT c.id,c.text,d.name FROM chunks c JOIN docs d ON d.id=c.doc; CREATE TEMP TRIGGER addPassage AFTER INSERT ON main.chunks BEGIN INSERT INTO lookup(rowid,text,name) VALUES(new.id,new.text,(SELECT name FROM docs WHERE id=new.doc)); END; CREATE TEMP TRIGGER removePassage AFTER DELETE ON main.chunks BEGIN DELETE FROM lookup WHERE rowid=old.id; END;",
  );
  const config = () => settings.parse(get("settings"));
  const prune = () => {
    const days = config().days;
    if (days)
      run("DELETE FROM messages WHERE time<?", Date.now() - days * 86400000);
  };
  prune();
  function summary(thread, before = Number.MAX_SAFE_INTEGER) {
    return all(
      "SELECT substr(content,1,140) AS topic FROM messages WHERE thread=? AND role='user' AND id<? ORDER BY id DESC LIMIT 6",
      thread,
      before,
    )
      .reverse()
      .map((r) => r.topic.split(/[.!?\n]/)[0])
      .join(" • ");
  }
  function recall(thread, text) {
    const c = config();
    if (!c.memory) return { messages: [], facts: [], summary: "" };
    prune();
    const recent = all(
      "SELECT id,role,content FROM messages WHERE thread=? ORDER BY id DESC LIMIT ?",
      thread,
      c.context,
    ).reverse();
    let size = 0;
    const messages = [];
    for (const { role, content } of recent.reverse()) {
      if ((size += content.length) > 14000) break;
      messages.unshift({ role, content });
    }
    const facts = all("SELECT category,text FROM facts ORDER BY time DESC");
    return {
      messages,
      facts: [
        ...new Set(
          [...rank(facts, text), ...facts].map(
            (f) => f.category + " - " + f.text,
          ),
        ),
      ]
        .slice(0, 6)
        .join("\n")
        .slice(0, 3000),
      summary: summary(thread, recent[messages.length - 1]?.id),
    };
  }
  function remember(thread, user, answer) {
    if (config().memory)
      transaction(() => {
        for (const [role, content] of [
          ["user", user],
          ["assistant", answer],
        ])
          run(
            "INSERT INTO messages(thread,role,content,time) VALUES(?,?,?,?)",
            thread,
            role,
            clean(content),
            Date.now(),
          );
      });
  }
  function saveFact(input, id = null) {
    const { category, text } = fact.parse(input);
    const normalized = text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/\s+/g, " ");
    check(
      !one(
        "SELECT id FROM facts WHERE normalized=? AND id<>?",
        normalized,
        id ?? -1,
      ),
      "This memory already exists",
      409,
    );
    check(
      clean(text) === text && clean(category) === category,
      "Possible credential rejected",
    );
    if (id)
      check(
        run(
          "UPDATE facts SET category=?,text=?,normalized=?,time=? WHERE id=?",
          category,
          text,
          normalized,
          Date.now(),
          id,
        ).changes,
      );
    else
      run(
        "INSERT INTO facts(category,text,normalized,time) VALUES(?,?,?,?)",
        category,
        text,
        normalized,
        Date.now(),
      );
  }
  function saveTask(input, id = null) {
    const t = task.parse(input);
    const a = [
      t.title,
      t.category,
      t.priority,
      t.due,
      Number(t.done),
      Date.now(),
    ];
    if (id)
      check(
        run(
          "UPDATE tasks SET title=?,category=?,priority=?,due=?,done=?,time=? WHERE id=?",
          ...a,
          id,
        ).changes,
      );
    else
      run(
        "INSERT INTO tasks(title,category,priority,due,done,time) VALUES(?,?,?,?,?,?)",
        ...a,
      );
  }
  const pattern = /^snapshot-\d{13}\.sqlite$/;
  const backups = () =>
    fs
      .readdirSync(folder)
      .filter(
        (n) => pattern.test(n) && fs.existsSync(path.join(folder, n + ".mac")),
      )
      .sort()
      .reverse();
  const sign = (file) =>
    createHmac("sha256", secret).update(fs.readFileSync(file)).digest("hex");
  function backup() {
    const name = "snapshot-" + Date.now() + ".sqlite",
      file = path.join(folder, name);
    run("VACUUM INTO ?", file);
    fs.writeFileSync(file + ".mac", sign(file), { flag: "wx" });
    audit("Snapshot created");
    return name;
  }
  function restore(name) {
    check(
      typeof name === "string" && backups().includes(name),
      "Unknown snapshot",
    );
    const file = path.join(folder, name);
    check(
      same(sign(file), fs.readFileSync(file + ".mac", "utf8")),
      "Snapshot verification failed",
    );
    backup();
    run("ATTACH DATABASE ? AS saved", file);
    try {
      check(
        one("PRAGMA saved.integrity_check").integrity_check === "ok" &&
          one("PRAGMA saved.user_version").user_version === 1,
        "Invalid snapshot",
      );
      transaction(() => {
        for (const table of ["messages", "facts", "tasks", "docs", "chunks"]) {
          db.exec(
            "DELETE FROM main." +
              table +
              "; INSERT INTO main." +
              table +
              " SELECT * FROM saved." +
              table,
          );
        }
        const old = settings.parse(
          JSON.parse(
            one("SELECT value FROM saved.config WHERE k='settings'").value,
          ),
        );
        set("settings", { ...old, provider: "ollama" });
        set("cloud", []);
        audit("Snapshot restored");
      });
    } finally {
      db.exec("DETACH DATABASE saved");
    }
    prune();
  }
  return {
    run,
    one,
    all,
    get,
    set,
    audit,
    transaction,
    config,
    prune,
    summary,
    recall,
    remember,
    saveFact,
    saveTask,
    backups,
    backup,
    restore,
    close: () => db.close(),
  };
}
