import { useState } from "react";
import { Check, Cpu, Cloud, RefreshCw, ShieldCheck } from "lucide-react";
import { type Data, engines, labels, duration, time } from "./api";
import { Events } from "./main";
import { Companion } from "./Companion";

const presets: Data = {
  "Friendly Companion": [
    "Natural conversation",
    "Warm and encouraging",
    "Concise",
    4,
    3,
  ],
  "Professional Assistant": [
    "Structured and clear",
    "Diplomatic",
    "Brief with next steps",
    1,
    8,
  ],
  "Software Engineer": [
    "Practical technical explanations with code and tests",
    "Precise",
    "Detailed",
    2,
    5,
  ],
  "Study Tutor": [
    "Teach step by step and check understanding",
    "Patient",
    "Moderate",
    3,
    4,
  ],
  "Productivity Coach": [
    "Prioritize tasks and realistic schedules",
    "Motivating",
    "Short action list",
    3,
    4,
  ],
  "Minimal Assistant": [
    "Direct answers",
    "Neutral",
    "One or two sentences",
    0,
    5,
  ],
};
function Fields({ c, send, keys, title, personality = false }: Data) {
  const [v, set] = useState<Data>({});
  const value = { ...c, ...v };
  const names: Data = {
    tokens: "Maximum output tokens (32–4096)",
    timeout: "Request timeout in seconds (5–300)",
    temperature: "Temperature (0–2, when supported)",
    context: "Recent messages (2–100)",
    rate: "Requests per minute (1–120)",
    days: "History retention in days (0 keeps all)",
    memory: "Store and recall conversations and saved memories",
    fallback: "Retry failed cloud calls on local Ollama",
    name: "Assistant name",
    style: "Communication style",
    length: "Response length",
    instructions: "Additional instructions",
    humor: "Humor (0–10)",
    formality: "Formality (0–10)",
    tone: "Tone",
  };
  return (
    <section>
      <h2>{title}</h2>
      <form
        onSubmit={async (ev) => {
          ev.preventDefault();
          if (
            v.days &&
            v.days !== c.days &&
            !confirm(
              "Apply retention immediately? Older messages will be permanently removed from this database.",
            )
          )
            return;
          await send("settings", v);
          set({});
        }}
      >
        {personality && (
          <label>
            Default personality
            <select
              value={value.preset}
              onChange={(ev) => {
                const preset = ev.target.value;
                const [style, tone, length, humor, formality] = presets[preset];
                set({ ...v, preset, style, tone, length, humor, formality });
              }}
            >
              {Object.keys(presets).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        <div className="formgrid">
          {keys.map((k: string) => {
            const type = typeof c[k],
              update = (x: any) => set({ ...v, [k]: x });
            return type === "boolean" ? (
              <label className="row" key={k}>
                <input
                  type="checkbox"
                  checked={value[k]}
                  onChange={(ev) => update(ev.target.checked)}
                />
                {names[k]}
              </label>
            ) : (
              <label key={k}>
                {names[k] || k}
                {k === "instructions" ? (
                  <textarea
                    value={value[k]}
                    onChange={(ev) => update(ev.target.value)}
                  />
                ) : (
                  <input
                    required
                    type={type === "number" ? "number" : "text"}
                    step={k === "temperature" ? "0.1" : "1"}
                    value={value[k]}
                    onChange={(ev) =>
                      update(
                        type === "number" && ev.target.value !== ""
                          ? Number(ev.target.value)
                          : ev.target.value,
                      )
                    }
                  />
                )}
              </label>
            );
          })}
        </div>
        <button className="primary" disabled={!Object.keys(v).length}>
          Save changes
        </button>
      </form>
    </section>
  );
}
function CloudAccess({ d, send, p }: Data) {
  const allowed = d.cloud.includes(p);
  return (
    <button
      onClick={() => {
        if (
          allowed ||
          confirm(
            "Allow " +
              labels[p] +
              " network access? When selected, messages, recent history, saved context and requested passages for both clients may leave this computer and incur charges.",
          )
        )
          void send("cloud", { provider: p, allow: !allowed });
      }}
    >
      {allowed ? "Revoke" : "Authorize"} {labels[p]}
    </button>
  );
}
export function Engines(props: Data) {
  const { c, d, send } = props;
  const [models, set] = useState<Data>({});
  return (
    <>
      <div className="cards">
        {engines.map((p) => {
          const local = p === "ollama",
            h = d.health[p],
            enabled = local || (d.cloud.includes(p) && d.keys[p]),
            active = c.provider === p;
          return (
            <section key={p}>
              <div className="line">
                <h2>{labels[p]}</h2>
                {local ? <Cpu /> : <Cloud />}
              </div>
              <p>
                {local
                  ? "Local · Installed models"
                  : "Cloud · " +
                    (d.keys[p] ? "Key configured" : "Key missing in .env")}
              </p>
              <small>
                {h
                  ? (h.online
                      ? "Reachable · " + duration(h.ms)
                      : "Check failed") +
                    " · " +
                    time(h.time)
                  : "Connection untested"}
              </small>
              <label>
                Model
                <input
                  aria-label={p + " model"}
                  required
                  value={models[p] ?? c[p]}
                  onChange={(ev) => set({ ...models, [p]: ev.target.value })}
                  list={p}
                />
              </label>
              <datalist id={p}>
                {h?.models.map((m: Data) => (
                  <option key={m.name}>{m.name}</option>
                ))}
              </datalist>
              {local &&
                h?.models.map((m: Data) => (
                  <button
                    className="text"
                    key={m.name}
                    onClick={() => set({ ...models, [p]: m.name })}
                  >
                    {m.name} · {m.family} {m.parameters} ·{" "}
                    {(m.size / 1e9).toFixed(1)} GB
                  </button>
                ))}
              <div className="row">
                <button
                  className={active ? "" : "primary"}
                  disabled={!enabled}
                  onClick={() =>
                    send("settings", { [p]: models[p] ?? c[p], provider: p })
                  }
                >
                  {active && <Check />}
                  {active ? "Apply model" : "Use engine"}
                </button>
                <button
                  disabled={!enabled}
                  title={"Test " + labels[p]}
                  onClick={() =>
                    send("probe", { provider: p }, "Check complete")
                  }
                >
                  <RefreshCw />
                  Test
                </button>
              </div>
              {!local && <CloudAccess {...props} p={p} />}
              {active && <p className="green">Active · {c[p]}</p>}
            </section>
          );
        })}
      </div>
      <Fields
        {...props}
        title="Generation settings"
        keys={["tokens", "temperature", "timeout", "fallback"]}
      />
    </>
  );
}
export function Preferences(props: Data) {
  const { page, d, go, c, send } = props;
  if (page === 4)
    return (
      <Fields
        {...props}
        personality
        title="Personality Studio"
        keys={[
          "name",
          "tone",
          "style",
          "length",
          "humor",
          "formality",
          "instructions",
        ]}
      />
    );
  return (
    <>
      <section>
        <h2>General</h2>
        <div className="row">
          <button
            onClick={() =>
              send("settings", { theme: c.theme === "dark" ? "light" : "dark" })
            }
          >
            Theme · {c.theme}
          </button>
          <button onClick={() => go(2)}>Default model · {c[c.provider]}</button>
          <button onClick={() => go(4)}>{c.preset}</button>
        </div>
        <p>
          Start at sign-in is opt-in. Use the Windows script with EnableStartup
          or DisableStartup. Check Status for registration.
        </p>
      </section>
      <Fields
        {...props}
        title="Memory & privacy"
        keys={["memory", "days", "context"]}
      />
      <section>
        <h2>Local snapshots</h2>
        <p>
          Includes settings, chats, memories, tasks and documents. Restoring
          saves a recovery snapshot first and resets cloud permissions.
        </p>
        <button onClick={() => send("backup", {}, "Snapshot created")}>
          Create snapshot
        </button>
        {d.backups.map((name: string) => (
          <div className="event" key={name}>
            <span className="grow">
              {time(Number(name.slice(9, -7)))} · {name}
            </span>
            <button
              onClick={() => {
                if (
                  prompt(
                    "Replace current data with this snapshot? Type RESTORE.",
                  ) === "RESTORE"
                )
                  void send(
                    "restore",
                    { name, confirm: "RESTORE" },
                    "Restored",
                  );
              }}
            >
              Restore
            </button>
          </div>
        ))}
      </section>
      <section>
        <h2>Clear memory</h2>
        <p>
          Removes all live conversation history and permanent memories. Legacy
          files, recovery copies and private SDK task records remain separate.
        </p>
        <button
          className="danger"
          onClick={() => {
            if (
              prompt("Type CLEAR to erase live history and saved memories.") ===
              "CLEAR"
            )
              void send(
                "delete",
                { table: "allMemory", confirm: "CLEAR" },
                "Cleared",
              );
          }}
        >
          Clear all memory
        </button>
      </section>
    </>
  );
}
export function Operations(props: Data) {
  const { d, c, go, page, stop, send } = props;
  const [filter, set] = useState("");
  if (page === 5)
    return (
      <>
        <section>
          <div className="line">
            <h2>LOOI agent</h2>
            <span className="green">
              {d.agent ? "Listening" : "Unavailable"}
            </span>
          </div>
          <p>
            SDK {d.sdk} · 127.0.0.1:{d.ports.agent} · Descriptor{" "}
            {d.descriptor ? "present" : "missing"}
          </p>
          <p>
            Physical robot connection unknown. This SDK exposes no physical
            status or movement controls.
          </p>
          <button onClick={() => go(1, { thread: "default" })}>
            Open default conversation
          </button>
        </section>
        <section>
          <h2>Connection diagnostics</h2>
          <p>
            Run <code>.\scripts\Flappy.ps1 Diagnostics</code> for the official
            SDK check. If reconnection is needed, select{" "}
            <code>agent-data/connect.looi-agent.json</code> in LOOI Connector
            and keep the file private. Use the original avatar for display
            identity.
          </p>
        </section>
        <section>
          <h2>Agent request history</h2>
          <Events rows={d.looi} />
        </section>
      </>
    );
  if (page === 8)
    return (
      <>
        <section>
          <div className="line">
            <h2>
              <ShieldCheck /> Operational permissions
            </h2>
            <button className="danger" onClick={stop}>
              {d.stopped ? "Resume" : "Emergency stop"}
            </button>
          </div>
          <p>
            AI has text output only. Commands, filesystem tools, payments,
            email, account changes, installations and external integrations are
            blocked.
          </p>
          <div className="row">
            {engines.slice(1).map((p) => (
              <CloudAccess key={p} {...props} p={p} />
            ))}
            <button onClick={() => go(10)}>
              Memory · {c.memory ? "On" : "Off"}
            </button>
          </div>
        </section>
        <Fields {...props} title="Shared AI request limit" keys={["rate"]} />
        <section>
          <h2>Security events</h2>
          <Events
            rows={d.events.filter((r: Data) => r.source === "security")}
          />
        </section>
      </>
    );
  if (page === 9)
    return (
      <>
        <section>
          <h2>Runtime · v{d.version}</h2>
          <p>
            {d.platform} · Node {d.node} · CPU {d.cpu ?? "—"}% · RAM {d.ram}%
          </p>
          <p>
            Dashboard {d.ports.web} listening · LOOI {d.ports.agent}{" "}
            {d.agent ? "listening" : "unavailable"} · SDK {d.sdk} · Ollama 11434{" "}
            {d.health.ollama?.online ? "reachable" : "unavailable"}
          </p>
          <div className="row">
            <button
              onClick={() =>
                send("probe", { provider: "ollama" }, "Check complete")
              }
            >
              Check Ollama
            </button>
            <button onClick={() => go(2)}>Provider health</button>
            <button onClick={() => go(5)}>SDK diagnostics</button>
          </div>
          <details>
            <summary>Package requirements</summary>
            {Object.entries(d.dependencies).map(([k, v]) => (
              <p key={k}>
                {k} · {String(v)}
              </p>
            ))}
          </details>
        </section>
        <section>
          <div className="line">
            <h2>Audit log</h2>
            <select
              aria-label="Filter events"
              onChange={(ev) => set(ev.target.value)}
            >
              <option value="">Recent events</option>
              <option value="fail|timeout|HTTP|denied">Errors</option>
              <option value="looi">LOOI</option>
              <option value="security">Security</option>
            </select>
          </div>
          <Events
            rows={d.events.filter((r: Data) =>
              new RegExp(filter, "i").test(r.event + r.source),
            )}
          />
        </section>
      </>
    );
  return (
    <>
      <section className="hero">
        <Companion />
        <div className="intro">
          <span className="kicker">PERSONAL AI OPERATING SYSTEM</span>
          <h1>
            Flappy <em>{d.version}</em>
          </h1>
          <p>Shahariar Fahim · Owner</p>
        </div>
      </section>
      <section>
        <h2>Architecture</h2>
        <p>
          React, TypeScript and Vite serve the Control Center. The Express API
          and LOOI SDK share a Node.js engine, SQLite storage and permission
          checks. Ollama runs locally.
        </p>
        <h2>Release notes</h2>
        <p>
          3.0 unifies earlier Flappy builds with authenticated chat, explicit
          memory, local document search, task planning and emergency controls.
        </p>
        <p>
          See README.md, SECURITY.md and CHANGELOG.md in the installation
          folder. Original application code uses the ISC license. Artwork and
          the LOOI SDK retain separate rights.
        </p>
      </section>
    </>
  );
}
