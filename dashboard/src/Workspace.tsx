import { useEffect, useState, useRef, lazy, Suspense } from "react";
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
const Answer = lazy(() => import("./Answer"));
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
    if (
      doc &&
      c.provider !== "ollama" &&
      !confirm(
        "Share up to six passages, chat and saved context with " +
          labels[c.provider] +
          " for this question?",
      )
    )
      return;
    const next = [...messages, { role: "user", content: text }];
    put(next);
    write("");
    loading(true);
    controller.current = new AbortController();
    try {
      const answer = await api(
        "chat",
        {
          thread,
          text,
          doc,
          cloudConsent: doc && c.provider !== "ollama" ? c.provider : undefined,
        },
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
            <span>
              Using{" "}
              {doc === "all"
                ? "entire library"
                : d.docs.find((x: Data) => x.id === doc)?.name}
            </span>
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
                  <Suspense fallback={<p>{m.content}</p>}>
                    <Answer text={m.content} />
                  </Suspense>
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
      {!tasks && <Review {...{ c, d, send, change }} />}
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
function Review({ c, d, send, change }: Data) {
  const [items, set] = useState<Data[] | null>(null);
  const suggestions = items?.filter(
    (m) =>
      !d.facts.some((f: Data) => f.text.toLowerCase() === m.text.toLowerCase()),
  );
  return (
    <section>
      <div className="line">
        <h2>
          <BookOpen />
          Memory suggestions
        </h2>
        <button
          disabled={!c.memory || d.stopped}
          onClick={async () => set(await api("suggestions"))}
        >
          Review my messages
        </button>
      </div>
      <p>
        {c.memory
          ? "Find preferences in your last 250 short messages across chats. Only facts you save become permanent."
          : "Enable memory in Settings to review suggestions."}
      </p>
      {suggestions && !suggestions.length && (
        <p>No new suggestions. Add your own memory below.</p>
      )}
      {c.memory &&
        suggestions?.map((m) => (
          <div className="event" key={m.text} style={{ flexWrap: "wrap" }}>
            <div className="grow" style={{ flexBasis: 200 }}>
              {m.text}
              <small>{m.category}</small>
            </div>
            <button
              onClick={() => {
                change(m);
                document
                  .querySelector<HTMLTextAreaElement>("textarea")
                  ?.focus();
              }}
            >
              Edit first
            </button>
            <button
              className="primary"
              onClick={async () => {
                await send("fact", { value: m }, "Memory saved");
              }}
            >
              Save fact
            </button>
            <button
              className="icon"
              onClick={() => set(suggestions.filter((x) => x !== m))}
            >
              Skip
            </button>
          </div>
        ))}
      <div className="row">
        {[
          "My favorite programming language is ",
          "My goal is ",
          "I prefer answers that ",
        ].map((text) => (
          <button
            key={text}
            onClick={() => {
              change({
                category: text.includes("goal") ? "Personal" : "Preference",
                text,
              });
              document.querySelector<HTMLTextAreaElement>("textarea")?.focus();
            }}
          >
            {text}…
          </button>
        ))}
      </div>
    </section>
  );
}
const starters = [
  [
    "Java basics.md",
    "Java study notes\n\nA class defines fields and methods. An object is an instance of a class. A constructor initializes a new object. Encapsulation keeps internal state behind a public API.\n\nInheritance lets a subclass extend a superclass. An interface describes a contract. Polymorphism lets code use that contract with different implementations. For example, a List<String> can reference an ArrayList<String> or a LinkedList<String>.\n\nUse equals to compare String contents. The == operator compares object references. For nullable strings, Objects.equals handles null safely.\n\nPractice: Implement a Shape interface with an area method, then create Circle and Rectangle classes. Test each area and explain how the same method call uses different implementations.",
  ],
  [
    "Flappy handbook.md",
    "Flappy quick guide\n\nAI Chat shares the default conversation with LOOI. New chats keep separate histories. Save a preference in Memory Center to recall it across chats. Conversation history is separate from permanent memories.\n\nComputer Control has separate permissions for each shortcut. Dashboard only allows the Run button. Dashboard + LOOI enables spoken requests through the paired connector. Try Open calculator after enabling it. Lock computer needs dashboard confirmation.\n\nKnowledge Center indexes uploaded text locally. Ask about one file or search the whole library. Compare generated answers to the passage previews. Emergency stop pauses generation and new computer actions until you resume.",
  ],
  [
    "Java interview practice.md",
    "Interview practice\n\nExplain why a HashMap needs consistent equals and hashCode methods. Equal keys must have the same hash code. Unequal keys can share a hash code. Avoid changing fields used by a key while it is in the map.\n\nFor a sorted array, binary search repeatedly eliminates half of the remaining search interval. Its time complexity is O(log n). Test empty arrays, duplicate elements, missing values and both endpoints.\n\nExplain the difference between an interface and an abstract class. Interfaces can define default methods. Abstract classes can hold instance state and define constructors. A Java class can implement multiple interfaces and extend only one class.",
  ],
];
export function Knowledge({ d, go, refresh, report }: Data) {
  const file = useRef<HTMLInputElement>(null);
  const [q, set] = useState(""),
    [results, put] = useState<Data[] | null>(null),
    [busy, status] = useState(""),
    [preview, show] = useState<Data | null>(null),
    [errors, fail] = useState<string[]>([]);
  const missing = starters.filter(
    ([name]) => !d.docs.some((doc: Data) => doc.name === name),
  );
  const ask = (doc: any, prompt: string) =>
    go(1, { thread: crypto.randomUUID(), doc, prompt });
  async function upload(files: File[]) {
    if (!files.length || busy) return;
    const issues: string[] = [];
    let count = 0;
    try {
      for (const f of files) {
        status("Indexing " + f.name);
        try {
          if (f.size > 4194304) throw Error("File exceeds 4 MB");
          await api("upload?name=" + encodeURIComponent(f.name), f);
          count++;
        } catch (e: any) {
          issues.push(f.name + " · " + e.message);
        }
      }
      await refresh();
      put(null);
      fail(issues);
      report(count + " indexed · " + issues.length + " skipped");
    } finally {
      status("");
    }
  }
  async function read(doc: Data, part: number) {
    const p = await api("passage/" + doc.id + "/" + part);
    show({ ...doc, part, text: p.text });
  }
  return (
    <>
      <section
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!d.stopped) void upload(Array.from(e.dataTransfer.files));
        }}
      >
        <div className="line">
          <h2>
            <BookOpen /> Local library · {d.docs.length}
          </h2>
          <button
            disabled={!!busy || d.stopped}
            className="primary"
            onClick={() => file.current?.click()}
          >
            <Upload />
            Upload documents
          </button>
        </div>
        <p>
          Drop files here or select several at once. TXT, Markdown, PDF, JSON,
          CSV and code · 4 MB each · 10 uploads per minute.
        </p>
        <input
          hidden
          type="file"
          multiple
          ref={file}
          onChange={(e) => {
            void upload(Array.from(e.target.files || []));
            e.target.value = "";
          }}
        />
        {busy && <p role="status">{busy}</p>}
        {errors.map((error, i) => (
          <p key={i}>{error}</p>
        ))}
        {missing.length > 0 && (
          <details open={!d.docs.length}>
            <summary>Starter library · {missing.length} available</summary>
            <p>{missing.map(([name]) => name).join(" · ")}</p>
            <button
              disabled={!!busy || d.stopped}
              onClick={() =>
                upload(missing.map(([name, text]) => new File([text], name)))
              }
            >
              Add starter guides
            </button>
          </details>
        )}
      </section>
      <section>
        <div className="line">
          <h2>Ask your library</h2>
          <small>
            {labels[d.cfg.provider]} ·{" "}
            {d.cfg.provider === "ollama" ? "Local" : "Cloud"}
          </small>
        </div>
        <p>
          Search locally or draft a question in chat. Answers use up to six
          retrieved passages. Long documents and large collections are sampled.
        </p>
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            if (q.trim()) put(await api("search?q=" + encodeURIComponent(q)));
          }}
        >
          <input
            maxLength={200}
            aria-label="Search documents"
            className="grow"
            placeholder="How does Java inheritance work?"
            value={q}
            onChange={(e) => {
              set(e.target.value);
              put(null);
            }}
          />
          <button disabled={!q.trim()}>Search</button>
          <button
            className="primary"
            type="button"
            disabled={!d.docs.length || d.stopped}
            onClick={() => ask("all", q)}
          >
            Ask all files
          </button>
        </form>
        {results && (
          <>
            <p>{results.length} matching passages shown</p>
            {results.map((r) => (
              <div key={r.doc + "-" + r.part}>
                <b>
                  {r.name} · Passage {r.part}
                </b>
                <p>{r.text}</p>
                <button onClick={() => ask(r.doc, q)}>Ask this file</button>
              </div>
            ))}
          </>
        )}
      </section>
      {d.docs.map((r: Data) => (
        <section key={r.id}>
          <div className="line">
            <h2>
              <FileText />
              {r.name}
            </h2>
            <button
              className="icon"
              title="Remove document"
              onClick={async () => {
                if (confirm("Remove " + r.name + " and its passages?")) {
                  await api("delete", { table: "docs", id: r.id });
                  put(null);
                  show(null);
                  await refresh();
                }
              }}
            >
              <Trash2 />
            </button>
          </div>
          <p>
            {r.parts} {r.parts === 1 ? "passage" : "passages"} · {time(r.time)}
          </p>
          <div className="row">
            <button
              onClick={() => (preview?.id === r.id ? show(null) : read(r, 1))}
            >
              {preview?.id === r.id ? "Close preview" : "Preview"}
            </button>
            <button onClick={() => ask(r.id, q)}>Ask</button>
            {["Summarize", "Quiz me", "Flashcards"].map((label, i) => (
              <button
                key={label}
                onClick={() =>
                  ask(
                    r.id,
                    [
                      "Summarize the key points and cite your sources.",
                      "Quiz me on this document one question at a time.",
                      "Make five flashcards from this document.",
                    ][i],
                  )
                }
              >
                {label}
              </button>
            ))}
          </div>
          {preview?.id === r.id && preview && (
            <>
              <p style={{ whiteSpace: "pre-wrap" }}>{preview.text}</p>
              <div className="row">
                <button
                  disabled={preview.part <= 1}
                  onClick={() => read(r, preview.part - 1)}
                >
                  Previous
                </button>
                Passage {preview.part} of {r.parts}
                <button
                  disabled={preview.part >= r.parts}
                  onClick={() => read(r, preview.part + 1)}
                >
                  Next
                </button>
              </div>
            </>
          )}
        </section>
      ))}
    </>
  );
}
