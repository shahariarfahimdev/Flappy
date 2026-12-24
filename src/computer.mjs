import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { check, limiter } from "./security.mjs";
import { z } from "zod";
const join = path.join,
  home = os.homedir(),
  win = process.env.SystemRoot || "C:\\Windows",
  sys = join(win, "System32"),
  pf = process.env.ProgramFiles || "C:\\Program Files";
const code = [
  join(home, "AppData/Local/Programs/Microsoft VS Code/Code.exe"),
  join(pf, "Microsoft VS Code/Code.exe"),
].find((x) => fs.existsSync(x));
const ps = process.env.FLAPPY_PWSH || join(pf, "PowerShell/7/pwsh.exe");
const helper = join(import.meta.dirname, "../scripts/Desktop.ps1");
const commands = [
  [
    "chrome",
    "Open Chrome",
    "Apps",
    join(pf, "Google/Chrome/Application/chrome.exe"),
  ],
  ["code", "Open VS Code", "Apps", code],
  ["calculator", "Open calculator", "Apps", join(sys, "calc.exe")],
  ["notepad", "Open Notepad", "Apps", join(sys, "notepad.exe")],
  ["paint", "Open Paint", "Apps", join(sys, "mspaint.exe")],
  ["monitor", "Open Task Manager", "Apps", join(sys, "Taskmgr.exe")],
  ["clock", "Open clock", "Apps", join(sys, "control.exe"), ["timedate.cpl"]],
  ...["Documents", "Downloads", "Pictures", "Projects", "Music", "Videos"].map(
    (folder) => [
      folder.toLowerCase(),
      "Open " + folder,
      "Folders",
      join(win, "explorer.exe"),
      [join(home, folder)],
      join(home, folder),
    ],
  ),
  ...["Volume up", "Volume down", "Toggle mute", "Lock computer"].map(
    (title, i) => [
      ["up", "down", "mute", "lock"][i],
      title,
      "Windows",
      ps,
      [
        "-NoProfile",
        "-NonInteractive",
        "-File",
        helper,
        ["Up", "Down", "Mute", "Lock"][i],
      ],
      helper,
    ],
  ),
].map(([id, title, group, file, args = [], needs]) => ({
  id,
  title,
  group,
  file,
  args,
  available: !!file && fs.existsSync(file) && (!needs || fs.existsSync(needs)),
}));
function launch(item) {
  return new Promise((resolve, reject) => {
    const child = spawn(item.file, item.args, {
      shell: false,
      windowsHide: item.group === "Windows",
      cwd: sys,
      stdio: "ignore",
      detached: item.group !== "Windows",
    });
    child.once("error", reject);
    if (item.group === "Windows")
      child.once("exit", (n) => (n === 0 ? resolve() : reject(Error())));
    else
      child.once("spawn", () => {
        child.unref();
        resolve();
      });
  });
}
export function computer(store, engine, execute = launch) {
  const limit = limiter();
  const permissions = () => store.get("desktopAccess") || {};
  const list = () =>
    commands.map(({ id, title, group, available }) => ({
      id,
      title,
      group,
      available,
      access: permissions()[id] || "off",
    }));
  const find = (id) => {
    const item = commands.find((x) => x.id === id);
    check(item?.available, "Shortcut unavailable", 400);
    return item;
  };
  function configure(input) {
    const { id, access } = z
      .strictObject({
        id: z.string(),
        access: z.enum(["off", "dashboard", "both"]),
      })
      .parse(input);
    const item = find(id);
    if (access !== "off") engine.permitLocal();
    check(
      !(id === "lock" && access === "both"),
      "Lock requires dashboard confirmation",
      403,
    );
    store.set("desktopAccess", { ...permissions(), [id]: access });
    store.audit(item.title + " · " + access, "security");
  }
  async function run(input, source = "dashboard") {
    engine.permitLocal();
    const { id, confirm } = z
      .strictObject({ id: z.string(), confirm: z.boolean().optional() })
      .parse(input);
    const item = find(id),
      access = permissions()[id];
    if (
      !(
        access === "both" ||
        (access === "dashboard" && source === "dashboard")
      ) ||
      (id === "lock" && (source !== "dashboard" || confirm !== true))
    ) {
      store.audit(item.title + " denied", "security");
      check(false, "Enable this shortcut in Computer Control first.", 403);
    }
    limit(12);
    store.audit(item.title + " requested", source);
    try {
      await execute(item);
    } catch {
      store.audit(item.title + " failed", source);
      check(false, "Windows could not start this shortcut", 502);
    }
    store.audit(item.title + " sent", source);
    return { body: "Sent the " + item.title + " request to Windows." };
  }
  function voice(text) {
    const q = text
      .toLowerCase()
      .trim()
      .replace(/^flappy[,\s]+/, "")
      .replace(/[.!?]+$/, "")
      .replace(/\s+/g, " ")
      .replace(
        /^(?:(?:can|could|would|will) you )?(?:please,? )?(?=(?:open|launch|start) )/,
        "",
      )
      .replace(/^(?:open|launch|start) (?:the )?/, "open ")
      .replace(/^(open [a-z ]+?)(?: for me|,? please)$/, "$1");
    const aliases = new Map([
      ["increase the volume", "up"],
      ["decrease the volume", "down"],
      ["open my documents", "documents"],
      ["lock my computer", "lock"],
      ["open visual studio code", "code"],
    ]);
    const id =
      aliases.get(q) || commands.find((x) => x.title.toLowerCase() === q)?.id;
    if (id === "lock")
      return { body: "Confirm Lock computer in the dashboard." };
    if (id) return run({ id }, "looi");
  }
  return { list, configure, run, voice };
}
