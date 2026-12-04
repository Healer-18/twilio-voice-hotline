// LLM client: OpenAI-compatible Chat Completions, streamed.
// No vendor SDK needed — plain fetch, so any OpenAI-compatible endpoint works
// (OpenAI, DeepSeek, Groq, Ollama, …). If no API key is configured the
// caller falls back to the deterministic responder in agent.js, so the
// hotline still works — and costs $0 — without an LLM.

const DEFAULT_MODEL = process.env.LLM_MODEL || "gpt-4o-mini";

/** True when an LLM is configured. */
export function llmConfigured() {
  return Boolean(process.env.LLM_API_KEY);
}

/**
 * Stream a chat completion. Yields text chunks; the caller forwards each
 * chunk to Conversation Relay as a `text` token so the caller hears speech
 * with sub-second latency instead of waiting for the full reply.
 */
export async function* streamChat(messages, { signal } = {}) {
  const base = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.LLM_API_KEY}`,
    },
    body: JSON.stringify({
      model: DEFAULT_MODEL,
      messages,
      temperature: 0.3,
      max_tokens: 220,
      stream: true,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`LLM request failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") return;
      try {
        const delta = JSON.parse(data).choices?.[0]?.delta?.content;
        if (delta) yield delta;
      } catch {
        // ignore malformed SSE lines
      }
    }
  }
}

/** Non-streaming one-shot completion (used by the /simulate HTTP endpoint). */
export async function chatOnce(messages) {
  let out = "";
  for await (const chunk of streamChat(messages)) out += chunk;
  return out;
}
