import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { Problem } from "../http/problem.ts";
import { assertPublicUrl } from "../net/ssrf.ts";
import type { ImageAi, TextAi } from "./settings.ts";
import { recordUsage } from "./credit.ts";

type Log = { warn: (o: object, msg: string) => void };

/** OpenAI-compatible chat endpoints (DeepSeek speaks the same API). */
const CHAT_URL: Record<"deepseek" | "openai", string> = {
  deepseek: "https://api.deepseek.com/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
};
/** Claude models that take server-side refusal fallbacks. */
const FALLBACK_MODELS = new Set(["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1", "claude-opus-5"]);

/** Keys must never reach a log or an answer, even when a provider echoes one. */
const redact = (s: string) => s.replace(/\b(sk|key|AIza)[-_A-Za-z0-9]{8,}/g, "[key]").replace(/Bearer\s+\S+/gi, "Bearer [key]");

/** A short, safe reason for the editor: the provider's status and message, a timeout or a cut-off answer. */
export function reasonOf(e: unknown): string {
  if (e instanceof Anthropic.APIError) return redact(`${e.status ?? ""} ${e.message}`.trim()).slice(0, 240);
  const err = e as Error;
  if (err?.name === "TimeoutError" || err?.name === "AbortError") return "no answer in time (timeout)";
  if (err?.name === "ZodError") return "the answer did not match the expected format";
  return redact(String(err?.message ?? e)).slice(0, 240);
}

const NAME: Record<TextAi["provider"] | "openai-image", string> = { anthropic: "Claude", deepseek: "DeepSeek", openai: "OpenAI", "openai-image": "OpenAI" };
const failed = (log: Log, e: unknown, what: string, provider: keyof typeof NAME) => {
  const reason = reasonOf(e);
  log.warn({ err: reason, provider }, `${what} failed`);
  return new Problem(502, "AI_FAILED", `The AI service did not answer (${NAME[provider]}: ${reason}); try again`, { reason });
};

type AnthropicUsage = { input_tokens?: number | null; output_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null; server_tool_use?: { web_search_requests?: number | null } | null } | null | undefined;
/** Books a Claude answer's tokens (and web searches) against the AI credit. */
export function recordAnthropic(model: string, u: AnthropicUsage) {
  if (!u) return;
  recordUsage({
    provider: "anthropic",
    model,
    // Cache writes cost 1.25× input; counted as input so credit is never undercounted.
    input: (u.input_tokens ?? 0) + Math.ceil((u.cache_creation_input_tokens ?? 0) * 1.25),
    cacheRead: u.cache_read_input_tokens ?? 0,
    output: u.output_tokens ?? 0,
    searches: u.server_tool_use?.web_search_requests ?? 0,
  });
}

/** A provider error worth one more try (rate limit, overload, a blank or broken answer). */
class Retry extends Error {}

/** The JSON object in a chat answer (some models wrap it in a code fence or add a line before it). */
export function jsonText(text: string): unknown {
  const t = text.trim();
  if (!t) throw new Retry("blank answer");
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf("{");
    const b = t.lastIndexOf("}");
    if (a >= 0 && b > a) {
      try {
        return JSON.parse(t.slice(a, b + 1));
      } catch {
        /* falls through */
      }
    }
    throw new Retry("the answer was not JSON");
  }
}

/** Output tokens to ask for: DeepSeek's flash/pro take up to 384K; thinking spends tokens before the answer. */
export function outputBudget(provider: "deepseek" | "openai", want: number, thinking: boolean) {
  if (provider === "deepseek") return Math.min(want + (thinking ? 24_000 : 0), 64_000);
  return Math.min(want, 32_000);
}

/** One OpenAI-compatible chat call (DeepSeek, OpenAI) that answers one JSON object. */
async function chatJson(ai: TextAi & { provider: "deepseek" | "openai" }, o: { system: string; user: string; schema: z.ZodType; maxTokens?: number; effort?: "low" | "medium" | "high" }) {
  const schema = JSON.stringify(z.toJSONSchema(o.schema));
  // DeepSeek thinks by default; quick jobs (translation, suggestions, key check) switch it off, drafting keeps it.
  const thinking = ai.provider === "deepseek" && (o.effort ?? "medium") !== "low";
  const system = `${o.system}\n\nAnswer with one JSON object only (no prose, no code fence), matching this JSON Schema:\n${schema}`;
  let user = o.user;
  let last: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(CHAT_URL[ai.provider], {
      method: "POST",
      headers: { authorization: `Bearer ${ai.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        model: ai.model,
        ...(ai.provider === "deepseek"
          ? { max_tokens: outputBudget("deepseek", o.maxTokens ?? 8000, thinking), thinking: { type: thinking ? "enabled" : "disabled" }, ...(thinking ? { reasoning_effort: "high" } : {}) }
          : { max_completion_tokens: outputBudget("openai", o.maxTokens ?? 8000, false) }),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(300_000),
    });
    if (!res.ok) {
      const raw = await res.text();
      let msg = raw;
      try {
        msg = (JSON.parse(raw) as { error?: { message?: string } }).error?.message ?? raw;
      } catch {
        /* plain text */
      }
      const e = new Error(`${res.status} ${msg.slice(0, 200)}`);
      // Rate limit or overload: wait a little and try again.
      if ((res.status === 429 || res.status >= 500) && attempt < 2) {
        last = e;
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      throw e;
    }
    const body = (await res.json()) as {
      choices?: { message?: { content?: string | null }; finish_reason?: string }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_cache_hit_tokens?: number };
    };
    // Every answer is billed, also one that is retried below.
    const hit = body.usage?.prompt_cache_hit_tokens ?? 0;
    recordUsage({ provider: ai.provider, model: ai.model, input: Math.max(0, (body.usage?.prompt_tokens ?? 0) - hit), cacheRead: hit, output: body.usage?.completion_tokens ?? 0 });
    const c = body.choices?.[0];
    if (c?.finish_reason === "length") throw new Error("the answer was cut off (max_tokens)");
    try {
      const parsed = o.schema.safeParse(jsonText(c?.message?.content ?? ""));
      if (parsed.success) return parsed.data;
      last = parsed.error;
      const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
      user = `${o.user}\n\n(Your previous answer did not match the JSON Schema: ${issues}. Answer again with every required field.)`;
    } catch (e) {
      if (!(e instanceof Retry)) throw e;
      last = e;
    }
  }
  throw last ?? new Error("no answer");
}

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
      recordAnthropic(ai.model, res.usage);
      if (res.stop_reason === "refusal" || res.stop_reason === "max_tokens") throw new Error(res.stop_reason);
      if (!res.parsed_output) throw new Error("empty output");
      return res.parsed_output as z.infer<S>;
    }
    return (await chatJson(ai as TextAi & { provider: "deepseek" | "openai" }, o)) as z.infer<S>;
  } catch (e) {
    if (e instanceof Problem) throw e;
    throw failed(log, e, "AI request", ai.provider);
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
      recordAnthropic(ai.model, res.usage);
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
    throw failed(log, e, "AI web research", "anthropic");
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
    recordUsage({ provider: "openai", model: ai.model, images: 1 });
    const body = (await res.json()) as { data?: { b64_json?: string; url?: string }[] };
    const d = body.data?.[0];
    if (d?.b64_json) return Buffer.from(d.b64_json, "base64");
    if (d?.url) {
      const img = await fetch(d.url, { signal: AbortSignal.timeout(60_000) });
      if (img.ok) return Buffer.from(await img.arrayBuffer());
    }
    throw new Error("no image in the answer");
  } catch (e) {
    throw failed(log, e, "AI image", "openai-image");
  }
}

/** A model the provider offers, as the settings page lists it. */
export type ModelInfo = { id: string; name: string; contextWindow: number | null; maxOutput: number | null; vision: boolean; thinking: boolean };
export type ModelSource = TextAi["provider"] | "openai-image";

/** OpenAI's list mixes every kind of model; these ids are not chat (text) or image models. */
const OPENAI_NOT_CHAT = /embedding|whisper|tts|transcribe|audio|realtime|moderation|davinci|babbage|search|dall-e|image|sora|computer-use|codex-mini/;

/** The models the provider's API offers now (GET /models), newest names first. */
async function models(source: ModelSource, apiKey: string, log: Log): Promise<ModelInfo[]> {
  const provider = source === "openai-image" ? "openai" : source;
  try {
    const url = provider === "deepseek" ? "https://api.deepseek.com/models" : provider === "openai" ? "https://api.openai.com/v1/models" : "https://api.anthropic.com/v1/models?limit=100";
    const headers: Record<string, string> = provider === "anthropic" ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" } : { authorization: `Bearer ${apiKey}` };
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) {
      const raw = await res.text();
      let msg = raw;
      try {
        msg = (JSON.parse(raw) as { error?: { message?: string } }).error?.message ?? raw;
      } catch {
        /* plain text */
      }
      throw new Error(`${res.status} ${msg.slice(0, 200)}`);
    }
    type Row = { id: string; name?: string; display_name?: string; context_window?: number; max_output_tokens?: number; max_input_tokens?: number; max_tokens?: number; input_modalities?: string[]; effort?: { supported_levels?: string[] }; created?: number; created_at?: string };
    const rows = ((await res.json()) as { data?: Row[] }).data ?? [];
    const out = rows
      .filter((m) => typeof m.id === "string" && m.id.length <= 100)
      .filter((m) => {
        if (provider !== "openai") return true;
        const image = /^(gpt-image|dall-e)/.test(m.id);
        return source === "openai-image" ? image : !OPENAI_NOT_CHAT.test(m.id);
      })
      .map(
        (m): ModelInfo & { at: number } => ({
          id: m.id,
          name: (m.name ?? m.display_name ?? m.id).slice(0, 120),
          contextWindow: m.context_window ?? m.max_input_tokens ?? null,
          maxOutput: m.max_output_tokens ?? m.max_tokens ?? null,
          // DeepSeek lists input modalities; Claude models all read images.
          vision: provider === "anthropic" || !!m.input_modalities?.includes("image"),
          thinking: provider === "anthropic" || !!m.effort?.supported_levels?.length || (provider === "deepseek" && !/chat$/.test(m.id)),
          at: m.created ?? (m.created_at ? Date.parse(m.created_at) / 1000 : 0),
        }),
      )
      .sort((a, b) => b.at - a.at || a.id.localeCompare(b.id));
    return out.slice(0, 200).map(({ at: _at, ...m }) => m);
  } catch (e) {
    throw failed(log, e, "AI model list", source);
  }
}

/** The engine; tests swap these for fakes. */
export const ai = { json, research, readPage, image, models };
