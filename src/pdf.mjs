import { parentPort, workerData } from "node:worker_threads";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
const doc = await getDocument({
  data: new Uint8Array(workerData),
  useSystemFonts: false,
  disableFontFace: true,
  isEvalSupported: false,
  verbosity: 0,
}).promise;
if (doc.numPages > 200) throw Error();
let text = "";
for (let i = 1; i <= doc.numPages; i++) {
  const page = await doc.getPage(i);
  text +=
    (await page.getTextContent()).items.map((x) => x.str).join(" ") + "\n";
  if (text.length > 1000000) throw Error();
  page.cleanup();
}
parentPort.postMessage(text);
