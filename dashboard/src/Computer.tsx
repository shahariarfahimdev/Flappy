import { useState } from "react";
import { Monitor, Folder, AppWindow, Play, ShieldCheck } from "lucide-react";
import { type Data } from "./api";
export function Computer({ d, send, report }: Data) {
  const [busy, set] = useState("");
  async function run(item: Data) {
    if (item.id === "lock" && !confirm("Lock this Windows session now?"))
      return;
    set(item.id);
    try {
      const result = await send(
        "desktop/run",
        { id: item.id, confirm: item.id === "lock" },
        "",
      );
      report(result.body);
    } finally {
      set("");
    }
  }
  return (
    <>
      <section>
        <div className="line">
          <h2>
            <ShieldCheck />
            Windows shortcuts
          </h2>
          <small>
            {d.desktop.filter((i: Data) => i.access !== "off").length} enabled
          </small>
        </div>
        <p>
          Choose who can use each shortcut. For LOOI, say the exact label, such
          as “Flappy, open calculator.” Anyone speaking through the paired
          connector could trigger an enabled shortcut. AI replies cannot run
          commands.
        </p>
        <small>
          Lock computer always requires confirmation here. Emergency stop blocks
          new actions. It cannot undo requests already sent to Windows.
        </small>
      </section>
      {["Apps", "Folders", "Windows"].map((name, i) => {
        const Icon = [AppWindow, Folder, Monitor][i];
        return (
          <section key={name}>
            <h2>
              <Icon />
              {name}
            </h2>
            {d.desktop
              .filter((item: Data) => item.group === name)
              .map((item: Data) => (
                <div
                  className="event"
                  key={item.id}
                  style={{ flexWrap: "wrap" }}
                >
                  <b style={{ flex: "1 1 170px" }}>{item.title}</b>
                  {item.available ? (
                    <>
                      <select
                        aria-label={item.title + " permission"}
                        value={item.access}
                        onChange={(ev) => {
                          const access = ev.target.value;
                          if (
                            access === "both" &&
                            !confirm(
                              "Allow the paired LOOI connector to trigger " +
                                item.title +
                                " without another confirmation?",
                            )
                          )
                            return;
                          void send("desktop/access", { id: item.id, access });
                        }}
                      >
                        <option value="off">Off</option>
                        <option disabled={d.stopped} value="dashboard">
                          Dashboard only
                        </option>
                        {item.id !== "lock" && (
                          <option disabled={d.stopped} value="both">
                            Dashboard + LOOI
                          </option>
                        )}
                      </select>
                      <button
                        disabled={!!busy || item.access === "off" || d.stopped}
                        onClick={() => run(item)}
                      >
                        <Play />
                        {busy === item.id ? "Sending…" : "Run"}
                      </button>
                    </>
                  ) : (
                    <small>Unavailable on this PC</small>
                  )}
                </div>
              ))}
          </section>
        );
      })}
    </>
  );
}
