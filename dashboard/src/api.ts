export type Data = Record<string, any>;
let csrf = "";
export function setCSRF(token: string) {
  csrf = token;
}
export async function api(
  route: string,
  body?: any,
  signal?: AbortSignal,
  progress?: (t: string) => void,
) {
  const res = await fetch(
    "/api/" + route,
    body === undefined
      ? { signal }
      : {
          method: "POST",
          headers: {
            "Content-Type":
              body instanceof File
                ? "application/octet-stream"
                : "application/json",
            "X-CSRF": csrf,
          },
          body: body instanceof File ? body : JSON.stringify(body),
          signal,
        },
  );
  if (res.status === 401 && route !== "login")
    window.dispatchEvent(new Event("locked"));
  if (!res.ok) throw Error((await res.json()).error || "Request failed");
  if (!progress) return res.json();
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw Error("Response interrupted");
    const lines = (pending + value).split("\n");
    pending = lines.pop()!;
    for (const line of lines) {
      const chunk = JSON.parse(line);
      if (chunk.error) throw Error(chunk.error);
      if (chunk.answer) return chunk.answer;
      progress(chunk.partial);
    }
  }
}
export function download(name: string, data: unknown) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  link.download = name + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export const time = (t: number) =>
  new Date(t).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const duration = (n: number) =>
  n == null ? "—" : n < 1000 ? n + " ms" : (n / 1000).toFixed(1) + " s";
export const engines = ["ollama", "openai", "gemini"];
export const labels: Record<string, string> = {
  ollama: "Ollama",
  openai: "OpenAI",
  gemini: "Google Gemini",
};
