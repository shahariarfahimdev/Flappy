import { Worker } from "node:worker_threads";
import { check } from "./security.mjs";

function pdf(bytes) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./pdf.mjs", import.meta.url), {
      workerData: bytes,
      resourceLimits: { maxOldGenerationSizeMb: 192 },
    });
    const timer = setTimeout(() => {
      worker.terminate();
      reject(Error());
    }, 15000);
    worker.once("message", (v) => {
      resolve(v);
      worker.terminate();
    });
    worker.once("error", reject);
    worker.once("exit", () => {
      clearTimeout(timer);
      reject(Error());
    });
  });
}
export async function indexDocument(store, name, bytes, clean, permit) {
  check(
    typeof name === "string" &&
      /^[\p{L}\p{N}_ -][\p{L}\p{N}_ .()-]{0,115}\.(txt|md|markdown|json|csv|pdf|js|ts|tsx|jsx|mjs|py|rs|java|c|cpp|cs|go|css|html|sql|rb|php|yml|yaml|sh|ps1)$/iu.test(
        name,
      ) &&
      !name.includes("..") &&
      clean(name) === name,
    "Unsupported filename or type",
  );
  check(
    Buffer.isBuffer(bytes) &&
      bytes.length > 0 &&
      bytes.length <= 4 * 1024 * 1024,
    "Invalid file size",
  );
  let text;
  try {
    if (/\.pdf$/i.test(name)) {
      check(bytes.subarray(0, 5).toString() === "%PDF-");
      text = await pdf(bytes);
    } else text = new TextDecoder("utf8", { fatal: true }).decode(bytes);
  } catch {
    check(false, "Unreadable file or PDF limit exceeded");
  }
  check(
    text?.trim() && !text.includes("\0") && text.length <= 1000000,
    "Provide up to one million characters of readable text",
  );
  check(clean(text) === text, "Document may contain credentials");
  permit();
  check(
    store.one("SELECT coalesce(sum(length(text)),0) AS n FROM chunks").n +
      text.length <=
      20000000,
    "Knowledge storage full",
  );
  for (const d of store.all("SELECT id FROM docs WHERE name=?", name)) {
    check(
      store
        .all("SELECT text FROM chunks WHERE doc=? ORDER BY part", d.id)
        .map((x) => x.text)
        .join("") !== text,
      "Already indexed",
      409,
    );
  }
  return store.transaction(() => {
    const id = store.run(
      "INSERT INTO docs(name,time) VALUES(?,?)",
      name,
      Date.now(),
    ).lastInsertRowid;
    for (let i = 0; i < text.length; i += 1200)
      store.run(
        "INSERT INTO chunks(doc,part,text) VALUES(?,?,?)",
        id,
        i / 1200 + 1,
        text.slice(i, i + 1200),
      );
    return id;
  });
}
export { search } from "./retrieval.mjs";
