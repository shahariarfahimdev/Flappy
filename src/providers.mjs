import { check } from "./security.mjs";
import { Ollama } from "ollama";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";

const host = "http://127.0.0.1:11434";
export function providers(env) {
  const keys = { openai: env.OPENAI_API_KEY, gemini: env.GEMINI_API_KEY };
  async function models(signal) {
    const res = await fetch(host + "/api/tags", { signal, redirect: "error" });
    check(res.ok, "Ollama unavailable", 503);
    const { models } = await res.json();
    return models
      .filter(
        (m) =>
          !m.remote_host &&
          !m.remote_model &&
          !/cloud/i.test(m.name) &&
          m.size > 0 &&
          m.details?.format !== "cloud",
      )
      .map((m) => ({
        name: m.name,
        size: m.size,
        family: m.details?.family,
        parameters: m.details?.parameter_size,
      }));
  }
  async function probe(p, signal) {
    if (p === "ollama") return models(signal);
    const open = p === "openai";
    const res = await fetch(
      open
        ? "https://api.openai.com/v1/models"
        : "https://generativelanguage.googleapis.com/v1beta/models",
      {
        signal,
        redirect: "error",
        headers: open
          ? { Authorization: "Bearer " + keys[p] }
          : { "x-goog-api-key": keys[p] },
      },
    );
    check(res.ok, "Provider check failed", 502);
    return (await res.json())[open ? "data" : "models"].map((m) => ({
      name: (m.id || m.name).replace(/^models\//, ""),
    }));
  }
  async function* generate(p, c, messages, signal) {
    const model = c[p];
    if (p === "ollama") {
      const installed = await models(signal);
      check(
        installed.some((m) => m.name === model || m.name === model + ":latest"),
        "Select an installed local model",
        422,
      );
      const client = new Ollama({
        host,
        fetch: (url, opts) =>
          fetch(url, { ...opts, signal, redirect: "error" }),
      });
      const stream = await client.chat({
        model,
        messages,
        stream: true,
        options: { temperature: c.temperature, num_predict: c.tokens },
      });
      for await (const part of stream) yield part.message.content;
    } else if (p === "openai") {
      const client = new OpenAI({
        apiKey: keys.openai,
        baseURL: "https://api.openai.com/v1",
        maxRetries: 0,
        fetchOptions: { redirect: "error" },
      });
      const stream = await client.chat.completions.create(
        {
          model,
          messages,
          max_completion_tokens: c.tokens,
          stream: true,
          ...(/^gpt-4/.test(model) ? { temperature: c.temperature } : {}),
        },
        { signal },
      );
      for await (const chunk of stream)
        yield chunk.choices[0]?.delta?.content || "";
    } else {
      const client = new GoogleGenAI({
        apiKey: keys.gemini,
        vertexai: false,
        httpOptions: { baseUrl: "https://generativelanguage.googleapis.com" },
      });
      const stream = await client.models.generateContentStream({
        model,
        contents: messages
          .slice(1)
          .map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          })),
        config: {
          systemInstruction: messages[0].content,
          temperature: c.temperature,
          maxOutputTokens: c.tokens,
          abortSignal: signal,
        },
      });
      for await (const chunk of stream) yield chunk.text || "";
    }
  }
  return {
    models,
    generate,
    probe,
    configured: (p) => p === "ollama" || Boolean(keys[p]?.trim()),
  };
}
