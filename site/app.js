"use strict";
const by = (id) => document.getElementById(id);
const tabs = [...document.querySelectorAll("#tabs button")];
const notes = [
  [
    "Java basics",
    "A class defines fields and methods. An object is an instance of a class. Inheritance lets a subclass extend a superclass.",
    "Which Java keyword lets a class inherit from a superclass?",
    "extends",
  ],
  [
    "Git essentials",
    "A commit records a snapshot in your local repository. Push sends commits to a remote repository.",
    "Which Git command sends local commits to a remote?",
    "push",
  ],
  [
    "Flappy shortcuts",
    "Each Windows shortcut starts off. Choose Dashboard + LOOI to allow an approved command through the paired connector.",
    "Which page manages Windows shortcuts?",
    "Computer Control",
  ],
];
function node(tag, text, cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
}
function button(text, fn) {
  const b = node("button", text);
  b.onclick = fn;
  return b;
}
let tasks, facts, grants, quiz;
function tab(name) {
  for (const b of tabs) {
    const on = b.dataset.tab === name;
    b.setAttribute("aria-pressed", String(on));
    by(b.dataset.tab).hidden = !on;
    if (on) by("title").textContent = b.textContent;
  }
}
tabs.forEach((b) => (b.onclick = () => tab(b.dataset.tab)));
function say(text, me = false) {
  const out = by("log");
  out.append(node("p", text, me ? "me" : ""));
  out.scrollTop = out.scrollHeight;
}
function remember(x) {
  if (!x || facts.some((y) => y.toLowerCase() === x.toLowerCase()))
    return false;
  facts.push(x);
  render();
  return true;
}
function reply(raw) {
  say(raw, true);
  const q = raw.toLowerCase().trim(),
    topic = notes.find((n) => q.includes(n[0].split(" ")[0].toLowerCase()));
  if (quiz) {
    const [, , , answer] = quiz;
    quiz = null;
    say(
      (q.includes(answer.toLowerCase()) ? "Correct! " : "The answer is ") +
        answer +
        ". Try another quiz from Knowledge.",
    );
    return;
  }
  if (/^remember\s+/.test(q)) {
    say(
      remember(raw.replace(/^remember\s+/i, ""))
        ? "Saved in this demo. Ask “What do I like?” to recall it."
        : "That preference is already saved.",
    );
    return;
  }
  if (/^(?:add task|add a task|task)[:\s]+./.test(q)) {
    tasks.push({
      text: raw.replace(/^(?:add task|add a task|task)[:\s]+/i, ""),
      done: false,
    });
    render();
    say("Added to Tasks. Ask me to plan your day.");
    return;
  }
  if (/\b(plan|tasks?|schedule|today)\b/.test(q)) {
    const open = tasks.filter((x) => !x.done);
    say(
      open.length
        ? "Your next steps\n" +
            open.map((x, i) => i + 1 + ". " + x.text).join("\n") +
            "\nStart with a 25-minute focus session."
        : "All tasks complete. Add a new one in Tasks.",
    );
    return;
  }
  if (/\b(like|preferences?|memory|remember|about me)\b/.test(q)) {
    say(
      facts.length
        ? "Your saved preferences\n" + facts.map((x) => "• " + x).join("\n")
        : "No preferences yet. Try “Remember I love Java”.",
    );
    return;
  }
  if (/\b(quiz|test me)\b/.test(q)) {
    quiz = topic || notes[0];
    say(quiz[2]);
    return;
  }
  if (/^open /.test(q)) {
    const item = Object.keys(grants).find((x) => q === x.toLowerCase());
    say(
      item
        ? simulate(item)
        : "Try “Open calculator” after enabling the simulated shortcut in Computer.",
    );
    return;
  }
  const match =
    topic ||
    notes.find((n) =>
      q
        .split(/\W+/)
        .some((w) => w.length >= 5 && n[1].toLowerCase().includes(w)),
    );
  if (match) {
    say(match[1] + "\nSource · " + match[0]);
    return;
  }
  say(
    "This demo understands sample commands. Try “Plan my day”, “Remember I like tea”, “Quiz me on Git” or “Explain inheritance”. For open-ended AI chat, install Flappy locally.",
  );
}
function list(id, items, task) {
  const box = by(id);
  box.replaceChildren();
  if (!items.length)
    box.append(
      node("p", task ? "No tasks. Add one above." : "No saved preferences."),
    );
  items.forEach((v, i) => {
    const row = node("div", "", "entry" + (v.done ? " done" : "")),
      text = task ? v.text : v;
    if (task) {
      const c = node("input", "");
      c.type = "checkbox";
      c.checked = v.done;
      c.setAttribute("aria-label", "Complete " + text);
      c.onchange = () => {
        v.done = c.checked;
        row.classList.toggle("done", v.done);
      };
      row.append(c);
    }
    const remove = button("Remove", () => {
      items.splice(i, 1);
      render();
    });
    remove.setAttribute("aria-label", "Remove " + text);
    row.append(node("span", text), remove);
    box.append(row);
  });
}
function render() {
  list("tasks", tasks, true);
  list("facts", facts, false);
}
function search() {
  const host = by("notes");
  host.replaceChildren();
  const q = by("query").value.trim().toLowerCase();
  for (const n of notes.filter((n) =>
    n.slice(0, 2).join(" ").toLowerCase().includes(q),
  )) {
    const row = node("div", "", "entry"),
      body = node("div", "");
    body.append(node("b", n[0]), node("p", n[1]));
    row.append(
      body,
      button("Quiz me", () => {
        tab("chat");
        quiz = n;
        say(n[2]);
        by("ask").querySelector("input").focus();
      }),
    );
    host.append(row);
  }
  if (!host.children.length)
    host.append(node("p", "No matching notes. Try “Git” or “inheritance”."));
}
function simulate(item) {
  return grants[item]
    ? "Preview only · " + item + " would be sent to Windows."
    : "Permission off. Enable " + item + " in Computer first.";
}
function controls() {
  by("actions").replaceChildren();
  for (const item in grants) {
    const row = node("div", "", "entry"),
      label = node("label", ""),
      c = node("input", "");
    c.type = "checkbox";
    c.setAttribute("aria-label", "Allow " + item);
    const run = button("Run preview", () => {
      by("result").textContent = simulate(item);
    });
    run.disabled = true;
    c.onchange = () => {
      grants[item] = c.checked;
      run.disabled = !c.checked;
      by("result").textContent =
        item + (c.checked ? " allowed in this demo." : " blocked.");
    };
    label.append(c, "Allow");
    row.append(node("span", item), label, run);
    by("actions").append(row);
  }
}
for (const [id, fn] of Object.entries({
  ask: reply,
  add: (x) => {
    tasks.push({ text: x, done: false });
    render();
  },
  remember: (x) => {
    if (!remember(x)) {
      const i = by("remember").querySelector("input");
      i.setCustomValidity("Already saved");
      i.reportValidity();
      i.oninput = () => i.setCustomValidity("");
      return false;
    }
  },
})) {
  const form = by(id);
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const input = form.querySelector("input"),
      x = input.value.trim();
    if (x && fn(x) !== false) input.value = "";
  };
}
for (const b of document.querySelectorAll(".prompts button"))
  b.onclick = () => {
    quiz = null;
    reply(b.textContent);
  };
by("query").oninput = search;
function reset() {
  tasks = [
    "Review Java inheritance",
    "Practice one interview question",
    "Organize study notes",
  ].map((text) => ({ text, done: false }));
  facts = ["I like Java.", "I prefer short explanations."];
  grants = {
    "Open calculator": false,
    "Open Chrome": false,
    "Open VS Code": false,
  };
  quiz = null;
  document.querySelectorAll("input").forEach((i) => {
    i.value = "";
    i.setCustomValidity("");
  });
  by("log").replaceChildren();
  by("result").textContent = "";
  tab("chat");
  say(
    "Hi, I’m Flappy. Pick a prompt or try “Add task: Review my notes”. Your demo tasks and memories work together.",
  );
  render();
  search();
  controls();
}
for (let i = 0; i < 18; i++)
  document.querySelector(".bars").append(node("b", ""));
by("reset").onclick = reset;
reset();
