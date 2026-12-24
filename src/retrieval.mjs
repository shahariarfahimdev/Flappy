const ignore = new Set(
  "what which is are about does do can could would did how who tell me it that this the to for my from please of in on and file document explain give example more they them summarize summary create quiz make flashcards".split(
    " ",
  ),
);
function terms(q) {
  return [...new Set(q.toLowerCase().match(/[\p{L}\p{N}]{2,48}/gu) || [])]
    .filter((x) => !ignore.has(x))
    .slice(0, 20);
}
export function search(store, q, doc) {
  const words = terms(q);
  if (!words.length) return [];
  const scope = doc === "all" ? null : (doc ?? null);
  return store.all(
    "SELECT c.doc,c.part,c.text,d.name FROM lookup JOIN chunks c ON c.id=lookup.rowid JOIN docs d ON d.id=c.doc WHERE lookup MATCH ? AND (? IS NULL OR c.doc=?) ORDER BY bm25(lookup,1,2),c.id LIMIT 15",
    words.map((w) => '"' + w + '"').join(" OR "),
    scope,
    scope,
  );
}
export function retrieve(store, text, doc, messages) {
  const scope = doc === "all" ? null : doc;
  let rows = search(store, text, doc);
  const follow =
    /\b(it|that|those|these|more|them|above|another|previous|they|its)\b/i.test(
      text,
    );
  if (follow || !terms(text).length) {
    const previous = messages
      .slice()
      .reverse()
      .find((m) => m.role === "user" && terms(m.content).length);
    if (previous) rows.push(...search(store, previous.content, doc));
  }
  const broad =
    /\b(summariz\w*|summary|overview|key points|main ideas|quiz|flashcards|study guide|compare these documents)\b/i.test(
      text,
    );
  if (broad) {
    const sample = store.all(
      "WITH sample AS (SELECT doc,part,text,name,row_number() OVER(PARTITION BY doc ORDER BY part) AS n,count(*) OVER(PARTITION BY doc) AS total FROM chunks JOIN docs ON docs.id=doc WHERE (? IS NULL OR doc=?)) SELECT doc,part,text,name FROM sample WHERE n IN (1,total,1+(total-1)/4,1+(total-1)/2,1+3*(total-1)/4) ORDER BY n,doc DESC LIMIT 6",
      scope,
      scope,
    );
    rows = rows.length
      ? [...rows.slice(0, 2), ...sample, ...rows.slice(2)]
      : sample;
  }
  const unique = [
    ...new Map(rows.map((r) => [r.doc + ":" + r.part, r])).values(),
  ];
  const heads = [
    ...new Map(
      unique
        .slice()
        .reverse()
        .map((r) => [r.doc, r]),
    ).values(),
  ].sort((a, b) => unique.indexOf(a) - unique.indexOf(b));
  return [...new Set([...heads, ...unique])].slice(0, 6);
}
export function suggestions(store, clean) {
  if (!store.config().memory) return [];
  store.prune();
  const seen = new Set(
    store.all("SELECT text FROM facts").map((r) => r.text.trim().toLowerCase()),
  );
  const result = [];
  for (const { content } of store.all(
    "SELECT content FROM messages WHERE role='user' AND length(content)<=300 ORDER BY id DESC LIMIT 250",
  )) {
    const text = content
      .trim()
      .replace(/^(?:please )?remember(?: that)?[,: ]+/i, "");
    if (
      !/^(?:my (?:favou?rite .{1,45}|name|goal|major|hobby|preferred .{1,40}) is |i (?:prefer|like|love|study|enjoy|am learning|work as) )/i.test(
        text,
      ) ||
      /[?\n@]|password|secret|credential|token|api.key|private.key|\d{5}/i.test(
        text,
      ) ||
      clean(text) !== text ||
      seen.has(text.toLowerCase())
    )
      continue;
    seen.add(text.toLowerCase());
    result.push({
      text,
      category: /favou?rite|prefer|like|love|enjoy/i.test(text)
        ? "Preference"
        : "Personal",
    });
    if (result.length === 6) break;
  }
  return result;
}
