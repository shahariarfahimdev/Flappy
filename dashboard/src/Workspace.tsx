import { useEffect, useState, useRef } from "react";
import {
  Plus,
  Download,
  Copy,
  RefreshCw,
  Send,
  Square,
  Pencil,
  Trash2,
  Upload,
  BookOpen,
  FileText,
  Check,
} from "lucide-react";
import Markdown from "react-markdown";
import highlight from "rehype-highlight";
import { type Data, api, time, download, labels } from "./api";
import { Mark } from "./Companion";

export function Chat({ d, c, target, to, send, report, refresh, go }: Data) {
  const { thread, doc } = target;
  const [messages, put] = useState<Data[]>([]),
    [prompt, write] = useState(target.prompt || ""),
    [partial, stream] = useState(""),
    [busy, loading] = useState(false),
    [summary, summarize] = useState("");
  const controller = useRef<AbortController | null>(null),
    end = useRef<HTMLDivElement>(null);
  const latest = d.threads.find((t: Data) => t.thread === thread)?.time;
  useEffect(() => {
    let valid = true;
    put([]);
    summarize("");
    write(target.prompt || "");
    api("history/" + thread).then((v) => {
      if (valid) {
        put(v.messages);
        summarize(v.summary);
      }
    });
    return () => {
      valid = false;
      controller.current?.abort();
    };
  }, [thread]);
  useEffect(() => {
    let valid = true;
    if (!busy && c.memory)
      api("history/" + thread).then((v) => {
        if (valid) {
          put(v.messages);
          summarize(v.summary);
        }
      });
    return () => {
      valid = false;
    };
  }, [latest, c.memory, busy, thread]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, partial]);
  async function ask(text: string) {
    if (busy || !text.trim()) return;
    const next = [...messages, { role: "user", content: text }];
    put(next);
    write("");
    loading(true);
    controller.current = new AbortController();
    try {
      const answer = await api(
        "chat",
        { thread, text, doc },
        controller.current.signal,
        stream,
      );
      put([...next, { role: "assistant", content: answer }]);
    } catch (e: any) {
      report(e.name === "AbortError" ? "Stopped" : e.message);
      put(messages);
      write(text);
    } finally {
      loading(false);
      stream("");
      void refresh();
    }
  }
  const choices = d.health[c.provider]?.models || [];
  return (
    <>
      <div className="row">
        <button
          className="primary"
          disabled={busy}
          onClick={() => to({ thread: crypto.randomUUID() })}
        >
          <Plus />
          New chat
        </button>
        <select
          className="grow"
          disabled={busy}
          aria-label="Conversation history"
          value={thread}
          onChange={(ev) => to({ thread: ev.target.value })}
        >
          <option value="default">LOOI · Default conversation</option>
          {thread !== "default" && !latest && (
            <option value={thread}>New conversation</option>
          )}
          {d.threads
            .filter((t: Data) => t.thread !== "default")
            .map((t: Data) => (
              <option value={t.thread} key={t.thread}>
                {t.title}
              </option>
            ))}
        </select>
        <button
          title="Export conversation"
          disabled={!messages.length}
          onClick={() => download("chat", messages)}
        >
          <Download />
        </button>
        <button
          title="Clear conversation"
          disabled={busy || !messages.length}
          onClick={async () => {
            if (
              confirm(
                "Clear this conversation? SDK task records remain separate.",
              )
            ) {
              await send(
                "delete",
                { table: "messages", id: thread },
                "Conversation cleared",
              );
              put([]);
              summarize("");
            }
          }}
        >
          <Trash2 />
        </button>
      </div>
      <section className="chat">
        <div className="row">
          <button className="text" onClick={() => go(2)}>
            {labels[c.provider]} · {c.provider === "ollama" ? "Local" : "Cloud"}
          </button>
          <select
            aria-label="Active model"
            disabled={busy}
            value={c[c.provider]}
            onChange={(ev) =>
              send("settings", { [c.provider]: ev.target.value })
            }
          >
            {[
              ...new Set<string>([
                c[c.provider],
                ...choices.map((m: Data) => m.name),
              ]),
            ].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          {!c.memory && <small>History and recall paused</small>}
          {doc && (
            <span>Using {d.docs.find((x: Data) => x.id === doc)?.name}</span>
          )}
        </div>
        {summary && (
          <details>
            <summary>Conversation topics</summary>
            <p>{summary}</p>
          </details>
        )}
        <div className="messages">
          {!messages.length && (
            <div className="empty">
              <Mark />
              <h2>How can I help, Fahim?</h2>
              <p>Ask a question or choose a starting point.</p>
              <div className="row">
                {[
                  "Explain a programming concept",
                  "Practice a technical interview",
                  "Plan my study session",
                ].map((t) => (
                  <button key={t} onClick={() => write(t)}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div className={"message " + m.role} key={i}>
              <b>{m.role === "user" ? "You" : c.name}</b>
              {m.role === "user" ? (
                <p>{m.content}</p>
              ) : (
                <>
                  <Markdown
                    skipHtml
                    rehypePlugins={[highlight]}
                    disallowedElements={["img", "a"]}
                    unwrapDisallowed
                  >
                    {m.content}
                  </Markdown>
                  <div className="row">
                    <button
                      title="Copy response"
                      className="icon"
                      onClick={async () => {
                        await navigator.clipboard.writeText(m.content);
                        report("Copied");
                      }}
                    >
                      <Copy />
                    </button>
                    {messages[i - 1]?.role === "user" && (
                      <button
                        title="Retry response"
                        disabled={busy}
                        className="icon"
                        onClick={() => ask(messages[i - 1].content)}
                      >
                        <RefreshCw />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
          {busy && (
            <p role="status" className="stream">
              {partial || c.name + " is thinking…"}
            </p>
          )}
          <div ref={end} />
        </div>
        <form
          className="compose"
          onSubmit={(ev) => {
            ev.preventDefault();
            void ask(prompt);
          }}
        >
          <textarea
            aria-label="Message"
            placeholder={
              doc ? "Ask about this document…" : "Message " + c.name + "…"
            }
            maxLength={10000}
            value={prompt}
            onChange={(ev) => write(ev.target.value)}
            onKeyDown={(ev) => {
              if (
                ev.key === "Enter" &&
                !ev.shiftKey &&
                !ev.nativeEvent.isComposing
              ) {
                ev.preventDefault();
                void ask(prompt);
              }
            }}
          />
          {busy ? (
            <button type="button" onClick={() => controller.current?.abort()}>
              <Square />
              Stop
            </button>
          ) : (
            <button
              className="primary"
              disabled={d.stopped || !prompt.trim()}
              title="Send"
            >
              <Send />
            </button>
          )}
        </form>
      </section>
    </>
  );
}
export function Records({ page, d, send, go, c }: Data) {
  const tasks = page === 7,
    table = tasks ? "tasks" : "facts",
    blank = tasks
      ? {
          title: "",
          category: "Personal",
          priority: "Normal",
          due: "",
          done: false,
        }
      : { text: "", category: "Preference" };
  const [edit, change] = useState<Data>(blank),
    [q, query] = useState(""),
    [cat, select] = useState(""),
    [filter, show] = useState("");
  const set = (k: string, v: any) => change({ ...edit, [k]: v });
  const rows = d[table].filter(
    (r: Data) =>
      (!cat || r.category === cat) &&
      (!filter || (filter === "done") === r.done) &&
      (r.category + " " + (r.text || r.title) + " " + (r.priority || ""))
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <div className="line">
        <h2>
          {d[table].length} {tasks ? "tasks" : "permanent memories"}
        </h2>
        <div className="row">
          {tasks ? (
            <button
              onClick={() =>
                go(1, {
                  thread: crypto.randomUUID(),
                  prompt:
                    "Help me plan today using these open tasks:\n" +
                    d.tasks
                      .filter((r: Data) => !r.done)
                      .map((r: Data) =>
                        [r.title, r.due, r.priority].join(" · "),
                      )
                      .join("\n"),
                })
              }
            >
              Plan my day
            </button>
          ) : (
            <>
              <button onClick={() => go(1, { thread: "default" })}>
                Conversation history
              </button>
              <button
                onClick={() =>
                  download(
                    "memories",
                    d.facts.map(({ text, category }: Data) => ({
                      text,
                      category,
                    })),
                  )
                }
              >
                <Download />
                Export
              </button>
              <button onClick={() => file.current?.click()}>
                <Upload />
                Import
              </button>
              <input
                hidden
                ref={file}
                type="file"
                accept=".json"
                onChange={async (ev) => {
                  const f = ev.target.files?.[0];
                  ev.target.value = "";
                  if (
                    f &&
                    confirm(
                      "Import these permanent memories? Duplicates cancel the entire import.",
                    )
                  ) {
                    if (f.size > 512000) throw Error("Import limit is 512 KB");
                    await send("import", { items: JSON.parse(await f.text()) });
                  }
                }}
              />
            </>
          )}
        </div>
      </div>
      <div className="split wide">
        <section>
          <div className="row">
            <input
              className="grow"
              aria-label="Search"
              placeholder="Search…"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
            <select
              aria-label="Category filter"
              value={cat}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">All categories</option>
              {[...new Set<string>(d[table].map((r: Data) => r.category))].map(
                (k) => (
                  <option key={k}>{k}</option>
                ),
              )}
            </select>
            {tasks && (
              <select
                value={filter}
                aria-label="Completion filter"
                onChange={(e) => show(e.target.value)}
              >
                <option value="">All</option>
                <option value="open">Open</option>
                <option value="done">Done</option>
              </select>
            )}
          </div>
          {!rows.length && (
            <p>
              {d[table].length
                ? "No matches."
                : tasks
                  ? "Add your first task."
                  : "Save a preference, fact or local note to get started."}
            </p>
          )}
          {rows.map(({ id, time: t, ...value }: Data) => (
            <div className="event" key={id}>
              {tasks && (
                <button
                  className={"box " + (value.done ? "checked" : "")}
                  title="Toggle completion"
                  onClick={() =>
                    send(
                      "task",
                      { id, value: { ...value, done: !value.done } },
                      "",
                    )
                  }
                >
                  {value.done && <Check />}
                </button>
              )}
              <div className="grow">
                <b className={value.done ? "done" : ""}>
                  {value.title || value.text}
                </b>
                <small>
                  {value.category} ·{" "}
                  {tasks
                    ? value.priority + (value.due ? " · " + value.due : "")
                    : time(t)}
                </small>
              </div>
              <button
                title="Edit"
                className="icon"
                onClick={() => change({ ...value, id })}
              >
                <Pencil />
              </button>
              <button
                title="Delete"
                className="icon"
                onClick={async () => {
                  if (confirm("Delete this item?")) {
                    await send("delete", { table, id }, "Deleted");
                    if (edit.id === id) change(blank);
                  }
                }}
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </section>
        <section>
          <h2>
            {edit.id ? "Edit" : "New"} {tasks ? "task" : "memory"}
          </h2>
          <form
            onSubmit={async (ev) => {
              ev.preventDefault();
              const { id, ...value } = edit;
              await send(tasks ? "task" : "fact", { id, value });
              change(blank);
              select("");
            }}
          >
            <label>
              {tasks ? "Title" : "What should Flappy remember?"}
              <textarea
                required
                maxLength={tasks ? 200 : 3000}
                value={tasks ? edit.title : edit.text}
                onChange={(ev) =>
                  set(tasks ? "title" : "text", ev.target.value)
                }
              />
            </label>
            <label>
              Category
              <input
                required
                list="categories"
                maxLength={48}
                value={edit.category}
                onChange={(ev) => set("category", ev.target.value)}
              />
            </label>
            <datalist id="categories">
              {(tasks
                ? ["Work", "Study", "Personal"]
                : ["Preference", "Note", "Personal", "Study"]
              ).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
            {tasks ? (
              <>
                <label>
                  Priority
                  <select
                    value={edit.priority}
                    onChange={(ev) => set("priority", ev.target.value)}
                  >
                    {["Low", "Normal", "High"].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Due date
                  <input
                    type="date"
                    value={edit.due}
                    onChange={(ev) => set("due", ev.target.value)}
                  />
                </label>
              </>
            ) : (
              <small>
                Saved memories may be sent to the selected provider when memory
                is enabled. Keep credentials out.
              </small>
            )}
            <button className="primary">
              {tasks ? "Save task" : "Save permanent memory"}
            </button>
            {edit.id && (
              <button type="button" onClick={() => change(blank)}>
                Cancel edit
              </button>
            )}
          </form>
        </section>
      </div>
      {!tasks && (
        <section className="line">
          <div>
            <h2>Privacy & retention</h2>
            <p>
              Recall {c.memory ? "enabled" : "paused"} ·{" "}
              {c.days ? c.days + " days of history" : "No expiry"} ·{" "}
              {d.threads.length} conversations
            </p>
          </div>
          <button onClick={() => go(10)}>Manage memory</button>
        </section>
      )}
    </>
  );
}
export function Knowledge({ d, send, go }: Data) {
  const [q, set] = useState(""),
    [results, put] = useState<Data[] | null>(null),
    [busy, loading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <section>
        <div className="line">
          <h2>Local library · {d.docs.length}</h2>
          <button
            disabled={busy}
            className="primary"
            onClick={() => file.current?.click()}
          >
            <Upload />
            {busy ? "Indexing…" : "Upload document"}
          </button>
        </div>
        <p>
          TXT, Markdown, PDF, JSON, CSV and source code · 4 MB per file. Indexed
          passages stay local until you ask a question using the selected
          engine.
        </p>
        <input
          type="file"
          ref={file}
          hidden
          onChange={async (ev) => {
            const f = ev.target.files?.[0];
            ev.target.value = "";
            if (!f) return;
            loading(true);
            try {
              await send(
                "upload?name=" + encodeURIComponent(f.name),
                f,
                "Document indexed",
              );
              put(null);
            } finally {
              loading(false);
            }
          }}
        />
        <form
          className="row"
          onSubmit={async (ev) => {
            ev.preventDefault();
            put(await api("search?q=" + encodeURIComponent(q)));
          }}
        >
          <input
            required
            className="grow"
            aria-label="Search documents"
            value={q}
            onChange={(e) => {
              set(e.target.value);
              put(null);
            }}
            placeholder="Search indexed passages…"
          />
          <button>Search</button>
        </form>
        {results?.length === 0 && <p>No passages matched.</p>}
        {(results || d.docs).map((r: Data, i: number) => (
          <div className="event" key={i}>
            <FileText />
            <div className="grow">
              <b>{r.name}</b>
              <small>
                {results
                  ? "Passage " + r.part
                  : r.parts + " passages · " + time(r.time)}
              </small>
              {results && <p>{r.text}</p>}
            </div>
            <button
              onClick={() =>
                go(1, {
                  thread: crypto.randomUUID(),
                  doc: r.doc || r.id,
                  prompt: q,
                })
              }
            >
              <BookOpen />
              Ask
            </button>
            {!results && (
              <button
                title="Remove document"
                className="icon"
                onClick={() =>
                  confirm("Delete indexed passages?") &&
                  send("delete", { table: "docs", id: r.id }, "Removed")
                }
              >
                <Trash2 />
              </button>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
