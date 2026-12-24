import { Computer } from "./Computer";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  MessagesSquare,
  Cpu,
  Brain,
  SlidersHorizontal,
  Bot,
  Library,
  SquareCheckBig,
  ShieldCheck,
  Activity,
  Settings,
  Monitor,
  Info,
  PanelLeft,
  Sun,
  Moon,
  OctagonPause,
  Play,
  LogOut,
  ArrowUpRight,
  Clock3,
  Timer,
  Radio,
  RefreshCw,
  ChevronRight,
  LockKeyhole,
  Menu,
  X,
  Server,
  Database,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "@fontsource-variable/space-grotesk";
import "highlight.js/styles/github-dark.css";
import "./style.css";
import { Mark, Companion } from "./Companion";
import { api, setCSRF, type Data, time, duration, labels } from "./api";
import { Chat, Records, Knowledge } from "./Workspace";
import { Preferences, Engines, Operations } from "./Controls";

const names = [
  "Overview",
  "AI Chat",
  "AI Engines",
  "Memory Center",
  "Personality Studio",
  "LOOI Control",
  "Knowledge Center",
  "Task Manager",
  "Security Center",
  "Diagnostics",
  "Settings",
  "About",
  "Computer Control",
];
const icons = [
  LayoutDashboard,
  MessagesSquare,
  Cpu,
  Brain,
  SlidersHorizontal,
  Bot,
  Library,
  SquareCheckBig,
  ShieldCheck,
  Activity,
  Settings,
  Info,
  Monitor,
];
const groups: Data = { 0: "Workspace", 5: "Tools", 8: "System" };
export function Events({ rows }: { rows: Data[] }) {
  return (
    <div>
      {!rows.length && <p>No activity recorded yet.</p>}
      {rows.map((r) => (
        <div className="event" key={r.id}>
          <Activity size={15} />
          <div className="grow">
            {r.event}
            <small>
              {r.source}
              {r.ms != null ? " · " + duration(r.ms) : ""}
            </small>
          </div>
          <time>{time(r.time)}</time>
        </div>
      ))}
    </div>
  );
}
function Overview({ d, go }: Data) {
  const { cfg: c, health, counts } = d;
  const rows = d.requests
    .filter((r: Data) => r.event.startsWith("Reply"))
    .reverse();
  const peak = Math.max(...rows.map((r: Data) => r.ms), 1);
  const ok = health.ollama?.online;
  const [point, setPoint] = useState<Data | null>(null);
  const metrics = [
    [
      "AI requests",
      counts.requests,
      MessagesSquare,
      (counts.replies || 0) + " completed",
    ],
    ["Avg. response", duration(counts.latency), Timer, "Successful replies"],
    [
      "Memories",
      d.facts.length,
      Brain,
      d.threads.length +
        (d.threads.length === 1 ? " conversation" : " conversations"),
    ],
    [
      "Uptime",
      Math.floor(d.uptime / 3600) +
        "h " +
        Math.floor((d.uptime % 3600) / 60) +
        "m",
      Clock3,
      "Current session",
    ],
  ] as const;
  return (
    <>
      <section className="hero">
        <Companion />
        <div className="intro">
          <span className="kicker">
            <Radio size={15} /> PERSONAL AI SYSTEM
          </span>
          <h1>
            Welcome back, <em>Fahim.</em>
          </h1>
          <p>
            {d.stopped ? "Generation is paused." : c.name + " is online."}{" "}
            {labels[c.provider]} · {c[c.provider]}
          </p>
          <div className="row">
            <button className="primary" onClick={() => go(1)}>
              <MessagesSquare />
              Start a chat
            </button>
            <button onClick={() => go(2)}>
              AI Engines <ArrowUpRight />
            </button>
          </div>
        </div>
      </section>
      {(!ok || d.stopped || c.provider !== "ollama") && (
        <div className="notice">
          {d.stopped ? "Emergency stop is active. " : ""}
          {!ok ? "Ollama is unreachable. " : ""}
          {c.provider !== "ollama"
            ? "Cloud processing is active for chat and LOOI."
            : ""}
        </div>
      )}
      <div className="metrics">
        {metrics.map(([title, value, Icon, note], i) => (
          <article key={title}>
            <div className="line">
              <span>{title}</span>
              <Icon className={"accent a" + i} />
            </div>
            <strong>{value}</strong>
            <small>{note}</small>
          </article>
        ))}
      </div>
      <div className="split">
        <section>
          <div className="line">
            <h2>System status</h2>
            <button
              className="icon"
              aria-label="View diagnostics"
              onClick={() => go(9)}
            >
              <ChevronRight />
            </button>
          </div>
          {[
            [
              Server,
              "LOOI agent",
              d.agent ? "Listening · " + d.ports.agent : "Unavailable",
              d.agent,
            ],
            [
              Cpu,
              "Ollama",
              ok ? "Online · " + duration(health.ollama.ms) : "Offline",
              ok,
            ],
            [Database, "Memory", c.memory ? "Enabled" : "Disabled", c.memory],
            [Bot, "Physical robot", "Unknown", null],
          ].map(([I, title, state, good]: any) => (
            <div key={title} className="event">
              <I />
              <span className="grow">{title}</span>
              <span className={good ? "green" : "muted"}>{state}</span>
            </div>
          ))}
          <div className="row gauges">
            {["CPU", "RAM"].map((n) => (
              <label className="grow" key={n}>
                {n} · {d[n.toLowerCase()] ?? "—"}%
                <progress max="100" value={d[n.toLowerCase()] ?? 0} />
              </label>
            ))}
          </div>
        </section>
        <section>
          <div className="line">
            <h2>Recent activity</h2>
            <button className="text" onClick={() => go(9)}>
              View logs <ArrowUpRight />
            </button>
          </div>
          <Events rows={d.events.slice(0, 5)} />
        </section>
      </div>
      <section>
        <div className="line">
          <h2>Response times</h2>
          <small>
            {point
              ? time(point.time) + " · " + duration(point.ms)
              : "Recent successful requests"}
          </small>
        </div>
        {rows.length ? (
          <div className="chart">
            {rows.map((r: Data) => (
              <button
                key={r.id}
                onFocus={() => setPoint(r)}
                onMouseEnter={() => setPoint(r)}
                onMouseLeave={() => setPoint(null)}
                aria-label={time(r.time) + " " + duration(r.ms)}
                style={{ height: Math.max(6, (r.ms / peak) * 100) + "%" }}
              />
            ))}
          </div>
        ) : (
          <p>Send a message to see response times.</p>
        )}
      </section>
    </>
  );
}
function App() {
  const [d, set] = useState<Data | null>(null),
    [page, setPage] = useState(0),
    [collapsed, collapse] = useState(false),
    [mobile, menu] = useState(false),
    [error, err] = useState(""),
    [offline, off] = useState(false),
    [target, to] = useState<Data>({ thread: "default" });
  const timer = useRef<number>(0);
  function report(e: any) {
    err(e.message || String(e));
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => err(""), 6500);
  }
  async function refresh() {
    try {
      const data = await api("state");
      setCSRF(data.csrf);
      set(data);
      off(false);
    } catch (e) {
      off((e as Error).message !== "Unlock the dashboard");
    }
  }
  useEffect(() => {
    const lock = () => {
      setCSRF("");
      set(null);
      off(false);
      setPage(0);
      to({ thread: "default" });
    };
    window.addEventListener("locked", lock);
    window.addEventListener("unhandledrejection", (e) => {
      e.preventDefault();
      report(e.reason);
    });
    void refresh();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 8000);
    return () => clearInterval(interval);
  }, []);
  async function send(route: string, body: Data, msg = "Saved") {
    const v = await api(route, body);
    await refresh();
    if (msg) report(msg);
    return v;
  }
  function go(i: number, t?: Data) {
    if (t) to(t);
    setPage(i);
    menu(false);
    window.scrollTo(0, 0);
  }
  const toast = error && (
    <button role="status" className="toast" onClick={() => err("")}>
      {error}
      <X />
    </button>
  );
  if (!d)
    return (
      <main className="unlock">
        <section>
          <Companion />
          <form
            onSubmit={async (ev) => {
              ev.preventDefault();
              await api("login", {
                key: new FormData(ev.currentTarget).get("key"),
              });
              await refresh();
            }}
          >
            <span className="kicker">FLAPPY 3.0</span>
            <h1>Control Center</h1>
            <p>
              {offline
                ? "Checking local connection…"
                : "Unlock your personal AI workspace."}
            </p>
            <label>
              Dashboard key
              <input
                required
                type="password"
                name="key"
                autoComplete="current-password"
              />
            </label>
            <button className="primary">
              <LockKeyhole />
              Unlock dashboard
            </button>
            <small>
              Run <code>npm.cmd run key</code> in the project to copy your local
              key.
            </small>
          </form>
        </section>
        {toast}
      </main>
    );
  const c = d.cfg,
    light = c.theme === "light";
  const stop = () => {
    if (!d.stopped || confirm("Resume AI and local tools for both clients?"))
      void send(
        "stop",
        { stopped: !d.stopped },
        d.stopped ? "Resumed" : "Emergency stop active",
      );
  };
  const props = { d, c, send, go, target, report, refresh, page, stop, to };
  return (
    <div
      className={
        "app " +
        (light ? "light " : "") +
        (collapsed ? "mini " : "") +
        (mobile ? "open" : "")
      }
    >
      {mobile && (
        <button
          className="shade"
          onClick={() => menu(false)}
          aria-label="Close menu"
        />
      )}
      <aside>
        <div className="brand">
          <Mark />
          <div>
            Flappy<small>CONTROL CENTER</small>
          </div>
        </div>
        <nav>
          {[0, 1, 2, 3, 4, 5, 12, 6, 7, 8, 9, 10, 11].map((i) => {
            const n = names[i];
            const Icon = icons[i];
            return (
              <React.Fragment key={n}>
                {groups[i] && <small>{groups[i]}</small>}
                <button
                  title={n}
                  aria-current={page === i ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  <Icon />
                  <span>{n}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>
        <footer>
          <div className="avatar">SF</div>
          <div className="grow">
            Shahariar Fahim<small>Owner · v{d.version}</small>
          </div>
          <button
            className="icon"
            title="Lock dashboard"
            onClick={async () => {
              await api("logout", {});
              window.dispatchEvent(new Event("locked"));
            }}
          >
            <LogOut />
          </button>
        </footer>
      </aside>
      <main>
        <header>
          <button
            className="icon desktop"
            title="Toggle sidebar"
            onClick={() => collapse(!collapsed)}
          >
            <PanelLeft />
          </button>
          <button
            className="icon mobile"
            title="Menu"
            onClick={() => menu(true)}
          >
            <Menu />
          </button>
          <h2 className="grow">{names[page]}</h2>
          <span
            className="live"
            style={{
              color: offline || d.stopped ? "var(--red)" : "var(--green)",
            }}
          >
            <i />
            {offline ? "Disconnected" : d.stopped ? "Paused" : "Online"}
          </span>
          <button className="icon" title="Refresh" onClick={refresh}>
            <RefreshCw />
          </button>
          <button
            className="icon"
            title="Switch theme"
            onClick={() =>
              send("settings", { theme: light ? "dark" : "light" }, "")
            }
          >
            {light ? <Moon /> : <Sun />}
          </button>
          <button
            className={d.stopped ? "primary" : "danger"}
            onClick={stop}
            title={d.stopped ? "Resume" : "Emergency stop"}
          >
            {d.stopped ? <Play /> : <OctagonPause />}
            <span>{d.stopped ? "Resume" : "Emergency stop"}</span>
          </button>
        </header>
        <div className="content" key={page}>
          {offline && (
            <div className="notice">
              Connection lost. Values below are from the last update.
            </div>
          )}
          {page !== 0 && d.stopped && (
            <div className="notice">
              Emergency stop active. AI and data changes are paused.
            </div>
          )}
          {page === 0 ? (
            <Overview {...props} />
          ) : page === 1 ? (
            <Chat {...props} />
          ) : page === 2 ? (
            <Engines {...props} />
          ) : page === 3 || page === 7 ? (
            <Records {...props} />
          ) : page === 6 ? (
            <Knowledge {...props} />
          ) : page === 4 || page === 10 ? (
            <Preferences {...props} />
          ) : page === 12 ? (
            <Computer {...props} />
          ) : (
            <Operations {...props} />
          )}
        </div>
      </main>
      {toast}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
