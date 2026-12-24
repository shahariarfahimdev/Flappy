import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
function textPdf() {
  const stream = "BT /F1 14 Tf 40 70 Td (Orchid sample) Tj ET";
  const parts = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 256 192] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
  ];
  let text = "%PDF-1.4\n",
    xref = "xref\n0 6\n0000000000 65535 f \n";
  parts.forEach((part, i) => {
    xref += String(text.length).padStart(10, "0") + " 00000 n \n";
    text += i + 1 + " 0 obj\n" + part + "\nendobj\n";
  });
  return Buffer.from(
    text +
      xref +
      "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
      text.length +
      "\n%%EOF\n",
  );
}
test("text PDF worker and UTF-8 formats index real passages", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const call = await f.connect();
  for (const ext of ["pdf", "md", "txt", "csv", "json", "py"]) {
    const r = await call(
      "upload?name=sample." + ext,
      ext === "pdf" ? textPdf() : Buffer.from('"Orchid sample"'),
    );
    assert.equal(r.status, 200, ext);
  }
  assert.equal((await (await call("search?q=Orchid")).json()).length, 6);
});
test("queued LOOI requests are cancelled on stop even after immediate resume", async (t) => {
  const f = await fixture();
  t.after(() => f.close());
  const engine = f.service.engine;
  const jobs = ["slow", "next"].map((text) =>
    engine.enqueue({
      source: "looi",
      text,
      signal: new AbortController().signal,
    }),
  );
  await new Promise((resolve) => setImmediate(resolve));
  engine.stop(true);
  engine.stop(false);
  assert.ok(
    (await Promise.allSettled(jobs)).every((x) => x.status === "rejected"),
  );
  assert.equal(f.service.store.one("SELECT count(*) n FROM messages").n, 2);
});
