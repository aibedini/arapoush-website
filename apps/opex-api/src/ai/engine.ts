import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { Problem } from "../http/problem.ts";
import { assertPublicUrl } from "../net/ssrf.ts";
import type { ImageAi, TextAi } from "./settings.ts";

type Log = { warn: (o: object, msg: string) => void };

/** OpenAI-compatible chat endpoints (DeepSeek speaks the same API). */
const CHAT_URL: Record<"deepseek" | "openai", string> = {
  deepseek: "https://api.deepseek.com/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
};
/** Claude models that take server-side refusal fallbacks. */
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1", "claude-opus-5"]);

const failed = (log: Log, e: unknown, what: string) => {
  log.warn({ err: e instanceof Anthropic.APIError ? `${e.status} ${e.message}` : (e as Error).message }, `${what} failed`);
  return new Problem(502, "AI_FAILED", "The AI service did not answer; try again");
};

/** One JSON answer that matches `schema`, from whichever text service is configured. */
async function json<S extends z.ZodType>(ai: TextAi, log: Log, o: { system: string; user: string; schema: S; maxTokens?: number; effort?: "low" | "medium" | "high" }): Promise<z.infer<S>> {
  try {
    if (ai.provider === "anthropic") {
      const client = new Anthropic({ apiKey: ai.apiKey, timeout: 300_000, maxRetries: 2 });
      const fb = FALLBACK_MODELS.has(ai.model);
      const res = await client.beta.messages.parse({
        model: ai.model,
        max_tokens: o.maxTokens ?? 16000,
        ...(fb ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
        output_config: { effort: o.effort ?? "medium", format: betaZodOutputFormat(o.schema) },
        system: o.system,
        messages: [{ role: "user", content: o.user }],
      });
      if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") throw new Error(res.stop_reason);
      if (!res.parsed_output) throw new Error("empty output");
      return res.parsed_output as z.infer<S>;
    }
    const schema = JSON.stringify(z.toJSONSchema(o.schema));
    const res = await fetch(CHAT_URL[ai.provider], {
      method: "POST",
      headers: { authorization: `Bearer ${ai.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: ai.model,
        max_tokens: Math.min(o.maxTokens ?? 8000, 8000),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `${o.system}\n\nAnswer with one JSON object only (no prose), matching this JSON Schema:\n${schema}` },
          { role: "user", content: o.user },
        ],
      }),
      signal: AbortSignal.timeout(300_000),
    });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[] };
    const text = body.choices?.[0]?.message?.content ?? "";
    if (body.choices?.[0]?.finish_reason === "length") throw new Error("max_tokens");
    return o.schema.parse(JSON.parse(text)) as z.infer<S>;
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw failed(log, e, "AI request");
  }
}

/** Web research with Claude's web search: notes and the pages they come from. */
async function research(ai: TextAi, log: Log, o: { topic: string; language: string }): Promise<{ notes: string; sources: { title: string; url: string }[] }> {
  if (ai.provider !== "anthropic") throw new Problem(400, "AI_NO_SEARCH", "Web research needs Claude (Anthropic) as the AI service; give links instead");
  const client = new Anthropic({ apiKey: ai.apiKey, timeout: 300_000, maxRetries: 2 });
  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content:
        `Research this topic on the web for an article on the Arapoush packaging journal (multi-layer plastic tubes, effervescent tablet tubes, tube printing; readers are cosmetics, pharma, hygiene and food brands). ` +
        `Search in English and in ${o.language}. Write detailed research notes with concrete facts, figures, standards and examples, and say which source each fact comes from.\n\nTopic: ${o.topic}`,
    },
  ];
  try {
    const sources = new Map<string, string>();
    let notes = "";
    for (let turn = 0; turn < 4; turn++) {
      const res = await client.messages.create({
        model: ai.model,
        max_tokens: 16000,
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: 8 }],
        messages,
      });
      for (const b of res.content) {
        if (b.type === "text") notes += b.text;
        if (b.type === "web_search_tool_result" && Array.isArray(b.content)) for (const r of b.content) if (r.type === "web_search_result" && /^https:\/\//.test(r.url)) sources.set(r.url, r.title);
      }
      if (res.stop_reason === "refusal") throw new Error("refusal");
      // A long search loop pauses; sending the turn back lets it continue.
      if (res.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: res.content });
    }
    if (!notes.trim()) throw new Error("no research notes");
    return { notes, sources: [...sources].slice(0, 12).map(([url, title]) => ({ url, title: title || url })) };
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw failed(log, e, "AI web research");
  }
}

/** A page's readable text (public https/http pages only; redirects re-checked). */
async function readPage(raw: string, checkHost: boolean): Promise<{ url: string; title: string; text: string }> {
  let url = raw;
  for (let hop = 0; hop < 4; hop++) {
    if (!/^https?:\/\//i.test(url)) throw new Error("not a web page");
    if (checkHost) await assertPublicUrl(url);
    const res = await fetch(url, { redirect: "manual", headers: { "user-agent": "Mozilla/5.0 (compatible; OPEX article research)", accept: "text/html,text/plain" }, signal: AbortSignal.timeout(20_000) });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url).toString();
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = (await res.text()).slice(0, 3_000_000);
    const title = /<title[^>]*>([^<]{1,300})/i.exec(html)?.[1]?.trim() ?? url;
    const text = html
      .replace(/<(script|style|noscript|svg|nav|footer|header|form|aside)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/(p|div|h[1-6]|li|tr|section|article)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/[ \t]+/g, " ")
      .replace(/\n\s*\n+/g, "\n")
      .trim()
      .slice(0, 25_000);
    return { url, title, text };
  }
  throw new Error("too many redirects");
}

/** One image from the image service, as PNG/JPEG/WebP bytes. */
async function image(ai: ImageAi, log: Log, prompt: string): Promise<Buffer> {
  try {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { authorization: `Bearer ${ai.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ model: ai.model, prompt, n: 1, size: "1536x1024" }),
      signal: AbortSignal.timeout(240_000),
    });
    if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as { data?: { b64_json?: string; url?: string }[] };
    const d = body.data?.[0];
    if (d?.b64_json) return Buffer.from(d.b64_json, "base64");
    if (d?.url) {
      const img = await fetch(d.url, { signal: AbortSignal.timeout(60_000) });
      if (img.ok) return Buffer.from(await img.arrayBuffer());
    }
    throw new Error("no image in the answer");
  } catch (e) {
    throw failed(log, e, "AI image");
  }
}

/** The engine; tests swap these for fakes. */
export const ai = { json, research, readPage, image };
